import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as abortUploads } from "@/app/api/uploads/abort/route";
import { POST as presignUploads } from "@/app/api/uploads/presign/route";
import { db } from "@/lib/db";
import * as objectStorage from "@/lib/objectStorage";
import { authenticateAsNewUser, clearAuthenticatedUser } from "../helpers/auth";
import { createResourceViaApi, makeTextFile } from "../helpers/resources";

const ORIGINAL_ENV = { ...process.env };

function enableFakeObjectStorageEnv() {
  process.env.AWS_ENDPOINT_URL_S3 =
    "https://br-test.storage.us-east-2.aws.neon.tech";
  process.env.AWS_ACCESS_KEY_ID = "test-access-key";
  process.env.AWS_SECRET_ACCESS_KEY = "test-secret-key";
  process.env.S3_BUCKET_NAME = "coding-club-resources";
  process.env.AWS_REGION = "us-east-2";
}

describe("POST /api/uploads/presign and /api/uploads/abort", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...ORIGINAL_ENV };
  });

  it("rejects unauthenticated requests with 401", async () => {
    clearAuthenticatedUser();

    const presignRes = await presignUploads(
      new Request("http://localhost:3000/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: [{ name: "notes.pdf", type: "application/pdf", size: 128 }],
        }),
      }),
    );
    expect(presignRes.status).toBe(401);

    const abortRes = await abortUploads(
      new Request("http://localhost:3000/api/uploads/abort", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uploadTokens: ["token"] }),
      }),
    );
    expect(abortRes.status).toBe(401);
  });

  it("returns directUpload: false when Neon Object Storage is not configured", async () => {
    delete process.env.AWS_ENDPOINT_URL_S3;
    delete process.env.AWS_ACCESS_KEY_ID;
    delete process.env.AWS_SECRET_ACCESS_KEY;
    delete process.env.S3_BUCKET_NAME;
    await authenticateAsNewUser({ name: "Local Dev User" });

    const response = await presignUploads(
      new Request("http://localhost:3000/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: [{ name: "notes.pdf", type: "application/pdf", size: 1024 }],
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ directUpload: false, uploads: [] });
  });

  it("issues presigned PUT URLs, enforces edit ownership, and safely aborts unreferenced tokens", async () => {
    enableFakeObjectStorageEnv();
    const owner = await authenticateAsNewUser({ name: "S3 Owner" });
    const presignSpy = vi
      .spyOn(objectStorage, "createPresignedPutUrl")
      .mockImplementation(
        async (key) =>
          `https://br-test.storage.us-east-2.aws.neon.tech/coding-club-resources/${key}?X-Amz-Signature=fake`,
      );
    const deleteSpy = vi
      .spyOn(objectStorage, "deleteObjectsByKey")
      .mockResolvedValue();

    const presignRes = await presignUploads(
      new Request("http://localhost:3000/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "create",
          files: [{ name: "notes.pdf", type: "application/pdf", size: 2048 }],
        }),
      }),
    );

    expect(presignRes.status).toBe(200);
    const body = (await presignRes.json()) as {
      directUpload: boolean;
      uploads: Array<{
        storageKey: string;
        fileName: string;
        contentType: string;
        uploadUrl: string;
        uploadToken: string;
      }>;
    };
    expect(body.directUpload).toBe(true);
    expect(body.uploads).toHaveLength(1);
    expect(body.uploads[0].fileName).toBe("notes.pdf");
    expect(body.uploads[0].uploadUrl).toContain(body.uploads[0].storageKey);
    expect(presignSpy).toHaveBeenCalledTimes(1);

    // Abort deletes the owned unreferenced key.
    const abortRes = await abortUploads(
      new Request("http://localhost:3000/api/uploads/abort", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uploadTokens: [body.uploads[0].uploadToken] }),
      }),
    );
    expect(abortRes.status).toBe(200);
    expect(await abortRes.json()).toEqual({ deletedCount: 1 });
    expect(deleteSpy).toHaveBeenCalledWith([body.uploads[0].storageKey]);

    // Check edit ownership enforcement on presign.
    delete process.env.AWS_ENDPOINT_URL_S3;
    const resourceId = await createResourceViaApi({
      title: "Owner Protected Resource",
      files: [makeTextFile("base.txt", "hello\n")],
    });
    const baseFile = await db.resource_files.findFirstOrThrow({
      where: { resource_id: resourceId },
    });

    enableFakeObjectStorageEnv();
    await authenticateAsNewUser({ name: "Other Student" });
    const forbiddenPresign = await presignUploads(
      new Request("http://localhost:3000/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "edit",
          resourceId,
          existingFileIds: [baseFile.file_id],
          files: [{ name: "extra.txt", type: "text/plain", size: 128 }],
        }),
      }),
    );
    expect(forbiddenPresign.status).toBe(403);
    expect(owner.user_id).toBeTruthy();
  });
});
