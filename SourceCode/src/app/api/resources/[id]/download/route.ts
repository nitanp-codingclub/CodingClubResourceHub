import { readFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { db } from "@/lib/db";
import { resolveStoredFilePath } from "@/lib/storage";

export const runtime = "nodejs";

// --- Minimal dependency-free ZIP writer (stored / no compression) -----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

function buildZip(entries: { name: string; data: Buffer }[]): Buffer {
  const { time, day } = dosDateTime(new Date());
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 file names
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(day, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);

    offset += local.length + nameBuf.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, ...centralParts, end]);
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

  const { id } = await params;

  try {
    const resource = await db.resources.findUnique({
      where: { resource_id: id },
      include: { folders: true, resource_files: true },
    });

    if (!resource) {
      return NextResponse.json({ error: "Resource not found" }, { status: 404 });
    }

    const used = new Set<string>();
    const entries: { name: string; data: Buffer }[] = [];

    for (const file of resource.resource_files) {
      let diskPath = "";
      try {
        diskPath = resolveStoredFilePath(file.storage_key);
        entries.push({
          name: uniqueName(file.file_name, used),
          data: await readFile(diskPath),
        });
      } catch {
        console.error("Zip: missing file on disk", diskPath || file.storage_key);
      }
    }

    if (entries.length === 0) {
      return NextResponse.json(
        { error: "This resource has no downloadable files." },
        { status: 404 },
      );
    }

    const zipName =
      (resource.folders?.name || "resource")
        .replace(/[^a-zA-Z0-9._ -]/g, "_")
        .trim() || "resource";
    const zip = buildZip(entries);

    return new NextResponse(new Uint8Array(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(zip.length),
        "Content-Disposition": `attachment; filename="${zipName}.zip"; filename*=UTF-8''${encodeURIComponent(zipName)}.zip`,
      },
    });
  } catch (error) {
    console.error("Zip download error:", error);
    return NextResponse.json({ error: "Failed to build zip." }, { status: 500 });
  }
}
