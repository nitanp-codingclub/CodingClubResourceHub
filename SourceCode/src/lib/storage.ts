import crypto from "node:crypto";
import { type FileHandle, mkdir, open, unlink } from "node:fs/promises";
import path from "node:path";

import {
  ALLOWED_UPLOAD_EXTENSIONS,
  extractSanitizedBaseName,
  getNormalizedFileExtension,
  MAX_FILE_SIZE_BYTES,
  MAX_FILENAME_LENGTH,
  MAX_FILES_PER_RESOURCE,
  MAX_TOTAL_UPLOAD_BYTES,
} from "./uploadRules";

export { MAX_FILE_SIZE_BYTES, MAX_FILES_PER_RESOURCE, MAX_TOTAL_UPLOAD_BYTES };

export class FileValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileValidationError";
  }
}

export function validateUploadBatch(
  files: File[],
  existingFileCount = 0,
  existingBytes = 0,
): void {
  const nonEmptyFiles = files.filter((f) => f instanceof File && f.size > 0);
  if (existingFileCount + nonEmptyFiles.length > MAX_FILES_PER_RESOURCE) {
    throw new FileValidationError(
      `A resource can have at most ${MAX_FILES_PER_RESOURCE} files.`,
    );
  }

  let totalBytes = Math.max(0, existingBytes);
  for (const file of nonEmptyFiles) {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new FileValidationError(
        `File "${file.name}" exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB per-file limit.`,
      );
    }
    totalBytes += file.size;
  }

  if (nonEmptyFiles.length > 0 && totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
    throw new FileValidationError(
      `Total upload size exceeds the ${MAX_TOTAL_UPLOAD_BYTES / (1024 * 1024)} MB limit.`,
    );
  }
}

const ALLOWED_EXTENSIONS = new Set<string>(ALLOWED_UPLOAD_EXTENSIONS);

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

const HEADER_PROBE_BYTES = 512;

function hasPrefix(buf: Buffer, bytes: number[], offset = 0): boolean {
  if (buf.length < offset + bytes.length) return false;
  return bytes.every((b, idx) => buf[offset + idx] === b);
}

