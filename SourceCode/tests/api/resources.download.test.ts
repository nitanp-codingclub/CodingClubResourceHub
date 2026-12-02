import { unlink } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { GET as getFile } from "@/app/api/files/[fileId]/route";
import { GET as downloadResourceZip } from "@/app/api/resources/[id]/download/route";
import { GET as getResourceById } from "@/app/api/resources/[id]/route";
import { db } from "@/lib/db";
import { resolveStoredFilePath } from "@/lib/storage";
import { authenticateAsNewUser } from "../helpers/auth";
import { createResourceViaApi, makePdfFile } from "../helpers/resources";

type ParsedZipEntry = {
  name: string;
  crc: number;
  data: Buffer;
};

function computeCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function parseStoredZip(zipBuffer: Buffer): ParsedZipEntry[] {
  const eocdOffset = zipBuffer.length - 22;
  if (eocdOffset < 0 || zipBuffer.readUInt32LE(eocdOffset) !== 0x06054b50) {
    throw new Error("Missing ZIP End of Central Directory record.");
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const centralSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const centralOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  if (centralOffset + centralSize !== eocdOffset) {
    throw new Error("Invalid ZIP central directory bounds.");
  }

  const entries: ParsedZipEntry[] = [];
  let cdOffset = centralOffset;
  let expectedLocalOffset = 0;

  for (let i = 0; i < totalEntries; i += 1) {
    if (zipBuffer.readUInt32LE(cdOffset) !== 0x02014b50) {
      throw new Error(
        `Invalid central directory signature at offset ${cdOffset}`,
      );
    }

    const flags = zipBuffer.readUInt16LE(cdOffset + 8);
    const method = zipBuffer.readUInt16LE(cdOffset + 10);
    if (method !== 0) {
      throw new Error(`Expected stored compression (0), got ${method}`);
    }

    const crc = zipBuffer.readUInt32LE(cdOffset + 16);
    const compressedSize = zipBuffer.readUInt32LE(cdOffset + 20);
    const uncompressedSize = zipBuffer.readUInt32LE(cdOffset + 24);
    if (compressedSize !== uncompressedSize) {
      throw new Error("Mismatched stored entry size in central directory.");
    }

    const cdNameLen = zipBuffer.readUInt16LE(cdOffset + 28);
    const cdExtraLen = zipBuffer.readUInt16LE(cdOffset + 30);
    const cdCommentLen = zipBuffer.readUInt16LE(cdOffset + 32);
    const localOffset = zipBuffer.readUInt32LE(cdOffset + 42);
    const name = zipBuffer
      .subarray(cdOffset + 46, cdOffset + 46 + cdNameLen)
      .toString("utf8");

    if (localOffset !== expectedLocalOffset) {
      throw new Error(
        `Expected local header for "${name}" at ${expectedLocalOffset}, got ${localOffset}`,
      );
    }
    if (zipBuffer.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(
        `Invalid local file header signature at offset ${localOffset}`,
      );
    }

    const localFlags = zipBuffer.readUInt16LE(localOffset + 6);
    if (localFlags !== flags) {
      throw new Error(
        `Local flags (0x${localFlags.toString(16)}) differed from central flags (0x${flags.toString(16)})`,
      );
    }

    const localNameLen = zipBuffer.readUInt16LE(localOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localOffset + 28);
    const localName = zipBuffer
      .subarray(localOffset + 30, localOffset + 30 + localNameLen)
      .toString("utf8");
    if (localName !== name) {
      throw new Error(
        `Local filename "${localName}" did not match central directory "${name}"`,
      );
    }

    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const data = zipBuffer.subarray(dataStart, dataStart + compressedSize);
    const usesDataDescriptor = (flags & 0x0008) !== 0;

    if (usesDataDescriptor) {
      if (
        zipBuffer.readUInt32LE(localOffset + 14) !== 0 ||
        zipBuffer.readUInt32LE(localOffset + 18) !== 0 ||
        zipBuffer.readUInt32LE(localOffset + 22) !== 0
      ) {
        throw new Error(
          `Expected zeroed local CRC/sizes when data descriptor is enabled for "${name}"`,
        );
      }

      const descOffset = dataStart + compressedSize;
      if (zipBuffer.readUInt32LE(descOffset) !== 0x08074b50) {
        throw new Error(
          `Missing data descriptor signature at offset ${descOffset}`,
        );
      }
      if (
        zipBuffer.readUInt32LE(descOffset + 4) !== crc ||
        zipBuffer.readUInt32LE(descOffset + 8) !== compressedSize ||
        zipBuffer.readUInt32LE(descOffset + 12) !== uncompressedSize
      ) {
        throw new Error(`Data descriptor mismatch for ZIP entry "${name}"`);
      }
      expectedLocalOffset = descOffset + 16;
    } else {
      if (
        zipBuffer.readUInt32LE(localOffset + 14) !== crc ||
        zipBuffer.readUInt32LE(localOffset + 18) !== compressedSize ||
        zipBuffer.readUInt32LE(localOffset + 22) !== uncompressedSize
      ) {
        throw new Error(`Local header metadata mismatch for "${name}"`);
      }
      expectedLocalOffset = dataStart + compressedSize;
    }

    if (computeCrc32(data) !== crc) {
      throw new Error(`CRC-32 mismatch for ZIP entry "${name}"`);
    }

    entries.push({ name, crc, data });
    cdOffset += 46 + cdNameLen + cdExtraLen + cdCommentLen;
  }

  if (expectedLocalOffset !== centralOffset) {
    throw new Error("Local ZIP entries did not align with central directory.");
  }
  if (cdOffset !== eocdOffset) {
    throw new Error("Central directory entries did not align with EOCD.");
  }

  return entries;
}

describe("Step 7: single-file download and ZIP bundle download", () => {
  it("downloads individual files with attachment headers and exact file contents", async () => {
    await authenticateAsNewUser({ name: "Code Author" });

    const pythonSource =
      "def solve(n: int) -> int:\n    return n * (n + 1) // 2\n";
    const docxHeaderAndBody = Buffer.from([
      0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x44, 0x4f, 0x43, 0x58,
    ]);

    const resourceId = await createResourceViaApi({
      title: "Algorithms Lab Bundle",
      files: [
        new File([pythonSource], "solution.py", { type: "text/x-python" }),
        new File([docxHeaderAndBody], "lab-report.docx", {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        }),
      ],
    });

    const detailResponse = await getResourceById(
      new Request(`http://localhost:3000/api/resources/${resourceId}`),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(detailResponse.status).toBe(200);
    const detail = (await detailResponse.json()) as {
      files: Array<{ id: string; name: string; url: string }>;
    };

    const pyFile = detail.files.find((f) => f.name === "solution.py");
    const docxFile = detail.files.find((f) => f.name === "lab-report.docx");
    expect(pyFile).toBeDefined();
    expect(docxFile).toBeDefined();

    // Another authenticated user downloads both single files.
    await authenticateAsNewUser({ name: "Downloader" });

    const pyResponse = await getFile(
      new Request(`http://localhost:3000${pyFile?.url}`),
      { params: Promise.resolve({ fileId: pyFile?.id ?? "" }) },
    );
    expect(pyResponse.status).toBe(200);
    expect(pyResponse.headers.get("Content-Type")).toBe(
      "application/octet-stream",
    );
    expect(pyResponse.headers.get("Content-Disposition")).toContain(
      'attachment; filename="solution.py"',
    );
    expect(pyResponse.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await pyResponse.text()).toBe(pythonSource);

    const docxResponse = await getFile(
      new Request(`http://localhost:3000${docxFile?.url}`),
      { params: Promise.resolve({ fileId: docxFile?.id ?? "" }) },
    );
    expect(docxResponse.status).toBe(200);
    expect(docxResponse.headers.get("Content-Type")).toBe(
      "application/octet-stream",
    );
    expect(docxResponse.headers.get("Content-Disposition")).toContain(
      'attachment; filename="lab-report.docx"',
    );
    expect(Buffer.from(await docxResponse.arrayBuffer())).toEqual(
      docxHeaderAndBody,
    );
  });

  it("streams a valid ZIP bundle containing all resource files via GET /api/resources/[id]/download", async () => {
    await authenticateAsNewUser({ name: "Bundle Author" });

    const pdfBytes = Buffer.from("%PDF-1.4\n% Graph Theory Slides\n", "utf8");
    const pyBytes = Buffer.from("print('bfs')\n", "utf8");
    const noteOneBytes = Buffer.from("First notes file\n", "utf8");
    const noteTwoBytes = Buffer.from("Second notes file\n", "utf8");
    // >128 KB payload to exercise multi-chunk streaming CRC-32 calculation.
    const largeTextBytes = Buffer.from(
      "0123456789abcdef\n".repeat(9_000),
      "utf8",
    );

    const resourceId = await createResourceViaApi({
      title: "Graph Theory Week 3",
      links: ["https://example.com/graph-visualizer"],
      files: [
        makePdfFile("graphs.pdf", pdfBytes.toString("utf8")),
        new File([pyBytes], "bfs.py", { type: "text/x-python" }),
        new File([noteOneBytes], "notes.txt", { type: "text/plain" }),
        new File([noteTwoBytes], "notes.txt", { type: "text/plain" }),
        new File([largeTextBytes], "large-dataset.txt", { type: "text/plain" }),
      ],
    });

    await authenticateAsNewUser({ name: "Student Downloader" });
    const zipResponse = await downloadResourceZip(
      new Request(`http://localhost:3000/api/resources/${resourceId}/download`),
      { params: Promise.resolve({ id: resourceId }) },
    );

    expect(zipResponse.status).toBe(200);
    expect(zipResponse.headers.get("Content-Type")).toBe("application/zip");
    expect(zipResponse.headers.get("Content-Disposition")).toContain(
      'attachment; filename="Graph Theory Week 3.zip"',
    );
    expect(zipResponse.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(zipResponse.headers.get("Cache-Control")).toBe("private, no-store");

    const zipBuffer = Buffer.from(await zipResponse.arrayBuffer());
    const entries = parseStoredZip(zipBuffer);

    expect(entries).toHaveLength(5);
    const byName = new Map(entries.map((entry) => [entry.name, entry.data]));
    expect(byName.get("graphs.pdf")).toEqual(pdfBytes);
    expect(byName.get("bfs.py")).toEqual(pyBytes);
    expect(byName.get("notes.txt")).toEqual(noteOneBytes);
    expect(byName.get("notes (2).txt")).toEqual(noteTwoBytes);
    expect(byName.get("large-dataset.txt")).toEqual(largeTextBytes);
  });

  it("returns 400 for malformed IDs and 404 when a resource has no files, missing disk files, or does not exist", async () => {
    await authenticateAsNewUser();

    const invalidResponse = await downloadResourceZip(
      new Request("http://localhost:3000/api/resources/bad-id/download"),
      { params: Promise.resolve({ id: "bad-id" }) },
    );
    expect(invalidResponse.status).toBe(400);

    const missingId = "00000000-0000-4000-8000-000000000099";
    const missingResponse = await downloadResourceZip(
      new Request(`http://localhost:3000/api/resources/${missingId}/download`),
      { params: Promise.resolve({ id: missingId }) },
    );
    expect(missingResponse.status).toBe(404);

    const linkOnlyId = await createResourceViaApi({
      title: "External Link Only",
      links: ["https://example.com/only-link"],
    });
    const noFilesResponse = await downloadResourceZip(
      new Request(`http://localhost:3000/api/resources/${linkOnlyId}/download`),
      { params: Promise.resolve({ id: linkOnlyId }) },
    );
    expect(noFilesResponse.status).toBe(404);

    const partialResourceId = await createResourceViaApi({
      title: "Partially Missing Bundle",
      files: [
        makePdfFile("present.pdf", "%PDF-1.4\n% present\n"),
        new File(["missing soon"], "missing.txt", { type: "text/plain" }),
      ],
    });
    const dbFiles = await db.resource_files.findMany({
      where: { resource_id: partialResourceId },
    });
    const missingRecord = dbFiles.find((f) => f.file_name === "missing.txt");
    expect(missingRecord).toBeDefined();
    await unlink(resolveStoredFilePath(missingRecord?.storage_key ?? ""));

    const missingDiskResponse = await downloadResourceZip(
      new Request(
        `http://localhost:3000/api/resources/${partialResourceId}/download`,
      ),
      { params: Promise.resolve({ id: partialResourceId }) },
    );
    expect(missingDiskResponse.status).toBe(404);
    expect(await missingDiskResponse.json()).toMatchObject({
      missingFiles: ["missing.txt"],
    });
  });

  it("handles early stream cancellation cleanly without leaking handles", async () => {
    await authenticateAsNewUser({ name: "Cancel Author" });

    const largeBytes = Buffer.from("0123456789abcdef\n".repeat(12_000), "utf8");
    const resourceId = await createResourceViaApi({
      title: "Cancelable Zip",
      files: [new File([largeBytes], "big.txt", { type: "text/plain" })],
    });

    const zipResponse = await downloadResourceZip(
      new Request(`http://localhost:3000/api/resources/${resourceId}/download`),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(zipResponse.status).toBe(200);

    const reader = zipResponse.body?.getReader();
    expect(reader).toBeDefined();
    if (reader) {
      const firstChunk = await reader.read();
      expect(firstChunk.done).toBe(false);
      await reader.cancel("client aborted");
    }
  });
});
