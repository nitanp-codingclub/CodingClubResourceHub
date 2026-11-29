import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DELETE as deleteResource,
  GET as getResourceById,
} from "@/app/api/resources/[id]/route";
import { POST as toggleSaveResource } from "@/app/api/resources/[id]/save/route";
import { db } from "@/lib/db";
import { resolveStoredFilePath } from "@/lib/storage";
import { authenticateAsNewUser } from "../helpers/auth";
import { listTestCreatedUploads } from "../helpers/disk";
import {
  createResourceViaApi,
  makePdfFile,
  makeTextFile,
} from "../helpers/resources";

describe("Step 8: owner DELETE /api/resources/[id]", () => {
  it("deletes DB records, orphaned folder, dependent rows, and disk files for the owner", async () => {
    const owner = await authenticateAsNewUser({ name: "Resource Owner" });

    const resourceId = await createResourceViaApi({
      title: "Database Internals Pack",
      tags: ["databases", "postgres"],
      links: ["https://example.com/postgres-internals"],
      files: [
        makePdfFile("slides.pdf", "%PDF-1.4\n% B-Tree slides\n"),
        makeTextFile("queries.txt", "SELECT 1;\n"),
      ],
    });

    // Populate recently_viewed and saved_resources dependent rows before deleting.
    const viewResponse = await getResourceById(
      new Request(`http://localhost:3000/api/resources/${resourceId}`),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(viewResponse.status).toBe(200);

    const saveResponse = await toggleSaveResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saved: true }),
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(saveResponse.status).toBe(200);

    const beforeDelete = await db.resources.findUnique({
      where: { resource_id: resourceId },
      include: { resource_files: true },
    });
    expect(beforeDelete).not.toBeNull();
    expect(beforeDelete?.uploaded_by).toBe(owner.user_id);
    expect(beforeDelete?.resource_files).toHaveLength(2);

    const folderId = beforeDelete?.folder_id ?? "";
    const diskPaths = (beforeDelete?.resource_files ?? []).map((file) =>
      resolveStoredFilePath(file.storage_key),
    );
    for (const diskPath of diskPaths) {
      expect(existsSync(diskPath)).toBe(true);
    }

    const deleteResponse = await deleteResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );

    expect(deleteResponse.status).toBe(200);
    expect(await deleteResponse.json()).toEqual({ success: true });

    // Verify all DB records were removed immediately by the DELETE handler.
    expect(
      await db.resources.findUnique({ where: { resource_id: resourceId } }),
    ).toBeNull();
    if (folderId) {
      expect(
        await db.folders.findUnique({ where: { folder_id: folderId } }),
      ).toBeNull();
    }
    expect(
      await db.resource_files.count({ where: { resource_id: resourceId } }),
    ).toBe(0);
    expect(
      await db.external_links.count({ where: { resource_id: resourceId } }),
    ).toBe(0);
    expect(
      await db.resource_tags.count({ where: { resource_id: resourceId } }),
    ).toBe(0);
    expect(
      await db.saved_resources.count({ where: { resource_id: resourceId } }),
    ).toBe(0);
    expect(
      await db.recently_viewed.count({ where: { resource_id: resourceId } }),
    ).toBe(0);

    // Verify both uploaded files were unlinked from disk.
    for (const diskPath of diskPaths) {
      expect(existsSync(diskPath)).toBe(false);
    }
    expect(await listTestCreatedUploads()).toEqual([]);

    const afterDeleteGet = await getResourceById(
      new Request(`http://localhost:3000/api/resources/${resourceId}`),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(afterDeleteGet.status).toBe(404);
  });

  it("returns 400 for malformed UUID and 404 when deleting a non-existent resource", async () => {
    await authenticateAsNewUser();

    const badIdResponse = await deleteResource(
      new Request("http://localhost:3000/api/resources/invalid-uuid", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "invalid-uuid" }) },
    );
    expect(badIdResponse.status).toBe(400);

    const missingId = "00000000-0000-4000-8000-000000000099";
    const missingResponse = await deleteResource(
      new Request(`http://localhost:3000/api/resources/${missingId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: missingId }) },
    );
    expect(missingResponse.status).toBe(404);
  });
});

