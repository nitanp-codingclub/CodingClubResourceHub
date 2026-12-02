import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { POST as createResource } from "@/app/api/resources/route";
import { db } from "@/lib/db";
import { resolveStoredFilePath } from "@/lib/storage";
import { MAX_FILENAME_LENGTH } from "@/lib/uploadRules";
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