function validateFileHeader(ext: string, header: Buffer): void {
  if (ext === ".pdf") {
    if (!hasPrefix(header, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
      throw new FileValidationError("Invalid PDF file signature.");
    }
    return;
  }

  if (ext === ".png") {
    if (!hasPrefix(header, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
      throw new FileValidationError("Invalid PNG file signature.");
    }
    return;
  }

  if (ext === ".jpg" || ext === ".jpeg") {
    if (!hasPrefix(header, [0xff, 0xd8, 0xff])) {
      throw new FileValidationError("Invalid JPEG file signature.");
    }
    return;
  }

  if (ext === ".gif") {
    const signature = header.subarray(0, 6).toString("ascii");
    if (signature !== "GIF87a" && signature !== "GIF89a") {
      throw new FileValidationError("Invalid GIF file signature.");
    }
    return;
  }

  if (ext === ".webp") {
    const riff = header.subarray(0, 4).toString("ascii");
    const webp = header.subarray(8, 12).toString("ascii");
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
      hasPrefix(header, [0x50, 0x4b, 0x03, 0x04]) ||
      hasPrefix(header, [0x50, 0x4b, 0x05, 0x06]);
    if (!isZip) {
      throw new FileValidationError(`Invalid ${ext} archive signature.`);
    }
    return;
  }

  if (ext === ".doc" || ext === ".ppt" || ext === ".xls") {
    if (!hasPrefix(header, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
      throw new FileValidationError(`Invalid ${ext} file signature.`);
    }
    return;
  }

  if (ext === ".tar") {
    if (
      header.length < 262 ||
      header.subarray(257, 262).toString("ascii") !== "ustar"
    ) {
      throw new FileValidationError("Invalid .tar archive signature.");
    }
    return;
  }

  if (ext === ".gz") {
    if (!hasPrefix(header, [0x1f, 0x8b])) {
      throw new FileValidationError("Invalid GZIP file signature.");
    }
  }
}

async function writeFullBuffer(
  handle: FileHandle,
  buffer: Buffer,
): Promise<void> {
  let offset = 0;
  while (offset < buffer.length) {
    const { bytesWritten } = await handle.write(
      buffer,
      offset,
      buffer.length - offset,
    );
    if (bytesWritten === 0) {
      throw new Error("Short write while storing uploaded file.");
    }
    offset += bytesWritten;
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

function sanitizeUploadedFileName(rawName: string): {
  displayName: string;
  diskName: string;
  ext: string;
} {
  const displayName = extractSanitizedBaseName(rawName);
  if (!displayName) {
    throw new FileValidationError("Uploaded file must have a valid name.");
  }

  if (displayName.length > MAX_FILENAME_LENGTH) {
    throw new FileValidationError(
      `File name "${displayName.slice(0, 40)}..." exceeds the ${MAX_FILENAME_LENGTH}-character limit.`,
    );
  }

  const ext = getNormalizedFileExtension(displayName);
  if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
    throw new FileValidationError(
      `File type "${ext || "unknown"}" is not allowed.`,
    );
  }

  const rawStem = displayName.slice(0, displayName.length - ext.length);
  const safeStem =
    rawStem.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "") || "file";
  const maxStemLen = Math.max(1, MAX_FILENAME_LENGTH - ext.length);
  const diskName = `${safeStem.slice(0, maxStemLen)}${ext}`;

  return { displayName, diskName, ext };
}

export async function saveFileLocally(file: File): Promise<StoredFile> {
  const { displayName, diskName, ext } = sanitizeUploadedFileName(file.name);

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new FileValidationError(
      `File "${displayName}" exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB per-file limit.`,
    );
  }

  const uploadDir = getUploadDir();
  const storedFileName = `${crypto.randomUUID()}-${diskName}`;
  const filePath = resolveStoredFilePath(storedFileName);
  const isText = TEXT_EXTENSIONS.has(ext);
  const reader = file.stream().getReader();

  const pendingChunks: Buffer[] = [];
  let pendingBytes = 0;
  let totalBytes = 0;
  let headerValidated = false;
  let fileHandle: FileHandle | null = null;
  let fileCreated = false;

  const openAndFlushPending = async (probeBytes?: Buffer) => {
    const header =
      probeBytes ??
      (pendingChunks.length === 1
        ? pendingChunks[0].subarray(0, HEADER_PROBE_BYTES)
        : Buffer.concat(pendingChunks).subarray(0, HEADER_PROBE_BYTES));
    validateFileHeader(ext, header);
    headerValidated = true;

    await mkdir(uploadDir, { recursive: true });
    fileHandle = await open(filePath, "wx");
    fileCreated = true;
    for (const pending of pendingChunks) {
      await writeFullBuffer(fileHandle, pending);
    }
    pendingChunks.length = 0;
    pendingBytes = 0;
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      const chunk = Buffer.from(
        value.buffer,
        value.byteOffset,
        value.byteLength,
      );
      totalBytes += chunk.length;

      if (totalBytes > MAX_FILE_SIZE_BYTES) {
        throw new FileValidationError(
          `File "${displayName}" exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB per-file limit.`,
        );
      }

      if (isText && chunk.includes(0x00)) {
        throw new FileValidationError(
          `Binary content is not allowed in ${ext} files.`,
        );
      }

      if (!headerValidated) {
        pendingChunks.push(chunk);
        pendingBytes += chunk.length;
        if (pendingBytes >= HEADER_PROBE_BYTES) {
          await openAndFlushPending();
        }
      } else if (fileHandle) {
        await writeFullBuffer(fileHandle, chunk);
      }
    }

    if (!headerValidated) {
      if (totalBytes === 0) {
        throw new FileValidationError(
          "Empty (0-byte) files cannot be uploaded.",
        );
      }
      await openAndFlushPending(Buffer.concat(pendingChunks));
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (fileHandle) {
      const handleToClose: FileHandle = fileHandle;
      fileHandle = null;
      await handleToClose.close().catch(() => {});
    }
    if (fileCreated) {
      await unlink(filePath).catch(() => {});
    }
    throw error;
  } finally {
    if (fileHandle) {
      const handleToClose: FileHandle = fileHandle;
      fileHandle = null;
      await handleToClose.close().catch(() => {});
    }
  }

  return {
    fileName: displayName,
    fileType: file.type || "application/octet-stream",
    fileSize: BigInt(totalBytes),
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
