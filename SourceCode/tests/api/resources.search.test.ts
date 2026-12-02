import { describe, expect, it } from "vitest";
import { GET as listResources } from "@/app/api/resources/route";
import { GET as getSearchSuggestions } from "@/app/api/resources/suggestions/route";
import { db } from "@/lib/db";
import { fetchResourcePageFromDB } from "@/lib/queries";
import { urlParamsToSearchFilters } from "@/lib/searchParser";
import {
  authenticateAsNewUser,
  authenticateAsUser,
  clearAuthenticatedUser,
} from "../helpers/auth";
import {
  createResourceViaApi,
  makePdfFile,
  makeTextFile,
} from "../helpers/resources";

type ListedResource = {
  id: string;
  title: string;
  author: string;
  tags: string[];
  fileTypes: string[];
  filesCount: number;
  linksCount: number;
  savedByCurrentUser: boolean;
  isOwner: boolean;
};

async function seedSearchDataset() {
  const alice = await authenticateAsNewUser({ name: "Alice Chen" });
  const r1Id = await createResourceViaApi({
    title: "Operating Systems Lecture Notes",
    tags: ["os", "operating systems"],
    files: [makePdfFile("os-slides.pdf")],
    links: ["https://example.com/os-syllabus"],
  });
  const r2Id = await createResourceViaApi({
    title: "Binary Trees Lab Solution",
    tags: ["dsa", "algorithms"],
    files: [
      new File(["def bfs():\n    return []\n"], "bfs.py", {
        type: "text/x-python",
      }),
    ],
  });

  const bob = await authenticateAsNewUser({ name: "Bob Patel" });
  const pngHeader = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  const r3Id = await createResourceViaApi({
    title: "System Architecture Diagram",
    tags: ["os", "architecture"],
    files: [new File([pngHeader], "diagram.png", { type: "image/png" })],
  });
  const r4Id = await createResourceViaApi({
    title: "Curated Competitive Links",
    tags: ["algorithms", "cp"],
    links: ["https://example.com/cp-sheet"],
  });

  const viewer = await authenticateAsNewUser({ name: "Carol Viewer" });
  const r5Id = await createResourceViaApi({
    title: "Database Indexing Cheatsheet",
    tags: ["dbms", "sql"],
    files: [makeTextFile("btree-notes.md", "# B+ Trees\n")],
  });

  // Viewer saves Alice's r1 and Bob's r4.
  await db.saved_resources.createMany({
    data: [
      { user_id: viewer.user_id, resource_id: r1Id },
      { user_id: viewer.user_id, resource_id: r4Id },
    ],
  });

  // Assign deterministic timestamps for date range and sort tests.
  await db.resources.update({
    where: { resource_id: r1Id },
    data: { created_at: new Date("2026-01-10T10:00:00.000Z") },
  });
  await db.resources.update({
    where: { resource_id: r2Id },
    data: { created_at: new Date("2026-02-15T10:00:00.000Z") },
  });
  await db.resources.update({
    where: { resource_id: r3Id },
    data: { created_at: new Date("2026-03-20T10:00:00.000Z") },
  });
  await db.resources.update({
    where: { resource_id: r4Id },
    data: { created_at: new Date("2026-04-05T10:00:00.000Z") },
  });
  await db.resources.update({
    where: { resource_id: r5Id },
    data: { created_at: new Date("2026-05-01T10:00:00.000Z") },
  });

  authenticateAsUser(viewer);
  return { alice, bob, viewer, r1Id, r2Id, r3Id, r4Id, r5Id };
}

