import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { POST as createResource } from "@/app/api/resources/route";
import { db } from "@/lib/db";
import { resolveStoredFilePath } from "@/lib/storage";
import {
  MAX_FILENAME_LENGTH,
  MAX_LINKS_PER_RESOURCE,
  MAX_TAG_LENGTH,
  MAX_TAGS_COUNT,
  MAX_URL_LENGTH,
} from "@/lib/uploadRules";
import { authenticateAsNewUser } from "../helpers/auth";
import { listTestCreatedUploads } from "../helpers/disk";
import { setSafeBrowsingStub } from "../helpers/safeBrowsing";

describe("Step 3: POST /api/resources", () => {
  it("creates a resource with an uploaded file, tags, and external link in DB and on disk", async () => {
    const user = await authenticateAsNewUser({ name: "Resource Author" });
    const fileContent = "%PDF-1.4\n% Coding Club Test PDF\n";
    const file = new File([fileContent], "dsa-handbook.pdf", {
      type: "application/pdf",
    });

    const formData = new FormData();
    formData.append("title", "  DSA Interview Prep  ");
    formData.append("tags", "DSA");
    formData.append("tags", " Algorithms ");
    formData.append("links", "https://example.com/dsa-guide");
    formData.append("files", file);

    const response = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: formData,
      }),
    );

    expect(response.status).toBe(201);
    const body = (await response.json()) as {
      success: boolean;
      data: { resource_id: string };
    };
    expect(body.success).toBe(true);
    expect(body.data.resource_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );

    const created = await db.resources.findUnique({
      where: { resource_id: body.data.resource_id },
      include: {
        folders: true,
        resource_files: true,
        external_links: true,
        resource_tags: {
          include: { tags: true },
        },
      },
    });

    expect(created).not.toBeNull();
    expect(created?.title).toBe("DSA Interview Prep");
    expect(created?.uploaded_by).toBe(user.user_id);
    expect(created?.folders?.name).toBe("DSA Interview Prep");

    expect(created?.resource_tags.map((rt) => rt.tags.name).sort()).toEqual([
      "algorithms",
      "dsa",
    ]);

    expect(created?.external_links).toHaveLength(1);
    expect(created?.external_links[0]?.url).toBe(
      "https://example.com/dsa-guide",
    );
    expect(created?.external_links[0]?.verification_status).toBe("safe");
    expect(created?.external_links[0]?.verified_at).toBeInstanceOf(Date);

    expect(created?.resource_files).toHaveLength(1);
    const storedRecord = created?.resource_files[0];
    expect(storedRecord?.file_name).toBe("dsa-handbook.pdf");
    expect(storedRecord?.file_type).toBe("pdf");
    expect(storedRecord?.file_size).toBe(
      BigInt(Buffer.byteLength(fileContent)),
    );
    expect(storedRecord?.storage_key).toContain("dsa-handbook.pdf");

    const diskPath = resolveStoredFilePath(storedRecord?.storage_key ?? "");
    const diskContents = await readFile(diskPath, "utf8");
    expect(diskContents).toBe(fileContent);
  });

  it("rejects creation when neither files nor links are provided", async () => {
    await authenticateAsNewUser();

    const formData = new FormData();
    formData.append("title", "Empty Resource");

    const response = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: formData,
      }),
    );

    expect(response.status).toBe(400);
    expect(await db.resources.count()).toBe(0);
    expect(await listTestCreatedUploads()).toEqual([]);
  });

  it("rejects creation when Safe Browsing flags an external link", async () => {
    await authenticateAsNewUser();
    setSafeBrowsingStub({
      matches: [
        {
          threatType: "SOCIAL_ENGINEERING",
          threat: { url: "https://phishing.example.test/login" },
        },
      ],
    });

    const formData = new FormData();
    formData.append("title", "Flagged Link Resource");
    formData.append("links", "https://phishing.example.test/login");
    formData.append(
      "files",
      new File(["notes"], "notes.txt", { type: "text/plain" }),
    );

    const response = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: formData,
      }),
    );

    expect(response.status).toBe(400);
    expect(await db.resources.count()).toBe(0);
    expect(await listTestCreatedUploads()).toEqual([]);
  });

  it("rejects files with invalid magic-byte signatures without leaving disk artifacts", async () => {
    await authenticateAsNewUser();

    const formData = new FormData();
    formData.append("title", "Bad PDF Resource");
    formData.append(
      "files",
      new File(["not actually a pdf"], "fake.pdf", {
        type: "application/pdf",
      }),
    );

    const response = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: formData,
      }),
    );

    expect(response.status).toBe(400);
    expect(await db.resources.count()).toBe(0);
    expect(await listTestCreatedUploads()).toEqual([]);
  });

  it("rejects dotfiles and overlong filenames with 400 and strips path prefixes before saving to DB", async () => {
    await authenticateAsNewUser();

    // 1. Dotfile without stem
    const dotForm = new FormData();
    dotForm.append("title", "Dotfile Resource");
    dotForm.append(
      "files",
      new File(["%PDF-1.4\n"], ".pdf", { type: "application/pdf" }),
    );
    const dotRes = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: dotForm,
      }),
    );
    expect(dotRes.status).toBe(400);

    // 2. Filename exceeding MAX_FILENAME_LENGTH returns 400 (not ENAMETOOLONG 500)
    const longName = `${"a".repeat(MAX_FILENAME_LENGTH + 40)}.txt`;
    const longForm = new FormData();
    longForm.append("title", "Long Name Resource");
    longForm.append(
      "files",
      new File(["hello"], longName, { type: "text/plain" }),
    );
    const longRes = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: longForm,
      }),
    );
    expect(longRes.status).toBe(400);
    expect(await db.resources.count()).toBe(0);
    expect(await listTestCreatedUploads()).toEqual([]);

    // 3. Windows/POSIX directory prefixes are stripped before persisting file_name
    const pathForm = new FormData();
    pathForm.append("title", "Sanitized Path Resource");
    pathForm.append(
      "files",
      new File(["safe text"], "C:\\Users\\evil\\..\\guide.txt", {
        type: "text/plain",
      }),
    );
    const pathRes = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: pathForm,
      }),
    );
    expect(pathRes.status).toBe(201);
    const createdBody = (await pathRes.json()) as {
      data: { resource_id: string };
    };
    const storedFile = await db.resource_files.findFirstOrThrow({
      where: { resource_id: createdBody.data.resource_id },
    });
    expect(storedFile.file_name).toBe("guide.txt");
  });
});

