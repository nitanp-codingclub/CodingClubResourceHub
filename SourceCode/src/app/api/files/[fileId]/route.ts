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

export async function GET(
  _: Request,
  { params }: { params: Promise<{ fileId: string }> },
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

  try {
    const fileRecord = await db.resource_files.findUnique({
      where: { file_id: fileId },
    });

    if (!fileRecord) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const diskPath = resolveStoredFilePath(fileRecord.storage_key);
    const fileHandle = await open(diskPath, "r");
    let webStream: ReadableStream<Uint8Array>;
    let fileSize: number;

    try {
      const fileStat = await fileHandle.stat();
      if (!fileStat.isFile()) {
        await fileHandle.close();
        return NextResponse.json({ error: "File not found" }, { status: 404 });
      }
      fileSize = fileStat.size;
      webStream = Readable.toWeb(
        fileHandle.createReadStream(),
      ) as unknown as ReadableStream<Uint8Array>;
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

    return new NextResponse(webStream, { headers });
  } catch (error) {
    console.error("Authenticated file read error:", error);
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
