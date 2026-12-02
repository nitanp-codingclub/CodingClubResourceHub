import { describe, expect, it } from "vitest";
import {
  DELETE as deleteResource,
  GET as getResourceById,
  PATCH as updateResource,
} from "@/app/api/resources/[id]/route";
import { db } from "@/lib/db";
import { MAX_TOTAL_UPLOAD_BYTES } from "@/lib/storage";
import {
  MAX_LINK_TITLE_LENGTH,
  MAX_LINKS_PER_RESOURCE,
  MAX_TAG_LENGTH,
  MAX_TAGS_COUNT,
  MAX_URL_LENGTH,
} from "@/lib/uploadRules";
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

    const initialResource = await db.resources.findUniqueOrThrow({
      where: { resource_id: resourceId },
      select: { updated_at: true },
    });
    const expectedUpdatedAt = initialResource.updated_at?.toISOString() ?? "";

    const initialFile = await db.resource_files.findFirstOrThrow({
      where: { resource_id: resourceId },
    });

    const makePatch = (newTitle: string, newFileName: string) => {
      const formData = new FormData();
      formData.append("title", newTitle);
      formData.append("expectedUpdatedAt", expectedUpdatedAt);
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

  it("enforces expectedUpdatedAt across metadata edits, stale edits, consecutive updates, and malformed versions", async () => {
    await authenticateAsNewUser({ name: "Optimistic Lock Owner" });

    const resourceId = await createResourceViaApi({
      title: "Original Title",
      links: ["https://example.com/resource"],
    });

    const detailRes = await getResourceById(
      new Request(`http://localhost:3000/api/resources/${resourceId}`),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(detailRes.status).toBe(200);
    const detailBody = (await detailRes.json()) as { updatedAt?: string };
    expect(detailBody.updatedAt).toBeTruthy();
    const version1 = detailBody.updatedAt ?? "";

    // Malformed version timestamp fails cleanly with 400.
    const invalidVersionForm = new FormData();
    invalidVersionForm.append("title", "Bad Version");
    invalidVersionForm.append("expectedUpdatedAt", "not-a-date");
    invalidVersionForm.append("links", "https://example.com/resource");
    const invalidRes = await updateResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}`, {
        method: "PATCH",
        body: invalidVersionForm,
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(invalidRes.status).toBe(400);

    // First valid edit advances updatedAt monotonically.
    const firstEditForm = new FormData();
    firstEditForm.append("title", "First Sequential Edit");
    firstEditForm.append("expectedUpdatedAt", version1);
    firstEditForm.append("links", "https://example.com/resource");
    const firstRes = await updateResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}`, {
        method: "PATCH",
        body: firstEditForm,
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(firstRes.status).toBe(200);
    const firstJson = (await firstRes.json()) as {
      data?: { updatedAt?: string };
    };
    const version2 = firstJson.data?.updatedAt ?? "";
    expect(version2).toBeTruthy();
    expect(version2).not.toBe(version1);

    // Delayed edit carrying version1 rejects with 409 even after version2 committed, leaving no orphan files.
    const staleEditForm = new FormData();
    staleEditForm.append("title", "Stale Overwrite Attempt");
    staleEditForm.append("expectedUpdatedAt", version1);
    staleEditForm.append("links", "https://example.com/resource");
    staleEditForm.append("newFiles", makeTextFile("stale.txt", "orphan\n"));
    const staleRes = await updateResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}`, {
        method: "PATCH",
        body: staleEditForm,
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(staleRes.status).toBe(409);
    expect(await listTestCreatedUploads()).toEqual([]);

    // Consecutive edit using returned version2 succeeds cleanly.
    const secondEditForm = new FormData();
    secondEditForm.append("title", "Second Sequential Edit");
    secondEditForm.append("expectedUpdatedAt", version2);
    secondEditForm.append("links", "https://example.com/resource");
    const secondRes = await updateResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}`, {
        method: "PATCH",
        body: secondEditForm,
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(secondRes.status).toBe(200);

    const finalResource = await db.resources.findUniqueOrThrow({
      where: { resource_id: resourceId },
    });
    expect(finalResource.title).toBe("Second Sequential Edit");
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

describe("M-02: PATCH /api/resources/[id] input validation and bounds", () => {
  it("returns 400 for non-multipart JSON payloads", async () => {
    await authenticateAsNewUser({ name: "Patch Owner" });
    const resourceId = await createResourceViaApi({
      title: "Patch Target",
      links: ["https://example.com/initial"],
    });

    const response = await updateResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Updated" }),
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );

    expect(response.status).toBe(400);
  });

  it("rejects oversized tags, tag counts, URLs, link counts, and custom link titles with 400", async () => {
    await authenticateAsNewUser({ name: "Patch Validator" });
    const resourceId = await createResourceViaApi({
      title: "Validated Resource",
      links: ["https://example.com/base"],
    });

    const sendPatch = async (patchBody: FormData) =>
      updateResource(
        new Request(`http://localhost:3000/api/resources/${resourceId}`, {
          method: "PATCH",
          body: patchBody,
        }),
        { params: Promise.resolve({ id: resourceId }) },
      );

    const longTagPatch = new FormData();
    longTagPatch.append("title", "Validated Resource");
    longTagPatch.append("tags", "t".repeat(MAX_TAG_LENGTH + 1));
    longTagPatch.append("links", "https://example.com/base");
    expect((await sendPatch(longTagPatch)).status).toBe(400);

    const tooManyTagsPatch = new FormData();
    tooManyTagsPatch.append("title", "Validated Resource");
    for (let i = 0; i <= MAX_TAGS_COUNT; i += 1) {
      tooManyTagsPatch.append("tags", `tag-${i}`);
    }
    tooManyTagsPatch.append("links", "https://example.com/base");
    expect((await sendPatch(tooManyTagsPatch)).status).toBe(400);

    const longUrlPatch = new FormData();
    longUrlPatch.append("title", "Validated Resource");
    longUrlPatch.append(
      "links",
      `https://example.com/${"x".repeat(MAX_URL_LENGTH)}`,
    );
    expect((await sendPatch(longUrlPatch)).status).toBe(400);

    const tooManyLinksPatch = new FormData();
    tooManyLinksPatch.append("title", "Validated Resource");
    for (let i = 0; i <= MAX_LINKS_PER_RESOURCE; i += 1) {
      tooManyLinksPatch.append("links", `https://example.com/item-${i}`);
    }
    expect((await sendPatch(tooManyLinksPatch)).status).toBe(400);

    const longTitlePatch = new FormData();
    longTitlePatch.append("title", "Validated Resource");
    longTitlePatch.append(
      "links",
      JSON.stringify({
        url: "https://example.com/custom",
        title: "C".repeat(MAX_LINK_TITLE_LENGTH + 1),
      }),
    );
    expect((await sendPatch(longTitlePatch)).status).toBe(400);
  });

  it("allows valid URLs longer than 200 chars when title matches the URL and deduplicates links", async () => {
    await authenticateAsNewUser({ name: "Long URL Owner" });
    const resourceId = await createResourceViaApi({
      title: "Long Link Target",
      links: ["https://example.com/initial"],
    });

    const longValidUrl = `https://example.com/docs/${"a".repeat(240)}`;
    const patchBody = new FormData();
    patchBody.append("title", "Long Link Target");
    patchBody.append(
      "links",
      JSON.stringify({ url: longValidUrl, title: longValidUrl }),
    );
    patchBody.append("links", "https://example.com");
    patchBody.append(
      "links",
      JSON.stringify({
        url: "https://example.com/",
        title: "https://example.com/",
      }),
    );

    const response = await updateResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}`, {
        method: "PATCH",
        body: patchBody,
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );

    expect(response.status).toBe(200);
    const savedLinks = await db.external_links.findMany({
      where: { resource_id: resourceId },
      orderBy: { url: "asc" },
    });
    expect(savedLinks).toHaveLength(2);
    expect(savedLinks.map((link) => link.url)).toEqual([
      "https://example.com/",
      longValidUrl,
    ]);
    expect(savedLinks[1]?.title).toBe(longValidUrl);
  });
});
