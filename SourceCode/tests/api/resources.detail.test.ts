import { describe, expect, it } from "vitest";
import {
  DELETE as deleteResource,
  GET as getResourceById,
} from "@/app/api/resources/[id]/route";
import { db } from "@/lib/db";
import { authenticateAsNewUser } from "../helpers/auth";
import {
  createResourceViaApi,
  makePdfFile,
  makeTextFile,
} from "../helpers/resources";

type ResourceDetailResponse = {
  id: string;
  title: string;
  uploader: {
    id?: string;
    name: string;
    avatarUrl: string | null;
  };
  uploaderId?: string;
  author: string;
  authorAvatar: string | null;
  tags: string[];
  files: Array<{
    id: string;
    name: string;
    size: number;
    type: string;
    storageKey: string;
    url: string;
  }>;
  links: Array<{
    id: string;
    url: string;
    title: string;
    verificationStatus?: string | null;
  }>;
  savedByCurrentUser: boolean;
  createdAt?: string;
  updatedAt?: string;
};

describe("Step 5: GET /api/resources/[id]", () => {
  it("returns full resource contents with 200 and records recently_viewed", async () => {
    const author = await authenticateAsNewUser({
      name: "OS Maintainer",
      avatarUrl: "https://example.com/os-avatar.png",
    });

    const pdfContent = "%PDF-1.4\n% Process scheduling\n";
    const txtContent = "Deadlock avoidance notes\n";

    const resourceId = await createResourceViaApi({
      title: "Operating Systems Lecture Pack",
      tags: ["os", "kernel"],
      links: ["https://example.com/os-book"],
      files: [
        makePdfFile("slides.pdf", pdfContent),
        makeTextFile("summary.txt", txtContent),
      ],
    });

    const viewer = await authenticateAsNewUser({ name: "Resource Viewer" });
    await db.saved_resources.create({
      data: {
        user_id: viewer.user_id,
        resource_id: resourceId,
      },
    });

    const response = await getResourceById(
      new Request(`http://localhost:3000/api/resources/${resourceId}`),
      { params: Promise.resolve({ id: resourceId }) },
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as ResourceDetailResponse;

    expect(body.id).toBe(resourceId);
    expect(body.title).toBe("Operating Systems Lecture Pack");
    expect(body.uploader).toEqual({
      id: author.user_id,
      name: author.name,
      avatarUrl: "https://example.com/os-avatar.png",
    });
    expect(body.uploaderId).toBe(author.user_id);
    expect(body.author).toBe(author.name);
    expect(body.authorAvatar).toBe("https://example.com/os-avatar.png");
    expect(body.tags.slice().sort()).toEqual(["kernel", "os"]);
    expect(body.savedByCurrentUser).toBe(true);
    expect(body.createdAt).toBeTruthy();
    expect(Number.isNaN(Date.parse(body.createdAt ?? ""))).toBe(false);
    expect(body.updatedAt).toBeTruthy();
    expect(Number.isNaN(Date.parse(body.updatedAt ?? ""))).toBe(false);

    expect(body.files).toHaveLength(2);
    const pdfFile = body.files.find((f) => f.name === "slides.pdf");
    const txtFile = body.files.find((f) => f.name === "summary.txt");

    expect(pdfFile).toMatchObject({
      name: "slides.pdf",
      size: Buffer.byteLength(pdfContent),
      type: "pdf",
    });
    expect(pdfFile?.url).toBe(`/api/files/${pdfFile?.id}`);
    expect(pdfFile?.storageKey).toContain("slides.pdf");

    expect(txtFile).toMatchObject({
      name: "summary.txt",
      size: Buffer.byteLength(txtContent),
      type: "txt",
    });
    expect(txtFile?.url).toBe(`/api/files/${txtFile?.id}`);
    expect(txtFile?.storageKey).toContain("summary.txt");

    expect(body.links).toHaveLength(1);
    expect(body.links[0]?.url).toBe("https://example.com/os-book");
    expect(body.links[0]?.title).toBe("https://example.com/os-book");
    expect(body.links[0]?.verificationStatus).toBe("safe");

    const recentRecord = await db.recently_viewed.findUnique({
      where: {
        user_id_resource_id: {
          user_id: viewer.user_id,
          resource_id: resourceId,
        },
      },
    });
    expect(recentRecord).not.toBeNull();
  });

  it.each([
    "not-a-uuid",
    "12345",
    "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6",
  ])("rejects malformed UUID %s with 400", async (invalidId) => {
    await authenticateAsNewUser();

    const response = await getResourceById(
      new Request(`http://localhost:3000/api/resources/${invalidId}`),
      { params: Promise.resolve({ id: invalidId }) },
    );

    expect(response.status).toBe(400);
    const body = (await response.json()) as { error?: string };
    expect(body.error).toBe("Invalid resource ID.");
  });

  it("returns 404 when a well-formed UUID does not exist", async () => {
    await authenticateAsNewUser();
    const missingId = "00000000-0000-4000-8000-000000000099";

    const response = await getResourceById(
      new Request(`http://localhost:3000/api/resources/${missingId}`),
      { params: Promise.resolve({ id: missingId }) },
    );

    expect(response.status).toBe(404);
  });

  it("handles concurrent GET requests and concurrent DELETE without returning 500", async () => {
    await authenticateAsNewUser({ name: "Author" });
    const resourceId = await createResourceViaApi({
      title: "Concurrent View Target",
      files: [makeTextFile("view.txt", "concurrent views\n")],
    });

    const viewer = await authenticateAsNewUser({ name: "Viewer" });
    const concurrentViews = await Promise.all(
      Array.from({ length: 5 }, () =>
        getResourceById(
          new Request(`http://localhost:3000/api/resources/${resourceId}`),
          { params: Promise.resolve({ id: resourceId }) },
        ),
      ),
    );
    for (const res of concurrentViews) {
      expect(res.status).toBe(200);
    }

    expect(
      await db.recently_viewed.count({
        where: { user_id: viewer.user_id, resource_id: resourceId },
      }),
    ).toBe(1);

    await authenticateAsNewUser({ name: "Owner For Delete Race" });
    const raceResourceId = await createResourceViaApi({
      title: "View vs Delete Target",
      files: [makeTextFile("race.txt", "race\n")],
    });

    const [getRes, deleteRes] = await Promise.all([
      getResourceById(
        new Request(`http://localhost:3000/api/resources/${raceResourceId}`),
        { params: Promise.resolve({ id: raceResourceId }) },
      ),
      deleteResource(
        new Request(`http://localhost:3000/api/resources/${raceResourceId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: raceResourceId }) },
      ),
    ]);

    expect([200, 404]).toContain(getRes.status);
    expect(deleteRes.status).toBe(200);
  });
});
