import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  createPresignedPutUrl,
  createUploadToken,
  isObjectStorageConfigured,
} from "@/lib/objectStorage";
import {
  checkRateLimit,
  isModeratorEmail,
  rateLimitResponse,
} from "@/lib/rateLimit";
import {
  FileValidationError,
  MAX_FILE_SIZE_BYTES,
  MAX_FILES_PER_RESOURCE,
  MAX_TOTAL_UPLOAD_BYTES,
  sanitizeUploadedFileName,
} from "@/lib/storage";
import { isValidUuid } from "@/lib/validation";

const presignFileSchema = z.object({
  name: z.string().min(1),
  type: z.string().optional(),
  size: z.number().int().nonnegative(),
});

const presignRequestSchema = z.object({
  mode: z.enum(["create", "edit"]).optional().default("create"),
  resourceId: z.string().optional(),
  existingFileIds: z.array(z.string()).optional().default([]),
  files: z.array(presignFileSchema).min(1).max(MAX_FILES_PER_RESOURCE),
});

function sanitizeContentType(raw?: string): string {
  const cleaned = (raw ?? "").replace(/[\r\n]+/g, "").trim();
  return cleaned || "application/octet-stream";
}

export async function POST(request: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rate = checkRateLimit(`presign:${userId}`, 30, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const body = await request.json().catch(() => null);
    const parsed = presignRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid upload presign request." },
        { status: 400 },
      );
    }

    if (!isObjectStorageConfigured()) {
      return NextResponse.json({ directUpload: false, uploads: [] });
    }

    const { mode, resourceId, existingFileIds, files } = parsed.data;

    let existingCount = 0;
    let existingBytes = 0;

    if (mode === "edit") {
      if (!resourceId || !isValidUuid(resourceId)) {
        return NextResponse.json(
          { error: "Invalid resource ID." },
          { status: 400 },
        );
      }

      const existingResource = await db.resources.findUnique({
        where: { resource_id: resourceId },
        select: { resource_id: true, uploaded_by: true },
      });
      if (!existingResource) {
        return NextResponse.json(
          { error: "Resource not found." },
          { status: 404 },
        );
      }
      if (
        existingResource.uploaded_by !== userId &&
        !isModeratorEmail(session?.user?.email)
      ) {
        return NextResponse.json(
          { error: "Forbidden. You are not authorised to edit this resource." },
          { status: 403 },
        );
      }

      if (!existingFileIds.every(isValidUuid)) {
        return NextResponse.json(
          { error: "One or more existing file IDs are invalid." },
          { status: 400 },
        );
      }

      const uniqueExistingIds = Array.from(new Set(existingFileIds));
      if (uniqueExistingIds.length > 0) {
        const keptFiles = await db.resource_files.findMany({
          where: {
            resource_id: resourceId,
            file_id: { in: uniqueExistingIds },
          },
          select: { file_id: true, file_size: true },
        });
        if (keptFiles.length !== uniqueExistingIds.length) {
          return NextResponse.json(
            {
              error:
                "One or more existing file IDs do not belong to this resource.",
            },
            { status: 400 },
          );
        }
        existingCount = keptFiles.length;
        existingBytes = keptFiles.reduce(
          (sum, f) => sum + Number(f.file_size ?? 0),
          0,
        );
      }
    }

    if (existingCount + files.length > MAX_FILES_PER_RESOURCE) {
      return NextResponse.json(
        {
          error: `A resource can have at most ${MAX_FILES_PER_RESOURCE} files.`,
        },
        { status: 400 },
      );
    }

    let totalBytes = existingBytes;
    const prepared: Array<{
      storageKey: string;
      fileName: string;
      contentType: string;
      size: number;
    }> = [];

    for (const file of files) {
      if (file.size === 0) {
        return NextResponse.json(
          { error: "Empty (0-byte) files cannot be uploaded." },
          { status: 400 },
        );
      }

      const { displayName, diskName } = sanitizeUploadedFileName(file.name);

      if (file.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          {
            error: `File "${displayName}" exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB per-file limit.`,
          },
          { status: 400 },
        );
      }

      totalBytes += file.size;
      if (totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
        return NextResponse.json(
          {
            error: `Total upload size exceeds the ${MAX_TOTAL_UPLOAD_BYTES / (1024 * 1024)} MB limit.`,
          },
          { status: 400 },
        );
      }

      prepared.push({
        storageKey: `${crypto.randomUUID()}-${diskName}`,
        fileName: displayName,
        contentType: sanitizeContentType(file.type),
        size: file.size,
      });
    }

    const uploads = await Promise.all(
      prepared.map(async (item) => ({
        storageKey: item.storageKey,
        fileName: item.fileName,
        contentType: item.contentType,
        uploadUrl: await createPresignedPutUrl(
          item.storageKey,
          item.contentType,
        ),
        uploadToken: createUploadToken({
          userId,
          storageKey: item.storageKey,
          fileName: item.fileName,
          contentType: item.contentType,
          expectedSize: item.size,
        }),
      })),
    );

    return NextResponse.json({ directUpload: true, uploads });
  } catch (error) {
    if (error instanceof FileValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Failed to generate upload URLs:", error);
    return NextResponse.json(
      { error: "Failed to prepare file upload." },
      { status: 500 },
    );
  }
}
