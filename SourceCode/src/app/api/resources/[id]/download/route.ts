import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { db } from "@/lib/db";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { resolveStoredFilePath } from "@/lib/storage";
import { isValidUuid } from "@/lib/validation";

export const runtime = "nodejs";

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function updateCrc32(crc: number, chunk: Buffer): number {
  let c = crc ^ 0xffffffff;
  for (let i = 0; i < chunk.length; i++) {
    c = CRC_TABLE[(c ^ chunk[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

async function computeFileCrcAndSize(
  diskPath: string,
): Promise<{ crc: number; size: number }> {
  let crc = 0;
  let size = 0;
  for await (const chunk of createReadStream(diskPath)) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    crc = updateCrc32(crc, buf);
    size += buf.length;
  }
  return { crc, size };
}

function dosDateTime(date: Date) {
  const time =
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    (date.getSeconds() >> 1);
  const day =
    ((date.getFullYear() - 1980) << 9) |
    ((date.getMonth() + 1) << 5) |
    date.getDate();
  return { time, day };
}

function createStreamingZip(
  entries: { name: string; diskPath: string }[],
): ReadableStream<Uint8Array> {
  const { time, day } = dosDateTime(new Date());

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const centralParts: Buffer[] = [];
        let offset = 0;

        for (const { name, diskPath } of entries) {
          const { crc, size } = await computeFileCrcAndSize(diskPath);
          const nameBuf = Buffer.from(name, "utf8");

          const local = Buffer.alloc(30);
          local.writeUInt32LE(0x04034b50, 0);
          local.writeUInt16LE(20, 4);
          local.writeUInt16LE(0x0800, 6); // UTF-8 file names
          local.writeUInt16LE(0, 8); // stored
          local.writeUInt16LE(time, 10);
          local.writeUInt16LE(day, 12);
          local.writeUInt32LE(crc, 14);
          local.writeUInt32LE(size, 18);
          local.writeUInt32LE(size, 22);
          local.writeUInt16LE(nameBuf.length, 26);
          local.writeUInt16LE(0, 28);

          controller.enqueue(new Uint8Array(local));
          controller.enqueue(new Uint8Array(nameBuf));

          for await (const chunk of createReadStream(diskPath)) {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            controller.enqueue(new Uint8Array(buf));
          }

          const central = Buffer.alloc(46);
          central.writeUInt32LE(0x02014b50, 0);
          central.writeUInt16LE(20, 4);
          central.writeUInt16LE(20, 6);
          central.writeUInt16LE(0x0800, 8);
          central.writeUInt16LE(0, 10);
          central.writeUInt16LE(time, 12);
          central.writeUInt16LE(day, 14);
          central.writeUInt32LE(crc, 16);
          central.writeUInt32LE(size, 20);
          central.writeUInt32LE(size, 24);
          central.writeUInt16LE(nameBuf.length, 28);
          central.writeUInt32LE(offset, 42);
          centralParts.push(central, nameBuf);

          offset += local.length + nameBuf.length + size;
        }

        const centralSize = centralParts.reduce(
          (sum, part) => sum + part.length,
          0,
        );
        for (const part of centralParts) {
          controller.enqueue(new Uint8Array(part));
        }

        const end = Buffer.alloc(22);
        end.writeUInt32LE(0x06054b50, 0);
        end.writeUInt16LE(entries.length, 8);
        end.writeUInt16LE(entries.length, 10);
        end.writeUInt32LE(centralSize, 12);
        end.writeUInt32LE(offset, 16);
        controller.enqueue(new Uint8Array(end));
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });
}

function uniqueName(name: string, used: Set<string>): string {
  const safe = path.basename(name).replace(/[\\/:*?"<>|]/g, "_") || "file";
  if (!used.has(safe)) {
    used.add(safe);
    return safe;
  }
  const ext = path.extname(safe);
  const base = safe.slice(0, safe.length - ext.length);
  let i = 2;
  while (used.has(`${base} (${i})${ext}`)) i++;
  const candidate = `${base} (${i})${ext}`;
  used.add(candidate);
  return candidate;
}

// --- Route -------------------------------------------------------------------

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rate = checkRateLimit(`download:${session.user.id}`, 20, 60_000);
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "Invalid resource ID." },
      { status: 400 },
    );
  }

  try {
    const resource = await db.resources.findUnique({
      where: { resource_id: id },
      include: { folders: true, resource_files: true },
    });

    if (!resource) {
      return NextResponse.json(
        { error: "Resource not found" },
        { status: 404 },
      );
    }

    const used = new Set<string>();
    const entries: { name: string; diskPath: string }[] = [];
    const missingFiles: string[] = [];

    for (const file of resource.resource_files) {
      let diskPath = "";
      try {
        diskPath = resolveStoredFilePath(file.storage_key);
        const info = await stat(diskPath);
        if (info.isFile()) {
          entries.push({
            name: uniqueName(file.file_name, used),
            diskPath,
          });
        } else {
          missingFiles.push(file.file_name);
        }
      } catch {
        console.error(
          "Zip: missing file on disk",
          diskPath || file.storage_key,
        );
        missingFiles.push(file.file_name);
      }
    }

    if (missingFiles.length > 0) {
      return NextResponse.json(
        {
          error:
            "One or more files for this resource are missing from storage.",
          missingFiles,
        },
        { status: 404 },
      );
    }

    if (entries.length === 0) {
      return NextResponse.json(
        { error: "This resource has no downloadable files." },
        { status: 404 },
      );
    }

    const zipName =
      (resource.title || resource.folders?.name || "resource")
        .replace(/[^a-zA-Z0-9._ -]/g, "_")
        .trim() || "resource";
    const stream = createStreamingZip(entries);

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${zipName}.zip"; filename*=UTF-8''${encodeURIComponent(zipName)}.zip`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Zip download error:", error);
    return NextResponse.json(
      { error: "Failed to build zip." },
      { status: 500 },
    );
  }
}
