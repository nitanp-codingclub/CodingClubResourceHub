import { describe, expect, it } from "vitest";
import { GET as getResourceById } from "@/app/api/resources/[id]/route";
import { GET as getRecentResources } from "@/app/api/resources/recent/route";
import { db } from "@/lib/db";
import { authenticateAsNewUser, authenticateAsUser } from "../helpers/auth";
import {
  type ApiResourceSummary,
  createResourceViaApi,
  makePdfFile,
  makeTextFile,
} from "../helpers/resources";

describe("GET /api/resources/recent", () => {
  it("returns an empty array when the current user has no recently viewed history", async () => {
    await authenticateAsNewUser({ name: "Author" });
    const resourceId = await createResourceViaApi({
      title: "Viewed Only By Author",
      files: [makeTextFile("author-view.txt")],
    });
    await getResourceById(
      new Request(`http://localhost:3000/api/resources/${resourceId}`),
      { params: Promise.resolve({ id: resourceId }) },
    );

    await authenticateAsNewUser({ name: "Fresh User" });
    const response = await getRecentResources(
      new Request("http://localhost:3000/api/resources/recent"),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it("records views from GET /api/resources/[id] and promotes re-viewed items to the front", async () => {
    const author = await authenticateAsNewUser({
      name: "System Author",
      avatarUrl: "https://example.com/sys.png",
    });
    const firstId = await createResourceViaApi({
      title: "Networking Fundamentals",
      tags: ["cn", "tcp"],
      links: ["https://example.com/tcp-ip"],
      files: [makePdfFile("tcp.pdf")],
    });

    const viewer = await authenticateAsNewUser({ name: "Active Viewer" });
    const secondId = await createResourceViaApi({
      title: "Distributed Systems",
      tags: ["raft"],
      files: [makeTextFile("raft.txt"), makePdfFile("paxos.pdf")],
    });

    await db.saved_resources.create({
      data: { user_id: viewer.user_id, resource_id: firstId },
    });

    // View first, then view second, with explicit past timestamps before re-viewing first.
    await getResourceById(
      new Request(`http://localhost:3000/api/resources/${firstId}`),
      { params: Promise.resolve({ id: firstId }) },
    );
    await getResourceById(
      new Request(`http://localhost:3000/api/resources/${secondId}`),
      { params: Promise.resolve({ id: secondId }) },
    );

    await db.recently_viewed.update({
      where: {
        user_id_resource_id: { user_id: viewer.user_id, resource_id: firstId },
      },
      data: { viewed_at: new Date("2026-01-01T10:00:00.000Z") },
    });
    await db.recently_viewed.update({
      where: {
        user_id_resource_id: { user_id: viewer.user_id, resource_id: secondId },
      },
      data: { viewed_at: new Date("2026-01-02T10:00:00.000Z") },
    });

    const initialResponse = await getRecentResources(
      new Request("http://localhost:3000/api/resources/recent"),
    );
    expect(initialResponse.status).toBe(200);
    const initialItems = (await initialResponse.json()) as ApiResourceSummary[];
    expect(initialItems.map((item) => item.id)).toEqual([secondId, firstId]);

    const [mostRecentInitial, olderInitial] = initialItems;
    expect(mostRecentInitial.isOwner).toBe(true);
    expect(mostRecentInitial.savedByCurrentUser).toBe(false);
    expect(mostRecentInitial.fileTypes.slice().sort()).toEqual(["PDF", "TXT"]);
    expect(mostRecentInitial.filesCount).toBe(2);
    expect(mostRecentInitial.linksCount).toBe(0);

    expect(olderInitial.isOwner).toBe(false);
    expect(olderInitial.author).toBe(author.name);
    expect(olderInitial.authorAvatar).toBe("https://example.com/sys.png");
    expect(olderInitial.savedByCurrentUser).toBe(true);
    expect(olderInitial.tags.slice().sort()).toEqual(["cn", "tcp"]);
    expect(olderInitial.fileTypes).toEqual(["PDF"]);
    expect(olderInitial.filesCount).toBe(1);
    expect(olderInitial.linksCount).toBe(1);

    // Re-viewing the first resource updates viewed_at and moves it to index 0.
    await getResourceById(
      new Request(`http://localhost:3000/api/resources/${firstId}`),
      { params: Promise.resolve({ id: firstId }) },
    );

    const updatedItems = (await (
      await getRecentResources(
        new Request("http://localhost:3000/api/resources/recent"),
      )
    ).json()) as ApiResourceSummary[];
    expect(updatedItems.map((item) => item.id)).toEqual([firstId, secondId]);

    // Author's view history remains isolated.
    authenticateAsUser(author);
    const authorRecent = (await (
      await getRecentResources(
        new Request("http://localhost:3000/api/resources/recent"),
      )
    ).json()) as ApiResourceSummary[];
    expect(authorRecent).toEqual([]);
  });

  it("supports limit and offset pagination ordered by viewed_at desc", async () => {
    const user = await authenticateAsNewUser();
    const timestamps = [
      "2026-01-01T10:00:00.000Z",
      "2026-01-02T10:00:00.000Z",
      "2026-01-03T10:00:00.000Z",
    ];
    const ids: string[] = [];

    for (let i = 0; i < timestamps.length; i += 1) {
      const id = await createResourceViaApi({
        title: `Recent Item ${i + 1}`,
        files: [makeTextFile(`recent-${i + 1}.txt`)],
      });
      await db.recently_viewed.create({
        data: {
          user_id: user.user_id,
          resource_id: id,
          viewed_at: new Date(timestamps[i]),
        },
      });
      ids.push(id);
    }

    const pageOne = (await (
      await getRecentResources(
        new Request(
          "http://localhost:3000/api/resources/recent?limit=2&offset=0",
        ),
      )
    ).json()) as ApiResourceSummary[];
    expect(pageOne.map((item) => item.id)).toEqual([ids[2], ids[1]]);

    const pageTwo = (await (
      await getRecentResources(
        new Request(
          "http://localhost:3000/api/resources/recent?limit=2&offset=2",
        ),
      )
    ).json()) as ApiResourceSummary[];
    expect(pageTwo.map((item) => item.id)).toEqual([ids[0]]);
  });
});
