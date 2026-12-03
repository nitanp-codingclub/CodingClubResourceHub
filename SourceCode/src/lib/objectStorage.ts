import crypto from "node:crypto";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export type ObjectStorageConfig = {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  region: string;
};

export type SignedUploadTokenPayload = {
  v: 1;
  uid: string;
  key: string;
  name: string;
  type: string;
  size: number;
  exp: number;
};

const UPLOAD_TOKEN_TTL_SECONDS = 15 * 60;

const globalForS3 = globalThis as unknown as {
  s3Client?: S3Client;
  s3ClientKey?: string;
};

function inferRegionFromEndpoint(endpoint?: string): string | null {
  if (!endpoint) return null;
  const match = endpoint.match(
    /\.([a-z]{2}-[a-z]+-\d+)\.(?:aws\.)?(?:neon\.tech|amazonaws\.com)/i,
  );
  return match?.[1]?.toLowerCase() ?? null;
}

/**
 * Reads Neon Object Storage / S3-compatible configuration from environment
 * variables. Returns null when running with local disk storage (dev/tests).
 */
export function getObjectStorageConfig(): ObjectStorageConfig | null {
  const endpoint = (
    process.env.AWS_ENDPOINT_URL_S3 ||
    process.env.S3_ENDPOINT ||
    ""
  ).trim();
  const accessKeyId = (process.env.AWS_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.AWS_SECRET_ACCESS_KEY || "").trim();
  const bucket = (
    process.env.S3_BUCKET_NAME ||
    process.env.NEON_STORAGE_BUCKET ||
    process.env.AWS_S3_BUCKET_NAME ||
    ""
  ).trim();

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    return null;
  }

  const region =
    (process.env.AWS_REGION || "").trim() ||
    inferRegionFromEndpoint(endpoint) ||
    "us-east-2";

  return {
    endpoint,
    accessKeyId,
    secretAccessKey,
    bucket,
    region,
  };
}

export function isObjectStorageConfigured(): boolean {
  return getObjectStorageConfig() !== null;
}

function getRequiredConfig(): ObjectStorageConfig {
  const config = getObjectStorageConfig();
  if (!config) {
    throw new Error("Object storage is not configured.");
  }
  return config;
}

export function getS3Client(): S3Client {
  const config = getRequiredConfig();
  const cacheKey = `${config.endpoint}|${config.region}|${config.accessKeyId}|${config.bucket}`;

  if (globalForS3.s3Client && globalForS3.s3ClientKey === cacheKey) {
    return globalForS3.s3Client;
  }

  const client = new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  if (process.env.NODE_ENV !== "test") {
    globalForS3.s3Client = client;
    globalForS3.s3ClientKey = cacheKey;
  }

  return client;
}

function getUploadTokenSecret(): string {
  const secret = (
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    ""
  ).trim();
  if (!secret) {
    throw new Error("AUTH_SECRET must be set to sign direct upload tokens.");
  }
  return secret;
}

function signPayload(encodedPayload: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
}

export function createUploadToken(input: {
  userId: string;
  storageKey: string;
  fileName: string;
  contentType: string;
  expectedSize: number;
}): string {
  const payload: SignedUploadTokenPayload = {
    v: 1,
    uid: input.userId,
    key: input.storageKey,
    name: input.fileName,
    type: input.contentType,
    size: input.expectedSize,
    exp: Math.floor(Date.now() / 1000) + UPLOAD_TOKEN_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = signPayload(encoded, getUploadTokenSecret());
  return `${encoded}.${sig}`;
}

export function verifyUploadToken(
  token: string,
  expectedUserId: string,
): SignedUploadTokenPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  let secret: string;
  try {
    secret = getUploadTokenSecret();
  } catch {
    return null;
  }

  const expectedSig = signPayload(encoded, secret);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<SignedUploadTokenPayload>;

    if (
      parsed.v !== 1 ||
      parsed.uid !== expectedUserId ||
      typeof parsed.key !== "string" ||
      !parsed.key ||
      parsed.key.includes("/") ||
      parsed.key.includes("\\") ||
      parsed.key === "." ||
      parsed.key === ".." ||
      typeof parsed.name !== "string" ||
      !parsed.name ||
      typeof parsed.type !== "string" ||
      typeof parsed.size !== "number" ||
      !Number.isFinite(parsed.size) ||
      parsed.size <= 0 ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return parsed as SignedUploadTokenPayload;
  } catch {
    return null;
  }
}

