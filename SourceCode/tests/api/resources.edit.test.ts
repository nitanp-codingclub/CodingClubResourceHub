import { describe, expect, it } from "vitest";
import {
  DELETE as deleteResource,
  PATCH as updateResource,
} from "@/app/api/resources/[id]/route";
import { db } from "@/lib/db";
import { MAX_TOTAL_UPLOAD_BYTES } from "@/lib/storage";
import { authenticateAsNewUser } from "../helpers/auth";
import { listTestCreatedUploads } from "../helpers/disk";
import { createResourceViaApi, makeTextFile } from "../helpers/resources";

describe("H-01: PATCH /api/resources/[id] cumulative resource size enforcement", () => {
  it("rejects adding new files when kept existing files plus new files exceed MAX_TOTAL_UPLOAD_BYTES", async () => {
    await authenticateAsNewUser({ name: "Resource Owner" });

    const resourceId = await createResourceViaApi({
      title: "Large Resource",
      files: [makeTextFile("initial.txt", "initial content\n")],
    });

    const existingFile = await db.resource_files.findFirstOrThrow({
      where: { resource_id: resourceId },
    });

    // Simulate a near-limit existing file without writing ~60 MB to disk.
    await db.resource_files.update({
      where: { file_id: existingFile.file_id },
      data: { file_size: BigInt(MAX_TOTAL_UPLOAD_BYTES - 1024) },
    });

    const uploadsBefore = await listTestCreatedUploads();

    const patchBody = new FormData();
    patchBody.append("title", "Large Resource Updated");
    patchBody.append("existingFileIds", existingFile.file_id);
    patchBody.append(
      "newFiles",
      new File([new Uint8Array(2048).fill(0x61)], "overflow.txt", {
        type: "text/plain",
      }),
    );

    const response = await updateResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}`, {
        method: "PATCH",
        body: patchBody,
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );

    expect(response.status).toBe(400);
    const body = (await response.json()) as { error?: string };
    expect(body.error).toContain("Total upload size exceeds");

    expect(await listTestCreatedUploads()).toEqual(uploadsBefore);
  });

  it("allows metadata-only PATCH edits on a resource with kept files", async () => {
    await authenticateAsNewUser({ name: "Resource Owner" });

    const resourceId = await createResourceViaApi({
      title: "Editable Resource",
      files: [makeTextFile("notes.txt", "keep me\n")],
    });

    const existingFile = await db.resource_files.findFirstOrThrow({
      where: { resource_id: resourceId },
    });

    const patchBody = new FormData();
    patchBody.append("title", "Renamed Resource");
    patchBody.append("existingFileIds", existingFile.file_id);
    patchBody.append("tags", "algorithms");

    const response = await updateResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}`, {
        method: "PATCH",
        body: patchBody,
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );

    expect(response.status).toBe(200);
    const updated = await db.resources.findUnique({
      where: { resource_id: resourceId },
    });
    expect(updated?.title).toBe("Renamed Resource");
  });
});

describe("H-02: PATCH and DELETE concurrency safety", () => {
  it("rejects a losing concurrent PATCH with 409 and cleans up its uploaded file without clobbering the winner", async () => {
    await authenticateAsNewUser({ name: "Concurrent Owner" });

    const resourceId = await createResourceViaApi({
      title: "Concurrent Edit Target",
      files: [makeTextFile("initial.txt", "base file\n")],
    });

    const initialFile = await db.resource_files.findFirstOrThrow({
      where: { resource_id: resourceId },
    });

    const makePatch = (newTitle: string, newFileName: string) => {
      const formData = new FormData();
      formData.append("title", newTitle);
      formData.append("existingFileIds", initialFile.file_id);
      formData.append(
        "newFiles",
        makeTextFile(newFileName, `contents for ${newFileName}\n`),
      );
      return updateResource(
        new Request(`http://localhost:3000/api/resources/${resourceId}`, {
          method: "PATCH",
          body: formData,
        }),
        { params: Promise.resolve({ id: resourceId }) },
      );
    };

    const [resA, resB] = await Promise.all([
      makePatch("Update A", "patch-a.txt"),
      makePatch("Update B", "patch-b.txt"),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const conflictResponse = resA.status === 409 ? resA : resB;
    expect(await conflictResponse.json()).toEqual({
      error:
        "This resource was modified concurrently. Please refresh and try again.",
    });

    const winnerFile = resA.status === 200 ? "patch-a.txt" : "patch-b.txt";
    const dbFiles = await db.resource_files.findMany({
      where: { resource_id: resourceId },
      orderBy: { file_name: "asc" },
    });
    expect(dbFiles.map((file) => file.file_name).sort()).toEqual([
      "initial.txt",
      winnerFile,
    ]);

    const diskFiles = await listTestCreatedUploads();
    expect(diskFiles.sort()).toEqual(
      dbFiles.map((file) => file.storage_key).sort(),
    );
  });

  it("handles concurrent PATCH and DELETE without returning 500 or leaving orphaned files on disk", async () => {
    await authenticateAsNewUser({ name: "Race Owner" });

    const resourceId = await createResourceViaApi({
      title: "Delete vs Patch Target",
      files: [makeTextFile("initial.txt", "base file\n")],
    });

    const initialFile = await db.resource_files.findFirstOrThrow({
      where: { resource_id: resourceId },
    });

    const patchBody = new FormData();
    patchBody.append("title", "Updated During Delete");
    patchBody.append("existingFileIds", initialFile.file_id);
    patchBody.append(
      "newFiles",
      makeTextFile("concurrent.txt", "should never leak on disk\n"),
    );

    const [patchResponse, deleteResponse] = await Promise.all([
      updateResource(
        new Request(`http://localhost:3000/api/resources/${resourceId}`, {
          method: "PATCH",
          body: patchBody,
        }),
        { params: Promise.resolve({ id: resourceId }) },
      ),
      deleteResource(
        new Request(`http://localhost:3000/api/resources/${resourceId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: resourceId }) },
      ),
    ]);

    expect([200, 404]).toContain(patchResponse.status);
    expect(deleteResponse.status).toBe(200);
    expect(
      await db.resources.findUnique({ where: { resource_id: resourceId } }),
    ).toBeNull();
    expect(
      await db.resource_files.count({ where: { resource_id: resourceId } }),
    ).toBe(0);
    expect(await listTestCreatedUploads()).toEqual([]);
  });
});
