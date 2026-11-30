import { describe, expect, it } from "vitest";
import { GET as getUploadedResources } from "@/app/api/resources/uploaded/route";
import { db } from "@/lib/db";
import { authenticateAsNewUser, authenticateAsUser } from "../helpers/auth";
import {
  type ApiResourceSummary,
  createResourceViaApi,
  makePdfFile,
  makeTextFile,
} from "../helpers/resources";

describe("GET /api/resources/uploaded (My Resources)", () => {
  it("returns an empty array when the current user has uploaded no resources", async () => {
    await authenticateAsNewUser({ name: "Someone Else" });
    await createResourceViaApi({
      title: "Another User's Upload",
      files: [makeTextFile("theirs.txt")],
    });

    await authenticateAsNewUser({ name: "New Member" });
    const response = await getUploadedResources(
      new Request("http://localhost:3000/api/resources/uploaded"),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it("returns only resources uploaded by the current user with expected metadata", async () => {
    await authenticateAsNewUser({ name: "Other Uploader" });
    await createResourceViaApi({
      title: "Excluded Other Resource",
      files: [makeTextFile("exclude.txt")],
    });

    const me = await authenticateAsNewUser({
      name: "Current Owner",
      avatarUrl: "https://example.com/me.png",
    });
    const firstOwnedId = await createResourceViaApi({
      title: "First Owned Pack",
      tags: ["dsa", "cp"],
      links: ["https://example.com/cp-sheet"],
      files: [makePdfFile("sheet.pdf")],
    });
    const secondOwnedId = await createResourceViaApi({
      title: "Second Owned Pack",
      tags: ["web"],
      files: [makeTextFile("readme.txt"), makePdfFile("slides.pdf")],
    });

    await db.saved_resources.create({
      data: { user_id: me.user_id, resource_id: firstOwnedId },
    });

    await db.resources.update({
      where: { resource_id: firstOwnedId },
      data: { created_at: new Date("2026-01-01T10:00:00.000Z") },
    });
    await db.resources.update({
      where: { resource_id: secondOwnedId },
      data: { created_at: new Date("2026-01-02T10:00:00.000Z") },
    });

    authenticateAsUser(me);
    const response = await getUploadedResources(
      new Request("http://localhost:3000/api/resources/uploaded"),
    );

    expect(response.status).toBe(200);
    const items = (await response.json()) as ApiResourceSummary[];
    expect(items).toHaveLength(2);

    const [newest, oldest] = items;
    expect(newest.id).toBe(secondOwnedId);
    expect(newest.title).toBe("Second Owned Pack");
    expect(newest.author).toBe(me.name);
    expect(newest.authorAvatar).toBe("https://example.com/me.png");
    expect(newest.tags).toEqual(["web"]);
    expect(newest.fileTypes.slice().sort()).toEqual(["PDF", "TXT"]);
    expect(newest.filesCount).toBe(2);
    expect(newest.linksCount).toBe(0);
    expect(newest.savedByCurrentUser).toBe(false);
    expect(newest.isOwner).toBe(true);
    expect(newest.createdAt).toBe("2026-01-02T10:00:00.000Z");

    expect(oldest.id).toBe(firstOwnedId);
    expect(oldest.title).toBe("First Owned Pack");
    expect(oldest.tags.slice().sort()).toEqual(["cp", "dsa"]);
    expect(oldest.fileTypes).toEqual(["PDF"]);
    expect(oldest.filesCount).toBe(1);
    expect(oldest.linksCount).toBe(1);
    expect(oldest.savedByCurrentUser).toBe(true);
    expect(oldest.isOwner).toBe(true);
    expect(oldest.createdAt).toBe("2026-01-01T10:00:00.000Z");
  });

  it("supports limit and offset pagination ordered by created_at desc", async () => {
    await authenticateAsNewUser();
    const timestamps = [
      "2026-01-01T10:00:00.000Z",
      "2026-01-02T10:00:00.000Z",
      "2026-01-03T10:00:00.000Z",
    ];
    const ids: string[] = [];

    for (let i = 0; i < timestamps.length; i += 1) {
      const id = await createResourceViaApi({
        title: `My Resource ${i + 1}`,
        files: [makeTextFile(`my-${i + 1}.txt`)],
      });
      await db.resources.update({
        where: { resource_id: id },
        data: { created_at: new Date(timestamps[i]) },
      });
      ids.push(id);
    }

    const pageOne = (await (
      await getUploadedResources(
        new Request(
          "http://localhost:3000/api/resources/uploaded?limit=2&offset=0",
        ),
      )
    ).json()) as ApiResourceSummary[];
    expect(pageOne.map((item) => item.id)).toEqual([ids[2], ids[1]]);

    const pageTwo = (await (
      await getUploadedResources(
        new Request(
          "http://localhost:3000/api/resources/uploaded?limit=2&offset=2",
        ),
      )
    ).json()) as ApiResourceSummary[];
    expect(pageTwo.map((item) => item.id)).toEqual([ids[0]]);
  });
});
