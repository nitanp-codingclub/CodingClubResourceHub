import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DELETE as deleteResource,
  PATCH as updateResource,
} from "@/app/api/resources/[id]/route";
import { db } from "@/lib/db";
import { resolveStoredFilePath } from "@/lib/storage";
import { authenticateAsNewUser } from "../helpers/auth";
import { listTestCreatedUploads } from "../helpers/disk";
import { createResourceViaApi, makeTextFile } from "../helpers/resources";

describe("Step 9: non-owner authorization (403 on PATCH and DELETE)", () => {
  it("returns 403 when a different authenticated user tries to PATCH a resource they do not own", async () => {
    const owner = await authenticateAsNewUser({ name: "Original Owner" });
    const resourceId = await createResourceViaApi({
      title: "Protected Resource",
      tags: ["original"],
      links: ["https://example.com/original"],
      files: [makeTextFile("original.txt", "original contents\n")],
    });

    const beforeRecord = await db.resources.findUnique({
      where: { resource_id: resourceId },
      include: {
        resource_files: true,
        external_links: true,
        resource_tags: { include: { tags: true } },
      },
    });
    expect(beforeRecord).not.toBeNull();
    const originalStorageKey =
      beforeRecord?.resource_files[0]?.storage_key ?? "";

    // Authenticate as a different club member.
    await authenticateAsNewUser({ name: "Different User" });

    const patchBody = new FormData();
    patchBody.append("title", "Unauthorized Edit");
    patchBody.append("tags", "tampered");
    patchBody.append("links", "https://example.com/tampered");
    patchBody.append(
      "newFiles",
      makeTextFile("tampered.txt", "should never be written\n"),
    );

    const response = await updateResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}`, {
        method: "PATCH",
        body: patchBody,
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Forbidden. You are not authorised to edit this resource.",
    });

    // Verify DB records and disk files were not modified.
    const afterRecord = await db.resources.findUnique({
      where: { resource_id: resourceId },
      include: {
        resource_files: true,
        external_links: true,
        resource_tags: { include: { tags: true } },
      },
    });
    expect(afterRecord?.title).toBe("Protected Resource");
    expect(afterRecord?.uploaded_by).toBe(owner.user_id);
    expect(afterRecord?.resource_files.map((f) => f.file_name)).toEqual([
      "original.txt",
    ]);
    expect(afterRecord?.external_links.map((l) => l.url)).toEqual([
      "https://example.com/original",
    ]);
    expect(afterRecord?.resource_tags.map((rt) => rt.tags.name)).toEqual([
      "original",
    ]);

    expect(existsSync(resolveStoredFilePath(originalStorageKey))).toBe(true);
    expect(await listTestCreatedUploads()).toEqual([originalStorageKey]);
  });

  it("returns 403 when a different authenticated user tries to DELETE a resource they do not own", async () => {
    await authenticateAsNewUser({ name: "Original Owner" });
    const resourceId = await createResourceViaApi({
      title: "Protected Delete Target",
      files: [makeTextFile("keep-me.txt", "protected file\n")],
    });

    const beforeRecord = await db.resources.findUnique({
      where: { resource_id: resourceId },
      include: { resource_files: true },
    });
    const storageKey = beforeRecord?.resource_files[0]?.storage_key ?? "";

    // Authenticate as a different club member.
    await authenticateAsNewUser({ name: "Different User" });

    const response = await deleteResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Forbidden. You are not authorised to delete this resource.",
    });

    const stillExists = await db.resources.findUnique({
      where: { resource_id: resourceId },
      include: { resource_files: true },
    });
    expect(stillExists).not.toBeNull();
    expect(stillExists?.resource_files).toHaveLength(1);
    expect(existsSync(resolveStoredFilePath(storageKey))).toBe(true);
  });
});

