import { describe, expect, it } from "vitest";
import { POST as toggleSaveResource } from "@/app/api/resources/[id]/save/route";
import { GET as getSavedResources } from "@/app/api/resources/saved/route";
import { db } from "@/lib/db";
import { authenticateAsNewUser, authenticateAsUser } from "../helpers/auth";
import {
  type ApiResourceSummary,
  createResourceViaApi,
  makePdfFile,
  makeTextFile,
} from "../helpers/resources";

describe("GET /api/resources/saved", () => {
  it("returns an empty array when the current user has no saved resources", async () => {
    const otherUser = await authenticateAsNewUser({ name: "Other Saver" });
    const resourceId = await createResourceViaApi({
      title: "Other User's Saved Item",
      files: [makeTextFile("other.txt")],
    });
    await db.saved_resources.create({
      data: { user_id: otherUser.user_id, resource_id: resourceId },
    });

    await authenticateAsNewUser({ name: "Empty Viewer" });
    const response = await getSavedResources(
      new Request("http://localhost:3000/api/resources/saved"),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it("returns only the current user's saved resources with metadata and updates after unsaving", async () => {
    const author = await authenticateAsNewUser({
      name: "Resource Creator",
      avatarUrl: "https://example.com/creator.png",
    });
    const savedByViewerId = await createResourceViaApi({
      title: "Linear Algebra Cheatsheet",
      tags: ["math", "ml"],
      links: ["https://example.com/linalg"],
      files: [makePdfFile("linalg.pdf")],
    });
    const unsavedByViewerId = await createResourceViaApi({
      title: "Not Bookmarked Resource",
      files: [makeTextFile("ignore.txt")],
    });

    const viewer = await authenticateAsNewUser({ name: "Student Viewer" });
    const viewerOwnSavedId = await createResourceViaApi({
      title: "My Own Saved Notes",
      tags: ["notes"],
      files: [makeTextFile("mine.txt"), makePdfFile("deck.pdf")],
    });

    // Save two resources for viewer and one unrelated resource for author.
    await toggleSaveResource(
      new Request(
        `http://localhost:3000/api/resources/${savedByViewerId}/save`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ saved: true }),
        },
      ),
      { params: Promise.resolve({ id: savedByViewerId }) },
    );
    await toggleSaveResource(
      new Request(
        `http://localhost:3000/api/resources/${viewerOwnSavedId}/save`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ saved: true }),
        },
      ),
      { params: Promise.resolve({ id: viewerOwnSavedId }) },
    );

    await db.saved_resources.update({
      where: {
        user_id_resource_id: {
          user_id: viewer.user_id,
          resource_id: savedByViewerId,
        },
      },
      data: { saved_at: new Date("2026-01-01T10:00:00.000Z") },
    });
    await db.saved_resources.update({
      where: {
        user_id_resource_id: {
          user_id: viewer.user_id,
          resource_id: viewerOwnSavedId,
        },
      },
      data: { saved_at: new Date("2026-01-02T10:00:00.000Z") },
    });

    authenticateAsUser(author);
    await toggleSaveResource(
      new Request(
        `http://localhost:3000/api/resources/${unsavedByViewerId}/save`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ saved: true }),
        },
      ),
      { params: Promise.resolve({ id: unsavedByViewerId }) },
    );

    authenticateAsUser(viewer);
    const response = await getSavedResources(
      new Request("http://localhost:3000/api/resources/saved"),
    );

    expect(response.status).toBe(200);
    const items = (await response.json()) as ApiResourceSummary[];
    expect(items).toHaveLength(2);

    const [newest, oldest] = items;
    expect(newest.id).toBe(viewerOwnSavedId);
    expect(newest.title).toBe("My Own Saved Notes");
    expect(newest.author).toBe(viewer.name);
    expect(newest.tags).toEqual(["notes"]);
    expect(newest.fileTypes.slice().sort()).toEqual(["PDF", "TXT"]);
    expect(newest.filesCount).toBe(2);
    expect(newest.linksCount).toBe(0);
    expect(newest.savedByCurrentUser).toBe(true);
    expect(newest.isOwner).toBe(true);

    expect(oldest.id).toBe(savedByViewerId);
    expect(oldest.title).toBe("Linear Algebra Cheatsheet");
    expect(oldest.author).toBe(author.name);
    expect(oldest.authorAvatar).toBe("https://example.com/creator.png");
    expect(oldest.tags.slice().sort()).toEqual(["math", "ml"]);
    expect(oldest.fileTypes).toEqual(["PDF"]);
    expect(oldest.filesCount).toBe(1);
    expect(oldest.linksCount).toBe(1);
    expect(oldest.savedByCurrentUser).toBe(true);
    expect(oldest.isOwner).toBe(false);

    // Unsaving removes it from GET /api/resources/saved.
    await toggleSaveResource(
      new Request(
        `http://localhost:3000/api/resources/${savedByViewerId}/save`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ saved: false }),
        },
      ),
      { params: Promise.resolve({ id: savedByViewerId }) },
    );

    const afterUnsaveResponse = await getSavedResources(
      new Request("http://localhost:3000/api/resources/saved"),
    );
    const remaining =
      (await afterUnsaveResponse.json()) as ApiResourceSummary[];
    expect(remaining.map((item) => item.id)).toEqual([viewerOwnSavedId]);
  });

  it("supports limit and offset pagination ordered by saved_at desc", async () => {
    const user = await authenticateAsNewUser();
    const timestamps = [
      "2026-01-01T10:00:00.000Z",
      "2026-01-02T10:00:00.000Z",
      "2026-01-03T10:00:00.000Z",
    ];
    const ids: string[] = [];

    for (let i = 0; i < timestamps.length; i += 1) {
      const id = await createResourceViaApi({
        title: `Saved Item ${i + 1}`,
        files: [makeTextFile(`saved-${i + 1}.txt`)],
      });
      await db.saved_resources.create({
        data: {
          user_id: user.user_id,
          resource_id: id,
          saved_at: new Date(timestamps[i]),
        },
      });
      ids.push(id);
    }

    const pageOne = (await (
      await getSavedResources(
        new Request(
          "http://localhost:3000/api/resources/saved?limit=2&offset=0",
        ),
      )
    ).json()) as ApiResourceSummary[];
    expect(pageOne.map((item) => item.id)).toEqual([ids[2], ids[1]]);

    const pageTwo = (await (
      await getSavedResources(
        new Request(
          "http://localhost:3000/api/resources/saved?limit=2&offset=2",
        ),
      )
    ).json()) as ApiResourceSummary[];
    expect(pageTwo.map((item) => item.id)).toEqual([ids[0]]);
  });
});
