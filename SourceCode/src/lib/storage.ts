import crypto from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export type StoredFile = {
  fileName: string;
  fileType: string;
  fileSize: bigint;
  storageKey: string; // The web path used in static serving
};

function getUploadDir(): string {
  return path.resolve(process.cwd(), "public", "uploads");
}

function resolveUploadPath(uploadDir: string, fileName: string): string {
  const filePath = path.resolve(uploadDir, fileName);
  if (!filePath.startsWith(`${uploadDir}${path.sep}`)) {
    throw new Error("Invalid file path detected");
  }
  return filePath;
}

/** Save an uploaded file to local disk under public/uploads. */
export async function saveFileLocally(file: File): Promise<StoredFile> {
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  const uploadDir = getUploadDir();
  await mkdir(uploadDir, { recursive: true });

  const sanitizedOriginalName = path
    .basename(file.name)
    .replace(/[^a-zA-Z0-9.-]/g, "_");

  const storedFileName = `${crypto.randomUUID()}-${sanitizedOriginalName}`;
  const filePath = resolveUploadPath(uploadDir, storedFileName);

  await writeFile(filePath, buffer);

  return {
    fileName: file.name,
    fileType: file.type || "application/octet-stream",
    fileSize: BigInt(file.size),
    storageKey: `/uploads/${storedFileName}`,
  };
}

/** Delete locally stored upload files by storageKey, ignoring missing files. */
export async function deleteLocalFiles(storageKeys: string[]): Promise<void> {
  if (storageKeys.length === 0) return;

  const uploadDir = getUploadDir();
  const uniqueKeys = new Set(storageKeys);

  await Promise.all(
    Array.from(uniqueKeys).map(async (storageKey) => {
      if (!storageKey || typeof storageKey !== "string") return;

      const fileName = path.basename(storageKey);
      if (!fileName || fileName === "." || fileName === "..") return;

      try {
        const filePath = resolveUploadPath(uploadDir, fileName);
        await unlink(filePath);
      } catch (error) {
        if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
          return;
        }
        console.error("Failed to delete local file:", storageKey, error);
      }
    }),
  );
}
