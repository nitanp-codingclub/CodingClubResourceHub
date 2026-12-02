import { open } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { resolveStoredFilePath } from "@/lib/storage";
import { getNormalizedFileExtension } from "@/lib/uploadRules";

export const runtime = "nodejs";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INLINE_SAFE_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".csv": "text/plain; charset=utf-8",
};

function encodeContentDisposition(
  disposition: "inline" | "attachment",
  fileName: string,
): string {
  const asciiFallback =
    fileName.replace(/[^a-zA-Z0-9._ -]/g, "_").trim() || "download";
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

async function serveFile(
  { params }: { params: Promise<{ fileId: string }> },
  headOnly: boolean,
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rate = checkRateLimit(`file:${session.user.id}`, 60, 60_000);
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  const { fileId } = await params;
  if (!UUID_REGEX.test(fileId)) {
    return NextResponse.json({ error: "Invalid file ID" }, { status: 400 });
  }

  let fileRecord: { file_name: string; storage_key: string } | null;
  try {
    fileRecord = await db.resource_files.findUnique({
      where: { file_id: fileId },
      select: { file_name: true, storage_key: true },
    });
  } catch (dbError) {
    console.error("Database lookup failed while serving file:", dbError);
    return NextResponse.json(
      { error: "Failed to retrieve file metadata." },
      { status: 500 },
    );
  }

  if (!fileRecord) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  try {
    const diskPath = resolveStoredFilePath(fileRecord.storage_key);
    const fileHandle = await open(diskPath, "r");
    let webStream: ReadableStream<Uint8Array> | null = null;
    let fileSize: number;

    try {
      const fileStat = await fileHandle.stat();
      if (!fileStat.isFile()) {
        await fileHandle.close();
        return NextResponse.json({ error: "File not found" }, { status: 404 });
      }
      fileSize = fileStat.size;
      if (headOnly) {
        await fileHandle.close();
      } else {
        webStream = Readable.toWeb(
          fileHandle.createReadStream(),
        ) as unknown as ReadableStream<Uint8Array>;
      }
    } catch (streamError) {
      await fileHandle.close().catch(() => {});
      throw streamError;
    }

    const ext = getNormalizedFileExtension(fileRecord.file_name);
    const inlineMime = INLINE_SAFE_MIME[ext];
    const contentType = inlineMime ?? "application/octet-stream";
    const disposition = inlineMime ? "inline" : "attachment";

    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Content-Length": String(fileSize),
      "Content-Disposition": encodeContentDisposition(
        disposition,
        fileRecord.file_name,
      ),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    };

    if (disposition === "inline") {
      headers["Content-Security-Policy"] = "sandbox";
    }

    return new NextResponse(headOnly ? null : webStream, { headers });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }
    console.error("Authenticated file read error:", error);
    return NextResponse.json(
      { error: "Failed to read file from storage." },
      { status: 500 },
    );
  }
}

export async function GET(
  _: Request,
  context: { params: Promise<{ fileId: string }> },
) {
  return serveFile(context, false);
}

export async function HEAD(
  _: Request,
  context: { params: Promise<{ fileId: string }> },
) {
  return serveFile(context, true);
}