describe("Phase 2: Discord-style search filtering and autocomplete API", () => {
  it("filters resources by from:, tag:, has:, ext:, before:, after:, is:, and free-text q", async () => {
    const { r1Id, r2Id, r3Id, r4Id, r5Id } = await seedSearchDataset();

    const queryTitles = async (qs: string) => {
      const response = await listResources(
        new Request(`http://localhost:3000/api/resources?${qs}`),
      );
      expect(response.status).toBe(200);
      const body = (await response.json()) as ListedResource[];
      return body.map((item) => item.id);
    };

    // from: (partial author match and multi-author OR)
    expect(await queryTitles("from=Alice")).toEqual([r2Id, r1Id]);
    expect(await queryTitles("from=Alice&from=Bob")).toEqual([
      r4Id,
      r3Id,
      r2Id,
      r1Id,
    ]);

    // tag: (repeatable AND)
    expect(await queryTitles("tag=os")).toEqual([r3Id, r1Id]);
    expect(await queryTitles("tag=os&tag=operating+systems")).toEqual([r1Id]);

    // has: enum filters
    expect(await queryTitles("has=pdf")).toEqual([r1Id]);
    expect(await queryTitles("has=image")).toEqual([r3Id]);
    expect(await queryTitles("has=code")).toEqual([r2Id]);
    expect(await queryTitles("has=link")).toEqual([r4Id, r1Id]);
    expect(await queryTitles("has=file&has=link")).toEqual([r1Id]);
    expect(await queryTitles("has=text")).toEqual([r5Id]);

    // ext: filter
    expect(await queryTitles("ext=py")).toEqual([r2Id]);
    expect(await queryTitles("ext=md")).toEqual([r5Id]);

    // before: and after: date filters
    expect(await queryTitles("after=2026-02-01&before=2026-03-31")).toEqual([
      r3Id,
      r2Id,
    ]);

    // is:saved and is:mine user-scoped filters
    expect(await queryTitles("is=saved")).toEqual([r4Id, r1Id]);
    expect(await queryTitles("is=mine")).toEqual([r5Id]);
    expect(await queryTitles("from=me")).toEqual([r5Id]);

    // Free text matches title, file name, link URL, and tags
    expect(await queryTitles("q=btree-notes")).toEqual([r5Id]);
    expect(await queryTitles("q=cp-sheet")).toEqual([r4Id]);
    expect(
      await queryTitles(`q=${encodeURIComponent('"Operating Systems" pdf')}`),
    ).toEqual([r1Id]);

    // Combined inline tokens inside `q` + explicit sort + pagination
    expect(
      await queryTitles(
        `q=${encodeURIComponent("tag:algorithms")}&sort=title-asc`,
      ),
    ).toEqual([r2Id, r4Id]);

    // Server query helper parity for SSR Browse
    const parsedFilters = urlParamsToSearchFilters(
      new URLSearchParams("tag=algorithms&sort=title-desc"),
    );
    const ssrPage = await fetchResourcePageFromDB(
      "all",
      { limit: 1, offset: 0 },
      undefined,
      parsedFilters,
    );
    expect(ssrPage.items.map((item) => item.id)).toEqual([r4Id]);
    expect(ssrPage.hasMore).toBe(true);
  });

  it("returns 400 on invalid filter query parameters", async () => {
    await authenticateAsNewUser();

    const invalidCases = [
      "has=malware",
      "is=admin",
      "before=2026-02-30",
      "after=not-a-date",
      "ext=../etc/passwd",
      "sort=random",
      `q=${encodeURIComponent("has:unknown")}`,
      `q=${"a".repeat(501)}`,
    ];

    for (const qs of invalidCases) {
      const response = await listResources(
        new Request(`http://localhost:3000/api/resources?${qs}`),
      );
      expect(response.status).toBe(400);
    }
  });

  it("serves ranked tag and author autocomplete suggestions via GET /api/resources/suggestions", async () => {
    clearAuthenticatedUser();
    const unauthRes = await getSearchSuggestions(
      new Request("http://localhost:3000/api/resources/suggestions?kind=tag"),
    );
    expect(unauthRes.status).toBe(401);

    await seedSearchDataset();

    const badKindRes = await getSearchSuggestions(
      new Request("http://localhost:3000/api/resources/suggestions?kind=email"),
    );
    expect(badKindRes.status).toBe(400);

    const tagPrefixRes = await getSearchSuggestions(
      new Request(
        "http://localhost:3000/api/resources/suggestions?kind=tag&q=a&limit=5",
      ),
    );
    expect(tagPrefixRes.status).toBe(200);
    const tagData = (await tagPrefixRes.json()) as { suggestions: string[] };
    expect(tagData.suggestions[0]).toBe("algorithms");
    expect(tagData.suggestions).toContain("architecture");

    const fromRes = await getSearchSuggestions(
      new Request(
        "http://localhost:3000/api/resources/suggestions?kind=from&q=ali",
      ),
    );
    expect(fromRes.status).toBe(200);
    const fromData = (await fromRes.json()) as { suggestions: string[] };
    expect(fromData.suggestions).toEqual(["Alice Chen"]);
  });
});