describe("M-02: POST /api/resources input validation and bounds", () => {
  it("returns 400 for non-multipart JSON payloads", async () => {
    await authenticateAsNewUser();

    const response = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "JSON Resource" }),
      }),
    );

    expect(response.status).toBe(400);
    expect(await db.resources.count()).toBe(0);
  });

  it("rejects oversized tags and excessive unique tag counts with 400", async () => {
    await authenticateAsNewUser();

    const longTagForm = new FormData();
    longTagForm.append("title", "Long Tag Resource");
    longTagForm.append("tags", "t".repeat(MAX_TAG_LENGTH + 1));
    longTagForm.append("links", "https://example.com/tag-check");

    const longTagRes = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: longTagForm,
      }),
    );
    expect(longTagRes.status).toBe(400);

    const tooManyTagsForm = new FormData();
    tooManyTagsForm.append("title", "Too Many Tags Resource");
    tooManyTagsForm.append("links", "https://example.com/tags-limit");
    for (let i = 0; i <= MAX_TAGS_COUNT; i += 1) {
      tooManyTagsForm.append("tags", `tag-${i}`);
    }

    const tooManyTagsRes = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: tooManyTagsForm,
      }),
    );
    expect(tooManyTagsRes.status).toBe(400);
    expect(await db.resources.count()).toBe(0);
  });

  it("rejects oversized URLs and excessive links with 400, and deduplicates equivalent links", async () => {
    await authenticateAsNewUser();

    const longUrl = `https://example.com/${"a".repeat(MAX_URL_LENGTH)}`;
    const longUrlForm = new FormData();
    longUrlForm.append("title", "Long URL Resource");
    longUrlForm.append("links", longUrl);

    const longUrlRes = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: longUrlForm,
      }),
    );
    expect(longUrlRes.status).toBe(400);

    const tooManyLinksForm = new FormData();
    tooManyLinksForm.append("title", "Too Many Links Resource");
    for (let i = 0; i <= MAX_LINKS_PER_RESOURCE; i += 1) {
      tooManyLinksForm.append("links", `https://example.com/resource-${i}`);
    }

    const tooManyLinksRes = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: tooManyLinksForm,
      }),
    );
    expect(tooManyLinksRes.status).toBe(400);

    const dedupForm = new FormData();
    dedupForm.append("title", "Deduplicated Links Resource");
    dedupForm.append("links", "https://example.com");
    dedupForm.append("links", "https://example.com/");

    const dedupRes = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: dedupForm,
      }),
    );
    expect(dedupRes.status).toBe(201);
    const created = (await dedupRes.json()) as {
      data: { resource_id: string };
    };
    const savedLinks = await db.external_links.findMany({
      where: { resource_id: created.data.resource_id },
    });
    expect(savedLinks).toHaveLength(1);
    expect(savedLinks[0]?.url).toBe("https://example.com/");
  });
});

