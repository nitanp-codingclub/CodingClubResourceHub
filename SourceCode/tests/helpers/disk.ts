import { readdir, rmdir, unlink } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { getUploadDir, resolveStoredFilePath } from "@/lib/storage";

let uploadDirExistedBefore = false;
let baselineUploadFiles = new Set<string>();

export async function snapshotExistingUploads(): Promise<Set<string>> {
  const uploadDir = getUploadDir();
  try {
    const entries = await readdir(uploadDir);
    uploadDirExistedBefore = true;
    baselineUploadFiles = new Set(entries);
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      uploadDirExistedBefore = false;
      baselineUploadFiles = new Set();
    } else {
      throw error;
    }
  }
  return new Set(baselineUploadFiles);
}

export function getBaselineUploadFiles(): Set<string> {
  return new Set(baselineUploadFiles);
}

export async function listTestCreatedUploads(): Promise<string[]> {
  const uploadDir = getUploadDir();
  try {
    const entries = await readdir(uploadDir);
    return entries.filter((name) => !baselineUploadFiles.has(name));
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

export async function cleanupTestUploads(): Promise<void> {
  const uploadDir = getUploadDir();
  const keysToRemove = new Set<string>();

  const dbFiles = await db.resource_files.findMany({
    select: { storage_key: true },
  });
  for (const row of dbFiles) {
    const base = path.basename(row.storage_key);
    if (base && !baselineUploadFiles.has(base)) {
      keysToRemove.add(base);
    }
  }

  for (const fileName of await listTestCreatedUploads()) {
    keysToRemove.add(fileName);
  }

  await Promise.all(
    Array.from(keysToRemove).map(async (fileName) => {
      try {
        await unlink(resolveStoredFilePath(fileName));
      } catch (error) {
        if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") {
          throw error;
        }
      }
    }),
  );

  if (!uploadDirExistedBefore) {
    try {
      const remaining = await readdir(uploadDir);
      if (remaining.length === 0) {
        await rmdir(uploadDir);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") {
        throw error;
      }
    }
  }
}

