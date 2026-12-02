import { describe, expect, it } from "vitest";
import { PATCH as updateResource } from "@/app/api/resources/[id]/route";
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