export function isObjectNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    err.name === "NotFound" ||
    err.name === "NoSuchKey" ||
    err.Code === "NoSuchKey" ||
    err.$metadata?.httpStatusCode === 404
  );
}

export async function createPresignedPutUrl(
  storageKey: string,
  contentType: string,
): Promise<string> {
  const { bucket } = getRequiredConfig();
  const client = getS3Client();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: storageKey,
    ContentType: contentType,
  });
  return getSignedUrl(client, command, { expiresIn: UPLOAD_TOKEN_TTL_SECONDS });
}

export async function putObjectBuffer(
  storageKey: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  const { bucket } = getRequiredConfig();
  const client = getS3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      Body: body,
      ContentType: contentType,
      ContentLength: body.length,
    }),
  );
}

export async function headObjectMetadata(
  storageKey: string,
): Promise<{ size: number; contentType?: string } | null> {
  const { bucket } = getRequiredConfig();
  const client = getS3Client();
  try {
    const res = await client.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: storageKey,
      }),
    );
    return {
      size: Number(res.ContentLength ?? 0),
      contentType: res.ContentType,
    };
  } catch (error) {
    if (isObjectNotFoundError(error)) {
      return null;
    }
    throw error;
  }
}

export async function getObjectRangeBytes(
  storageKey: string,
  startByte: number,
  endByteInclusive: number,
): Promise<Buffer | null> {
  const { bucket } = getRequiredConfig();
  const client = getS3Client();
  try {
    const res = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Range: `bytes=${startByte}-${endByteInclusive}`,
      }),
    );
    if (!res.Body) return Buffer.alloc(0);
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  } catch (error) {
    if (isObjectNotFoundError(error)) {
      return null;
    }
    throw error;
  }
}

export async function openObjectWebStream(
  storageKey: string,
): Promise<{ size: number; stream: ReadableStream<Uint8Array> } | null> {
  const { bucket } = getRequiredConfig();
  const client = getS3Client();
  try {
    const res = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: storageKey,
      }),
    );
    if (!res.Body) {
      return null;
    }
    return {
      size: Number(res.ContentLength ?? 0),
      stream: res.Body.transformToWebStream() as ReadableStream<Uint8Array>,
    };
  } catch (error) {
    if (isObjectNotFoundError(error)) {
      return null;
    }
    throw error;
  }
}

export async function* iterateObjectChunks(
  storageKey: string,
): AsyncGenerator<Uint8Array, void, undefined> {
  const { bucket } = getRequiredConfig();
  const client = getS3Client();
  const res = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: storageKey,
    }),
  );

  if (!res.Body) return;

  const stream = res.Body.transformToWebStream() as ReadableStream<Uint8Array>;
  const reader = stream.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        yield value;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function deleteObjectsByKey(storageKeys: string[]): Promise<void> {
  if (storageKeys.length === 0) return;
  const { bucket } = getRequiredConfig();
  const client = getS3Client();
  const uniqueKeys = Array.from(
    new Set(storageKeys.filter((k) => typeof k === "string" && k.length > 0)),
  );

  const BATCH_SIZE = 1000;
  for (let i = 0; i < uniqueKeys.length; i += BATCH_SIZE) {
    const chunk = uniqueKeys.slice(i, i + BATCH_SIZE);
    try {
      await client.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: {
            Objects: chunk.map((Key) => ({ Key })),
            Quiet: true,
          },
        }),
      );
    } catch (error) {
      console.error("Failed to delete objects from storage:", chunk, error);
    }
  }
}
