import { type FileHandle, open, stat } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { db } from "@/lib/db";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { resolveStoredFilePath } from "@/lib/storage";
import { isValidUuid } from "@/lib/validation";

export const runtime = "nodejs";

const ZIP_FLAGS_UTF8_AND_DESCRIPTOR = 0x0808;
const ZIP_READ_CHUNK_BYTES = 64 * 1024;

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

type ZipEntry = {
  name: string;
  diskPath: string;
};

async function* generateZipChunks(
  entries: ZipEntry[],
  state: { cancelled: boolean; activeHandle: FileHandle | null },
): AsyncGenerator<Uint8Array, void, undefined> {
  const { time, day } = dosDateTime(new Date());
  const centralParts: Buffer[] = [];
  let offset = 0;
  const readBuffer = Buffer.allocUnsafe(ZIP_READ_CHUNK_BYTES);

  const closeActiveHandle = async () => {
    const handle = state.activeHandle;
    if (!handle) return;
    state.activeHandle = null;
    await handle.close().catch(() => {});
  };

  try {
    for (const { name, diskPath } of entries) {
      if (state.cancelled) return;

      const nameBuf = Buffer.from(name, "utf8");

      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(20, 4);
      local.writeUInt16LE(ZIP_FLAGS_UTF8_AND_DESCRIPTOR, 6);
      local.writeUInt16LE(0, 8); // stored
      local.writeUInt16LE(time, 10);
      local.writeUInt16LE(day, 12);
      local.writeUInt32LE(0, 14); // CRC-32 written in data descriptor
      local.writeUInt32LE(0, 18); // compressed size in data descriptor
      local.writeUInt32LE(0, 22); // uncompressed size in data descriptor
      local.writeUInt16LE(nameBuf.length, 26);
      local.writeUInt16LE(0, 28);

      state.activeHandle = await open(diskPath, "r");
      let crc = 0;
      let size = 0;

      try {
        yield new Uint8Array(Buffer.concat([local, nameBuf]));

        while (!state.cancelled) {
          const { bytesRead } = await state.activeHandle.read(
            readBuffer,
            0,
            readBuffer.length,
            null,
          );
          if (bytesRead === 0) break;
          if (state.cancelled) return;

          const chunk = readBuffer.subarray(0, bytesRead);
          crc = updateCrc32(crc, chunk);
          size += bytesRead;
          yield new Uint8Array(chunk);
        }
      } finally {
        await closeActiveHandle();
      }

      if (state.cancelled) return;

      const descriptor = Buffer.alloc(16);
      descriptor.writeUInt32LE(0x08074b50, 0);
      descriptor.writeUInt32LE(crc, 4);
      descriptor.writeUInt32LE(size, 8);
      descriptor.writeUInt32LE(size, 12);
      yield new Uint8Array(descriptor);

      const central = Buffer.alloc(46);
      central.writeUInt32LE(0x02014b50, 0);
      central.writeUInt16LE(20, 4);
      central.writeUInt16LE(20, 6);
      central.writeUInt16LE(ZIP_FLAGS_UTF8_AND_DESCRIPTOR, 8);
      central.writeUInt16LE(0, 10);
      central.writeUInt16LE(time, 12);
      central.writeUInt16LE(day, 14);
      central.writeUInt32LE(crc, 16);
      central.writeUInt32LE(size, 20);
      central.writeUInt32LE(size, 24);
      central.writeUInt16LE(nameBuf.length, 28);
      central.writeUInt32LE(offset, 42);
      centralParts.push(central, nameBuf);

      offset += local.length + nameBuf.length + size + descriptor.length;
    }

    if (state.cancelled) return;

    const centralDir = Buffer.concat(centralParts);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(centralDir.length, 12);
    end.writeUInt32LE(offset, 16);
    yield new Uint8Array(Buffer.concat([centralDir, end]));
  } finally {
    await closeActiveHandle();
  }
}

function createStreamingZip(entries: ZipEntry[]): ReadableStream<Uint8Array> {
  const state: { cancelled: boolean; activeHandle: FileHandle | null } = {
    cancelled: false,
    activeHandle: null,
  };
  const iterator = generateZipChunks(entries, state);

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (state.cancelled) return;
      try {
        const next = await iterator.next();
        if (state.cancelled) return;
        if (next.done) {
          controller.close();
        } else {
          controller.enqueue(next.value);
        }
      } catch (err) {
        if (!state.cancelled) {
          controller.error(err);
        }
      }
    },
    async cancel() {
      state.cancelled = true;
      await iterator.return?.().catch(() => {});
      const handle = state.activeHandle;
      if (handle) {
        state.activeHandle = null;
        await handle.close().catch(() => {});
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

    const entries: ZipEntry[] = [];
    const used = new Set<string>();
    const missingFiles: string[] = [];

    for (const file of resource.resource_files) {
      let diskPath = "";
      try {
        diskPath = resolveStoredFilePath(file.storage_key);
        const info = await stat(/*turbopackIgnore: true*/ diskPath);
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
