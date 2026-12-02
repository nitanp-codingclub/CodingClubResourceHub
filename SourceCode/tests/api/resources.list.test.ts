import { describe, expect, it } from "vitest";
import { GET as listResources } from "@/app/api/resources/route";
import { db } from "@/lib/db";
import { authenticateAsNewUser, authenticateAsUser } from "../helpers/auth";
import {
  createResourceViaApi,
  makePdfFile,
  makeTextFile,
} from "../helpers/resources";

type BrowseResourceItem = {
  id: string;
  title: string;
  author: string;
  authorAvatar: string | null;
  tags: string[];
  fileTypes: string[];
  filesCount: number;
  linksCount: number;
  savedByCurrentUser: boolean;
  isOwner: boolean;
  createdAt: string;
};

describe("Step 4: GET /api/resources", () => {
  it("returns an empty array when no resources exist", async () => {
    await authenticateAsNewUser();

    const response = await listResources(
      new Request("http://localhost:3000/api/resources"),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as BrowseResourceItem[];
    expect(body).toEqual([]);
  });

  it("returns created resources with browse-view metadata, ownership, and saved status", async () => {
    const authorOne = await authenticateAsNewUser({
      name: "Alice Author",
      avatarUrl: "https://example.com/alice.png",
    });
    const firstId = await createResourceViaApi({
      title: "Systems Programming Notes",
      tags: ["systems", "c"],
      links: ["https://example.com/systems"],
      files: [makePdfFile("lecture1.pdf")],
    });

    const authorTwo = await authenticateAsNewUser({
      name: "Bob Uploader",
      avatarUrl: null,
    });
    const secondId = await createResourceViaApi({
      title: "Git & Linux Cheat Sheet",
      tags: ["git", "linux"],
      files: [makeTextFile("commands.txt"), makePdfFile("cheatsheet.pdf")],
    });

    // Save only the first resource for authorTwo so savedByCurrentUser differs.
    await db.saved_resources.create({
      data: {
        user_id: authorTwo.user_id,
        resource_id: firstId,
      },
    });

    // Enforce deterministic timestamps for descending sort verification.
    await db.resources.update({
      where: { resource_id: firstId },
      data: { created_at: new Date("2026-01-01T10:00:00.000Z") },
    });
    await db.resources.update({
      where: { resource_id: secondId },
      data: { created_at: new Date("2026-01-02T10:00:00.000Z") },
    });

    authenticateAsUser(authorTwo);
    const response = await listResources(
      new Request("http://localhost:3000/api/resources"),
    );

    expect(response.status).toBe(200);
    const items = (await response.json()) as BrowseResourceItem[];
    expect(items).toHaveLength(2);

    const [newest, oldest] = items;
    expect(newest.id).toBe(secondId);
    expect(newest.title).toBe("Git & Linux Cheat Sheet");
    expect(newest.author).toBe(authorTwo.name);
    expect(newest.authorAvatar).toBeNull();
    expect(newest.tags.slice().sort()).toEqual(["git", "linux"]);
    expect(newest.fileTypes.slice().sort()).toEqual(["PDF", "TXT"]);
    expect(newest.filesCount).toBe(2);
    expect(newest.linksCount).toBe(0);
    expect(newest.savedByCurrentUser).toBe(false);
    expect(newest.isOwner).toBe(true);
    expect(newest.createdAt).toBe("2026-01-02T10:00:00.000Z");

    expect(oldest.id).toBe(firstId);
    expect(oldest.title).toBe("Systems Programming Notes");
    expect(oldest.author).toBe(authorOne.name);
    expect(oldest.authorAvatar).toBe("https://example.com/alice.png");
    expect(oldest.tags.slice().sort()).toEqual(["c", "systems"]);
    expect(oldest.fileTypes).toEqual(["PDF"]);
    expect(oldest.filesCount).toBe(1);
    expect(oldest.linksCount).toBe(1);
    expect(oldest.savedByCurrentUser).toBe(true);
    expect(oldest.isOwner).toBe(false);
    expect(oldest.createdAt).toBe("2026-01-01T10:00:00.000Z");
  });

  it("supports limit and offset pagination in newest-first order", async () => {
    await authenticateAsNewUser();

    const ids: string[] = [];
    const timestamps = [
      "2026-01-01T10:00:00.000Z",
      "2026-01-02T10:00:00.000Z",
      "2026-01-03T10:00:00.000Z",
    ];

    for (let i = 0; i < timestamps.length; i += 1) {
      const id = await createResourceViaApi({
        title: `Resource ${i + 1}`,
        files: [makeTextFile(`file-${i + 1}.txt`)],
      });
      await db.resources.update({
        where: { resource_id: id },
        data: { created_at: new Date(timestamps[i]) },
      });
      ids.push(id);
    }

    const pageOneResponse = await listResources(
      new Request("http://localhost:3000/api/resources?limit=2&offset=0"),
    );
    expect(pageOneResponse.status).toBe(200);
    const pageOne = (await pageOneResponse.json()) as BrowseResourceItem[];
    expect(pageOne.map((item) => item.id)).toEqual([ids[2], ids[1]]);

    const pageTwoResponse = await listResources(
      new Request("http://localhost:3000/api/resources?limit=2&offset=2"),
    );
    expect(pageTwoResponse.status).toBe(200);
    const pageTwo = (await pageTwoResponse.json()) as BrowseResourceItem[];
    expect(pageTwo.map((item) => item.id)).toEqual([ids[0]]);
  });

  it("clamps extreme pagination offset values to prevent integer overflow", async () => {
    await authenticateAsNewUser();
    await createResourceViaApi({
      title: "Offset Clamp Resource",
      files: [makeTextFile("offset.txt")],
    });

    const response = await listResources(
      new Request(
        "http://localhost:3000/api/resources?limit=50&offset=9999999999",
      ),
    );

    expect(response.status).toBe(200);
    const items = (await response.json()) as BrowseResourceItem[];
    expect(items).toEqual([]);
  });
});
