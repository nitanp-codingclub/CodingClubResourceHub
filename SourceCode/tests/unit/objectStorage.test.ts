import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as objectStorage from "@/lib/objectStorage";
import {
  FileValidationError,
  MAX_TOTAL_UPLOAD_BYTES,
  verifyDirectUploadedFiles,
} from "@/lib/storage";

const ORIGINAL_ENV = { ...process.env };

function setTestObjectStorageEnv() {
  process.env.AWS_ENDPOINT_URL_S3 =
    "https://br-test.storage.us-east-2.aws.neon.tech";
  process.env.AWS_ACCESS_KEY_ID = "test-access-key";
  process.env.AWS_SECRET_ACCESS_KEY = "test-secret-key";
  process.env.S3_BUCKET_NAME = "coding-club-resources";
  delete process.env.AWS_REGION;
}

describe("objectStorage & direct upload verification", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("infers Neon region from endpoint and falls back cleanly when unset", () => {
    delete process.env.AWS_ENDPOINT_URL_S3;
    delete process.env.AWS_ACCESS_KEY_ID;
    delete process.env.AWS_SECRET_ACCESS_KEY;
    delete process.env.S3_BUCKET_NAME;
    expect(objectStorage.isObjectStorageConfigured()).toBe(false);
    expect(objectStorage.getObjectStorageConfig()).toBeNull();

    setTestObjectStorageEnv();
    expect(objectStorage.isObjectStorageConfigured()).toBe(true);
    expect(objectStorage.getObjectStorageConfig()).toEqual({
      endpoint: "https://br-test.storage.us-east-2.aws.neon.tech",
      accessKeyId: "test-access-key",
      secretAccessKey: "test-secret-key",
      bucket: "coding-club-resources",
      region: "us-east-2",
    });
  });

  it("creates and verifies HMAC-signed upload tokens scoped to userId", () => {
    process.env.AUTH_SECRET = "unit-test-secret-for-upload-tokens";

    const token = objectStorage.createUploadToken({
      userId: "user-123",
      storageKey: "uuid-notes.pdf",
      fileName: "notes.pdf",
      contentType: "application/pdf",
      expectedSize: 1024,
    });

    const verified = objectStorage.verifyUploadToken(token, "user-123");
    expect(verified).toMatchObject({
      uid: "user-123",
      key: "uuid-notes.pdf",
      name: "notes.pdf",
      type: "application/pdf",
      size: 1024,
    });

    expect(objectStorage.verifyUploadToken(token, "other-user")).toBeNull();
    expect(
      objectStorage.verifyUploadToken(`${token}tampered`, "user-123"),
    ).toBeNull();
  });

  it("verifies uploaded S3 object size and magic bytes via HeadObject and Range probe", async () => {
    setTestObjectStorageEnv();
    process.env.AUTH_SECRET = "unit-test-secret-for-upload-tokens";

    const validPdfToken = objectStorage.createUploadToken({
      userId: "user-1",
      storageKey: "111-valid.pdf",
      fileName: "valid.pdf",
      contentType: "application/pdf",
      expectedSize: 512,
    });

    const headSpy = vi
      .spyOn(objectStorage, "headObjectMetadata")
      .mockResolvedValue({ size: 512, contentType: "application/pdf" });
    const rangeSpy = vi
      .spyOn(objectStorage, "getObjectRangeBytes")
      .mockResolvedValue(Buffer.from("%PDF-1.4\n%Valid\n"));

    const verified = await verifyDirectUploadedFiles([validPdfToken], "user-1");
    expect(verified).toEqual([
      {
        fileName: "valid.pdf",
        fileType: "application/pdf",
        fileSize: BigInt(512),
        storageKey: "111-valid.pdf",
      },
    ]);
    expect(headSpy).toHaveBeenCalledWith("111-valid.pdf");
    expect(rangeSpy).toHaveBeenCalledWith("111-valid.pdf", 0, 511);

    // Invalid magic bytes should reject.
    rangeSpy.mockResolvedValueOnce(Buffer.from("MZ-not-a-pdf"));
    await expect(
      verifyDirectUploadedFiles([validPdfToken], "user-1"),
    ).rejects.toThrow(FileValidationError);

    // Exceeding cumulative total size with kept existing bytes should reject.
    await expect(
      verifyDirectUploadedFiles(
        [validPdfToken],
        "user-1",
        1,
        MAX_TOTAL_UPLOAD_BYTES,
      ),
    ).rejects.toThrow(/Total upload size exceeds/);
  });
});