describe("M-03: concurrent tag creation and deleted uploader P2003 handling", () => {
  it("handles concurrent POST requests with overlapping reverse-ordered tags without deadlocking", async () => {
    await authenticateAsNewUser();

    const batches = [
      ["omega", "delta", "alpha", "gamma"],
      ["gamma", "alpha", "delta", "omega"],
      ["theta", "omega", "alpha"],
      ["alpha", "omega", "theta"],
    ];

    const responses = await Promise.all(
      batches.map((tagList, index) => {
        const formData = new FormData();
        formData.append("title", `Concurrent Tags ${index}`);
        formData.append("links", `https://example.com/concurrent-${index}`);
        for (const tag of tagList) {
          formData.append("tags", tag);
        }
        return createResource(
          new Request("http://localhost:3000/api/resources", {
            method: "POST",
            body: formData,
          }),
        );
      }),
    );

    for (const response of responses) {
      expect(response.status).toBe(201);
    }

    const tags = await db.tags.findMany({ orderBy: { name: "asc" } });
    expect(tags.map((tag) => tag.name)).toEqual([
      "alpha",
      "delta",
      "gamma",
      "omega",
      "theta",
    ]);
  });

  it("returns 401 without 500 or orphaned files when uploader is deleted before or mid-POST", async () => {
    const userBefore = await authenticateAsNewUser();
    await db.users.delete({ where: { user_id: userBefore.user_id } });

    const preDeleteForm = new FormData();
    preDeleteForm.append("title", "Deleted Uploader Precheck");
    preDeleteForm.append(
      "files",
      new File(["content"], "precheck.txt", { type: "text/plain" }),
    );
    const preDeleteRes = await createResource(
      new Request("http://localhost:3000/api/resources", {
        method: "POST",
        body: preDeleteForm,
      }),
    );
    expect(preDeleteRes.status).toBe(401);
    expect(await db.resources.count()).toBe(0);
    expect(await listTestCreatedUploads()).toEqual([]);

    // Simulate TOCTOU: uploader is deleted after passing the initial check,
    // triggering a real PostgreSQL P2003 foreign-key violation mid-POST.
    const userMid = await authenticateAsNewUser();
    await db.users.delete({ where: { user_id: userMid.user_id } });
    const findUserSpy = vi
      .spyOn(db.users, "findUnique")
      .mockResolvedValueOnce({ user_id: userMid.user_id } as never);

    try {
      const midDeleteForm = new FormData();
      midDeleteForm.append("title", "Deleted Uploader Mid-POST");
      midDeleteForm.append("tags", "midpost");
      midDeleteForm.append(
        "files",
        new File(["orphan check"], "midpost.txt", { type: "text/plain" }),
      );

      const midDeleteRes = await createResource(
        new Request("http://localhost:3000/api/resources", {
          method: "POST",
          body: midDeleteForm,
        }),
      );

      expect(midDeleteRes.status).toBe(401);
      expect(await db.resources.count()).toBe(0);
      expect(await db.folders.count()).toBe(0);
      expect(await db.tags.count()).toBe(0);
      expect(await listTestCreatedUploads()).toEqual([]);
    } finally {
      findUserSpy.mockRestore();
    }
  });
});
