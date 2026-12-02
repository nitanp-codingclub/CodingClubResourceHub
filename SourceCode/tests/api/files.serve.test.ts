import { unlink } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import {
  GET as getFile,
  HEAD as headFile,
} from "@/app/api/files/[fileId]/route";
import { GET as getResourceById } from "@/app/api/resources/[id]/route";
import { db } from "@/lib/db";
import { resolveStoredFilePath } from "@/lib/storage";
import { isBrowserOpenableFile } from "@/lib/utils";
import { authenticateAsNewUser } from "../helpers/auth";
import { createResourceViaApi } from "../helpers/resources";

type PreviewableFileCase = {
  fileName: string;
  uploadMime: string;
  expectedContentType: string;
  bytes: Uint8Array;
};

const PREVIEWABLE_FILE_CASES: PreviewableFileCase[] = [
  {
    fileName: "lecture-notes.pdf",
    uploadMime: "application/pdf",
    expectedContentType: "application/pdf",
    bytes: new TextEncoder().encode("%PDF-1.4\n% Preview PDF\n"),
  },
  {
    fileName: "diagram.png",
    uploadMime: "image/png",
    expectedContentType: "image/png",
    bytes: new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
    ]),
  },
  {
    fileName: "whiteboard.jpg",
    uploadMime: "image/jpeg",
    expectedContentType: "image/jpeg",
    bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]),
  },
  {
    fileName: "animation.gif",
    uploadMime: "image/gif",
    expectedContentType: "image/gif",
    bytes: new TextEncoder().encode("GIF89a\x01\x00\x01\x00"),
  },
  {
    fileName: "slide-preview.webp",
    uploadMime: "image/webp",
    expectedContentType: "image/webp",
    bytes: new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x04, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]),
  },
  {
    fileName: "readme.txt",
    uploadMime: "text/plain",
    expectedContentType: "text/plain; charset=utf-8",
    bytes: new TextEncoder().encode("Plain text study notes\n"),
  },
  {
    fileName: "guide.md",
    uploadMime: "text/markdown",
    expectedContentType: "text/plain; charset=utf-8",
    bytes: new TextEncoder().encode("# Study Guide\n\nMarkdown notes\n"),
  },
  {
    fileName: "schedule.csv",
    uploadMime: "text/csv",
    expectedContentType: "text/plain; charset=utf-8",
    bytes: new TextEncoder().encode("week,topic\n1,Graphs\n"),
  },
];

describe("Step 6: authenticated inline file serving", () => {
  it.each(
    PREVIEWABLE_FILE_CASES,
  )("serves previewable $fileName with Content-Disposition: inline and $expectedContentType", async ({
    fileName,
    uploadMime,
    expectedContentType,
    bytes,
  }) => {
    await authenticateAsNewUser({ name: "File Uploader" });

    const uploadedFile = new File([Buffer.from(bytes)], fileName, {
      type: uploadMime,
    });
    const resourceId = await createResourceViaApi({
      title: `Previewable ${fileName}`,
      files: [uploadedFile],
    });

    // Another authenticated member loads resource details and opens/previews the file URL.
    await authenticateAsNewUser({ name: "Club Member" });
    const detailResponse = await getResourceById(
      new Request(`http://localhost:3000/api/resources/${resourceId}`),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(detailResponse.status).toBe(200);
    const detail = (await detailResponse.json()) as {
      files: Array<{ id: string; name: string; url: string }>;
    };
    const fileMeta = detail.files[0];
    expect(fileMeta?.name).toBe(fileName);
    expect(isBrowserOpenableFile(fileMeta.name)).toBe(true);
    expect(fileMeta?.url).toBe(`/api/files/${fileMeta?.id}`);

    const response = await getFile(
      new Request(`http://localhost:3000${fileMeta.url}`),
      { params: Promise.resolve({ fileId: fileMeta.id }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(expectedContentType);
    expect(response.headers.get("Content-Length")).toBe(String(bytes.length));
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Security-Policy")).toBe("sandbox");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");

    const disposition = response.headers.get("Content-Disposition") ?? "";
    expect(disposition.startsWith("inline;")).toBe(true);
    expect(disposition).toContain(`filename="${fileName}"`);
    expect(disposition).toContain(
      `filename*=UTF-8''${encodeURIComponent(fileName)}`,
    );

    const servedBytes = new Uint8Array(await response.arrayBuffer());
    expect(servedBytes).toEqual(bytes);
  });

  it("rejects malformed file IDs with 400 and missing files with 404", async () => {
    await authenticateAsNewUser();

    const badIdResponse = await getFile(
      new Request("http://localhost:3000/api/files/not-a-uuid"),
      { params: Promise.resolve({ fileId: "not-a-uuid" }) },
    );
    expect(badIdResponse.status).toBe(400);

    const missingId = "00000000-0000-4000-8000-000000000099";
    const missingResponse = await getFile(
      new Request(`http://localhost:3000/api/files/${missingId}`),
      { params: Promise.resolve({ fileId: missingId }) },
    );
    expect(missingResponse.status).toBe(404);
    expect(await db.resource_files.count()).toBe(0);
  });

  it("returns 500 on DB metadata errors and 404 when the file is missing from disk", async () => {
    await authenticateAsNewUser({ name: "File Owner" });
    const resourceId = await createResourceViaApi({
      title: "Error Distinction Test",
      files: [new File(["hello\n"], "note.txt", { type: "text/plain" })],
    });
    const record = await db.resource_files.findFirstOrThrow({
      where: { resource_id: resourceId },
    });

    const spy = vi
      .spyOn(db.resource_files, "findUnique")
      .mockRejectedValueOnce(new Error("Simulated DB outage"));

    try {
      const dbErrorResponse = await getFile(
        new Request(`http://localhost:3000/api/files/${record.file_id}`),
        { params: Promise.resolve({ fileId: record.file_id }) },
      );
      expect(dbErrorResponse.status).toBe(500);
    } finally {
      spy.mockRestore();
    }

    await unlink(resolveStoredFilePath(record.storage_key));

    const enoentResponse = await getFile(
      new Request(`http://localhost:3000/api/files/${record.file_id}`),
      { params: Promise.resolve({ fileId: record.file_id }) },
    );
    expect(enoentResponse.status).toBe(404);
  });

  it("supports HEAD preflight checks with headers and no body", async () => {
    await authenticateAsNewUser({ name: "Head Checker" });
    const resourceId = await createResourceViaApi({
      title: "PDF Preflight",
      files: [
        new File([new TextEncoder().encode("%PDF-1.4\n% Test\n")], "doc.pdf", {
          type: "application/pdf",
        }),
      ],
    });
    const record = await db.resource_files.findFirstOrThrow({
      where: { resource_id: resourceId },
    });

    const headResponse = await headFile(
      new Request(`http://localhost:3000/api/files/${record.file_id}`, {
        method: "HEAD",
      }),
      { params: Promise.resolve({ fileId: record.file_id }) },
    );
    expect(headResponse.status).toBe(200);
    expect(headResponse.headers.get("Content-Type")).toBe("application/pdf");
    expect(headResponse.body).toBeNull();

    await unlink(resolveStoredFilePath(record.storage_key));

    const missingHead = await headFile(
      new Request(`http://localhost:3000/api/files/${record.file_id}`, {
        method: "HEAD",
      }),
      { params: Promise.resolve({ fileId: record.file_id }) },
    );
    expect(missingHead.status).toBe(404);
  });
});
