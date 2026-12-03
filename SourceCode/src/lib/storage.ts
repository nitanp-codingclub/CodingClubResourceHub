import crypto from "node:crypto";
import { type FileHandle, mkdir, open, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import {
  deleteObjectsByKey,
  getObjectRangeBytes,
  headObjectMetadata,
  isObjectStorageConfigured,
  iterateObjectChunks,
  openObjectWebStream,
  putObjectBuffer,
  verifyUploadToken,
} from "./objectStorage";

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

export function sanitizeUploadedFileName(rawName: string): {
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

const TEXT_HEADER_PROBE_BYTES = 64 * 1024;

/** Save a multipart File to Neon Object Storage (when configured) or local disk. */
export async function storeUploadedFile(file: File): Promise<StoredFile> {
  if (!isObjectStorageConfigured()) {
    return saveFileLocally(file);
  }

  const { displayName, diskName, ext } = sanitizeUploadedFileName(file.name);
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new FileValidationError(
      `File "${displayName}" exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB per-file limit.`,
    );
  }

  const isText = TEXT_EXTENSIONS.has(ext);
  const reader = file.stream().getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;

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
      chunks.push(chunk);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }

  if (totalBytes === 0) {
    throw new FileValidationError("Empty (0-byte) files cannot be uploaded.");
  }

  const body = Buffer.concat(chunks);
  validateFileHeader(ext, body.subarray(0, HEADER_PROBE_BYTES));

  const storedFileName = `${crypto.randomUUID()}-${diskName}`;
  const contentType = file.type || "application/octet-stream";
  await putObjectBuffer(storedFileName, body, contentType);

  return {
    fileName: displayName,
    fileType: contentType,
    fileSize: BigInt(totalBytes),
    storageKey: storedFileName,
  };
}

/**
 * Verify direct-to-object-storage uploads via signed upload tokens, HeadObject
 * size checks, and bounded Range byte header validation.
 */
export async function verifyDirectUploadedFiles(
  tokens: string[],
  currentUserId: string,
  existingFileCount = 0,
  existingBytes = 0,
): Promise<StoredFile[]> {
  if (tokens.length === 0) return [];
  if (!isObjectStorageConfigured()) {
    throw new FileValidationError(
      "Direct upload tokens require object storage configuration.",
    );
  }

  const payloads = [];
  const seenKeys = new Set<string>();

  for (const token of tokens) {
    const payload = verifyUploadToken(token, currentUserId);
    if (!payload) {
      throw new FileValidationError(
        "One or more uploaded file tokens are invalid or expired.",
      );
    }
    if (seenKeys.has(payload.key)) {
      throw new FileValidationError("Duplicate upload token provided.");
    }
    seenKeys.add(payload.key);
    payloads.push(payload);
  }

  if (existingFileCount + payloads.length > MAX_FILES_PER_RESOURCE) {
    throw new FileValidationError(
      `A resource can have at most ${MAX_FILES_PER_RESOURCE} files.`,
    );
  }

  const verified: StoredFile[] = [];
  let totalBytes = Math.max(0, existingBytes);

  for (const payload of payloads) {
    const { displayName, ext } = sanitizeUploadedFileName(payload.name);
    const meta = await headObjectMetadata(payload.key);
    if (!meta) {
      throw new FileValidationError(
        `Uploaded file "${displayName}" could not be found in storage.`,
      );
    }
    if (meta.size <= 0) {
      throw new FileValidationError("Empty (0-byte) files cannot be uploaded.");
    }
    if (meta.size > MAX_FILE_SIZE_BYTES) {
      throw new FileValidationError(
        `File "${displayName}" exceeds the ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB per-file limit.`,
      );
    }
    totalBytes += meta.size;
    if (totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
      throw new FileValidationError(
        `Total upload size exceeds the ${MAX_TOTAL_UPLOAD_BYTES / (1024 * 1024)} MB limit.`,
      );
    }

    const isText = TEXT_EXTENSIONS.has(ext);
    const probeLimit = isText
      ? TEXT_HEADER_PROBE_BYTES - 1
      : HEADER_PROBE_BYTES - 1;
    const probe = await getObjectRangeBytes(payload.key, 0, probeLimit);
    if (!probe || probe.length === 0) {
      throw new FileValidationError(
        `Uploaded file "${displayName}" could not be verified in storage.`,
      );
    }

    if (isText && probe.includes(0x00)) {
      throw new FileValidationError(
        `Binary content is not allowed in ${ext} files.`,
      );
    }
    validateFileHeader(ext, probe.subarray(0, HEADER_PROBE_BYTES));

    verified.push({
      fileName: displayName,
      fileType: payload.type || meta.contentType || "application/octet-stream",
      fileSize: BigInt(meta.size),
      storageKey: payload.key,
    });
  }

  return verified;
}

