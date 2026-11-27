import crypto from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export class FileValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileValidationError";
  }
}

export const MAX_FILE_SIZE_BYTES = 30 * 1024 * 1024;
export const MAX_TOTAL_UPLOAD_BYTES = 60 * 1024 * 1024;
export const MAX_FILES_PER_RESOURCE = 20;

export function validateUploadBatch(
  files: File[],
  existingFileCount = 0,
): void {
  const nonEmptyFiles = files.filter((f) => f instanceof File && f.size > 0);
  if (existingFileCount + nonEmptyFiles.length > MAX_FILES_PER_RESOURCE) {
    throw new FileValidationError(
      `A resource can have at most ${MAX_FILES_PER_RESOURCE} files.`,
    );
  }

  let totalBytes = 0;
  for (const file of nonEmptyFiles) {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new FileValidationError(
        `File "${file.name}" exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB per-file limit.`,
      );
    }
    totalBytes += file.size;
  }

  if (totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
    throw new FileValidationError(
      `Total upload size exceeds the ${MAX_TOTAL_UPLOAD_BYTES / (1024 * 1024)} MB limit.`,
    );
  }
}

const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".yaml",
  ".yml",
  ".doc",
  ".docx",
  ".ppt",
  ".pptx",
  ".xls",
  ".xlsx",
  ".odt",
  ".ods",
  ".odp",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".zip",
  ".tar",
  ".gz",
  ".py",
  ".c",
  ".cpp",
  ".h",
  ".hpp",
  ".java",
  ".ts",
  ".tsx",
  ".css",
  ".sql",
  ".ipynb",
  ".rs",
  ".go",
]);

const TEXT_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".yaml",
  ".yml",
  ".py",
  ".c",
  ".cpp",
  ".h",
  ".hpp",
  ".java",
  ".ts",
  ".tsx",
  ".css",
  ".sql",
  ".ipynb",
  ".rs",
  ".go",
]);

function hasPrefix(buf: Buffer, bytes: number[], offset = 0): boolean {
  if (buf.length < offset + bytes.length) return false;
  return bytes.every((b, idx) => buf[offset + idx] === b);
}

function validateFileContent(ext: string, buffer: Buffer): void {
  if (ext === ".pdf") {
    if (!hasPrefix(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
      throw new FileValidationError("Invalid PDF file signature.");
    }
    return;
  }

  if (ext === ".png") {
    if (!hasPrefix(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
      throw new FileValidationError("Invalid PNG file signature.");
    }
    return;
  }

  if (ext === ".jpg" || ext === ".jpeg") {
    if (!hasPrefix(buffer, [0xff, 0xd8, 0xff])) {
      throw new FileValidationError("Invalid JPEG file signature.");
    }
    return;
  }

  if (ext === ".gif") {
    const header = buffer.subarray(0, 6).toString("ascii");
    if (header !== "GIF87a" && header !== "GIF89a") {
      throw new FileValidationError("Invalid GIF file signature.");
    }
    return;
  }

  if (ext === ".webp") {
    const riff = buffer.subarray(0, 4).toString("ascii");
    const webp = buffer.subarray(8, 12).toString("ascii");
    if (riff !== "RIFF" || webp !== "WEBP") {
      throw new FileValidationError("Invalid WEBP file signature.");
    }
    return;
  }

  if (
    ext === ".zip" ||
    ext === ".docx" ||
    ext === ".pptx" ||
    ext === ".xlsx" ||
    ext === ".odt" ||
    ext === ".ods" ||
    ext === ".odp"
  ) {
    const isZip =
      hasPrefix(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
      hasPrefix(buffer, [0x50, 0x4b, 0x05, 0x06]);
    if (!isZip) {
      throw new FileValidationError(`Invalid ${ext} archive signature.`);
    }
    return;
  }

  if (ext === ".gz") {
    if (!hasPrefix(buffer, [0x1f, 0x8b])) {
      throw new FileValidationError("Invalid GZIP file signature.");
    }
    return;
  }

  if (TEXT_EXTENSIONS.has(ext) && buffer.includes(0x00)) {
    throw new FileValidationError(
      `Binary content is not allowed in ${ext} files.`,
    );
  }
}

export function getUploadDir(): string {
  return path.resolve(process.cwd(), "storage", "uploads");
}

export function resolveStoredFilePath(storageKey: string): string {
  const uploadDir = getUploadDir();
  const safeName = path.basename(storageKey);
  if (!safeName || safeName === "." || safeName === "..") {
    throw new Error("Invalid storage key");
  }
  const resolved = path.resolve(uploadDir, safeName);
  if (!resolved.startsWith(`${uploadDir}${path.sep}`)) {
    throw new Error("Invalid file path detected");
  }
  return resolved;
}

export type StoredFile = {
  fileName: string;
  fileType: string;
  fileSize: bigint;
  storageKey: string;
};

export async function saveFileLocally(file: File): Promise<StoredFile> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new FileValidationError(
      `File "${file.name}" exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB per-file limit.`,
    );
  }

  const sanitizedOriginalName = path
    .basename(file.name)
    .replace(/[^a-zA-Z0-9.-]/g, "_");
  const ext = path.extname(sanitizedOriginalName).toLowerCase();

  if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
    throw new FileValidationError(
      `File type "${ext || "unknown"}" is not allowed.`,
    );
  }

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  validateFileContent(ext, buffer);

  const uploadDir = getUploadDir();
  await mkdir(uploadDir, { recursive: true });

  const storedFileName = `${crypto.randomUUID()}-${sanitizedOriginalName}`;
  const filePath = resolveStoredFilePath(storedFileName);
  await writeFile(filePath, buffer);
  return {
    fileName: file.name,
    fileType: file.type || "application/octet-stream",
    fileSize: BigInt(file.size),
    storageKey: storedFileName,
  };
}

/** Delete locally stored upload files by storageKey, ignoring missing files. */
export async function deleteLocalFiles(storageKeys: string[]): Promise<void> {
  if (storageKeys.length === 0) return;

  const uniqueKeys = new Set(storageKeys);

  await Promise.all(
    Array.from(uniqueKeys).map(async (storageKey) => {
      if (!storageKey || typeof storageKey !== "string") return;

      try {
        const filePath = resolveStoredFilePath(storageKey);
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
