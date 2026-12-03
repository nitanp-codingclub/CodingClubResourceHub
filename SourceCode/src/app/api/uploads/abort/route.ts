import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import {
  deleteStoredFiles,
  extractOwnedStorageKeysFromTokens,
  MAX_FILES_PER_RESOURCE,
} from "@/lib/storage";

const abortRequestSchema = z.object({
  uploadTokens: z.array(z.string()).min(1).max(MAX_FILES_PER_RESOURCE),
});

export async function POST(request: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rate = checkRateLimit(`upload-abort:${userId}`, 30, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const body = await request.json().catch(() => null);
    const parsed = abortRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid abort request." },
        { status: 400 },
      );
    }

    const ownedKeys = extractOwnedStorageKeysFromTokens(
      parsed.data.uploadTokens,
      userId,
    );
    if (ownedKeys.length === 0) {
      return NextResponse.json({ deletedCount: 0 });
    }

    // Never delete keys already attached to a committed database record.
    const referenced = await db.resource_files.findMany({
      where: { storage_key: { in: ownedKeys } },
      select: { storage_key: true },
    });
    const referencedSet = new Set(referenced.map((row) => row.storage_key));
    const keysToDelete = ownedKeys.filter((key) => !referencedSet.has(key));

    await deleteStoredFiles(keysToDelete);
    return NextResponse.json({ deletedCount: keysToDelete.length });
  } catch (error) {
    console.error("Failed to abort uploaded files:", error);
    return NextResponse.json(
      { error: "Failed to clean up uploaded files." },
      { status: 500 },
    );
  }
}