/** Extract storage keys from valid upload tokens owned by currentUserId. */
export function extractOwnedStorageKeysFromTokens(
  tokens: string[],
  currentUserId: string,
): string[] {
  const keys: string[] = [];
  for (const token of tokens) {
    const payload = verifyUploadToken(token, currentUserId);
    if (payload) {
      keys.push(payload.key);
    }
  }
  return keys;
}

/** Delete files from active storage backend (Neon Object Storage or local disk). */
export async function deleteStoredFiles(storageKeys: string[]): Promise<void> {
  if (storageKeys.length === 0) return;
  if (isObjectStorageConfigured()) {
    await deleteObjectsByKey(storageKeys);
    return;
  }
  await deleteLocalFiles(storageKeys);
}

/** Check stored file existence and byte size on active storage backend. */
export async function statStoredFile(
  storageKey: string,
): Promise<{ size: number } | null> {
  if (isObjectStorageConfigured()) {
    const meta = await headObjectMetadata(storageKey);
    return meta ? { size: meta.size } : null;
  }

  try {
    const diskPath = resolveStoredFilePath(storageKey);
    const info = await stat(/*turbopackIgnore: true*/ diskPath);
    if (!info.isFile()) return null;
    return { size: info.size };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return null;
    }
    throw error;
  }
}

/** Open a stored file for GET/HEAD HTTP serving across active backend. */
export async function openStoredFileForServing(
  storageKey: string,
  headOnly: boolean,
): Promise<{ size: number; stream: ReadableStream<Uint8Array> | null } | null> {
  if (isObjectStorageConfigured()) {
    if (headOnly) {
      const meta = await headObjectMetadata(storageKey);
      return meta ? { size: meta.size, stream: null } : null;
    }
    return openObjectWebStream(storageKey);
  }

  try {
    const diskPath = resolveStoredFilePath(storageKey);
    const fileHandle = await open(diskPath, "r");
    try {
      const fileStat = await fileHandle.stat();
      if (!fileStat.isFile()) {
        await fileHandle.close();
        return null;
      }
      if (headOnly) {
        await fileHandle.close();
        return { size: fileStat.size, stream: null };
      }
      const stream = Readable.toWeb(
        fileHandle.createReadStream(),
      ) as unknown as ReadableStream<Uint8Array>;
      return { size: fileStat.size, stream };
    } catch (streamError) {
      await fileHandle.close().catch(() => {});
      throw streamError;
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return null;
    }
    throw error;
  }
}

const STREAM_CHUNK_BYTES = 64 * 1024;

/** Stream stored file contents as chunks from Neon Object Storage or local disk. */
export async function* iterateStoredFileChunks(
  storageKey: string,
): AsyncGenerator<Uint8Array, void, undefined> {
  if (isObjectStorageConfigured()) {
    yield* iterateObjectChunks(storageKey);
    return;
  }

  const diskPath = resolveStoredFilePath(storageKey);
  const handle = await open(diskPath, "r");
  const readBuffer = Buffer.allocUnsafe(STREAM_CHUNK_BYTES);

  try {
    while (true) {
      const { bytesRead } = await handle.read(
        readBuffer,
        0,
        readBuffer.length,
        null,
      );
      if (bytesRead === 0) break;
      yield new Uint8Array(readBuffer.subarray(0, bytesRead));
    }
  } finally {
    await handle.close().catch(() => {});
  }
}
