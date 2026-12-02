import { describe, expect, it } from "vitest";
import {
  buildBrowseSearchFilters,
  parseDateFilterBoundary,
  parseSearchInput,
  searchFiltersToUrlParams,
  serializeSearchQuery,
  structuredFiltersToTokens,
  tokensToStructuredFilters,
  urlParamsToSearchFilters,
} from "@/lib/searchParser";

describe("Phase 1: searchParser tokenizer, parser, and serializer", () => {
  it("parses plain free-text terms and quoted phrases while keeping colons in normal text", () => {
    const result = parseSearchInput(
      'lecture 10:30 "shortest path" https://example.com:8080/notes',
      { commitTrailingTokens: true },
    );

    expect(result.tokens).toEqual([]);
    expect(result.invalidTokens).toEqual([]);
    expect(result.freeText).toBe(
      'lecture 10:30 "shortest path" https://example.com:8080/notes',
    );
    expect(result.textTerms).toEqual([
      "lecture",
      "10:30",
      "shortest path",
      "https://example.com:8080/notes",
    ]);
  });

  it("parses all Discord-style filter tokens, aliases, and quoted multi-word values", () => {
    const result = parseSearchInput(
      'from:"John Doe" author:Alice tag:"operating systems" tag:DSA has:slides ext:.PY after:2026-01-01 before:7d is:saved in:mine dijkstra',
      { commitTrailingTokens: true },
    );

    expect(result.invalidTokens).toEqual([]);
    expect(result.tokens).toEqual([
      { key: "from", value: "John Doe", rawKey: "from" },
      { key: "from", value: "Alice", rawKey: "author" },
      { key: "tag", value: "operating systems", rawKey: "tag" },
      { key: "tag", value: "dsa", rawKey: "tag" },
      { key: "has", value: "ppt", rawKey: "has" },
      { key: "ext", value: "py", rawKey: "ext" },
      { key: "after", value: "2026-01-01", rawKey: "after" },
      { key: "before", value: "7d", rawKey: "before" },
      { key: "is", value: "saved", rawKey: "is" },
      { key: "is", value: "mine", rawKey: "in" },
    ]);
    expect(result.freeText).toBe("dijkstra");
    expect(result.textTerms).toEqual(["dijkstra"]);
  });

  it("handles escaped quotes and unclosed trailing quotes safely", () => {
    const escaped = parseSearchInput('from:"Jane \\"Ace\\" Smith" ', {
      commitTrailingTokens: false,
    });
    expect(escaped.tokens).toEqual([
      { key: "from", value: 'Jane "Ace" Smith', rawKey: "from" },
    ]);
    expect(escaped.activeToken).toBeNull();

    const liveUnclosed = parseSearchInput('tag:"operating systems ', {
      commitTrailingTokens: false,
    });
    expect(liveUnclosed.tokens).toEqual([]);
    expect(liveUnclosed.activeToken).toEqual({
      key: "tag",
      valueQuery: "operating systems ",
      quoted: true,
      start: 0,
      end: 23,
    });

    const committedUnclosed = parseSearchInput('tag:"operating systems', {
      commitTrailingTokens: true,
    });
    expect(committedUnclosed.tokens).toEqual([
      { key: "tag", value: "operating systems", rawKey: "tag" },
    ]);

    const escapedEnd = parseSearchInput('from:"Alice\\"', {
      commitTrailingTokens: false,
    });
    expect(escapedEnd.activeToken?.quoted).toBe(true);
    expect(escapedEnd.activeToken?.valueQuery).toBe('Alice"');
  });

  it("distinguishes live active token/key drafts from committed tokens", () => {
    const emptyKey = parseSearchInput("tag:", { commitTrailingTokens: false });
    expect(emptyKey.tokens).toEqual([]);
    expect(emptyKey.activeToken).toEqual({
      key: "tag",
      valueQuery: "",
      quoted: false,
      start: 0,
      end: 4,
    });
    expect(emptyKey.freeText).toBe("");

    const abandonedEmptyKey = parseSearchInput("tag: graph", {
      commitTrailingTokens: false,
    });
    expect(abandonedEmptyKey.activeToken).toBeNull();
    expect(abandonedEmptyKey.tokens).toEqual([]);
    expect(abandonedEmptyKey.freeText).toBe("graph");

    const partialValue = parseSearchInput("has:pdf tag:alg", {
      commitTrailingTokens: false,
    });
    expect(partialValue.tokens).toEqual([
      { key: "has", value: "pdf", rawKey: "has" },
    ]);
    expect(partialValue.activeToken).toEqual({
      key: "tag",
      valueQuery: "alg",
      quoted: false,
      start: 8,
      end: 15,
    });

    const keyPrefix = parseSearchInput("has:pdf be", {
      commitTrailingTokens: false,
    });
    expect(keyPrefix.tokens).toEqual([
      { key: "has", value: "pdf", rawKey: "has" },
    ]);
    expect(keyPrefix.activeToken).toBeNull();
    expect(keyPrefix.activeKeyDraft).toEqual({
      prefix: "be",
      start: 8,
      end: 10,
    });
  });

  it("deduplicates repeated tokens, keeps latest before/after, and flags invalid values", () => {
    const result = parseSearchInput(
      "tag:DSA tag:dsa from:Alice from:alice before:2026-10-01 before:2026-09-01 has:bogus before:2026-02-30",
      { commitTrailingTokens: true },
    );

    expect(result.tokens).toEqual([
      { key: "tag", value: "dsa", rawKey: "tag" },
      { key: "from", value: "Alice", rawKey: "from" },
      { key: "before", value: "2026-09-01", rawKey: "before" },
    ]);
    expect(result.invalidTokens).toHaveLength(2);
    expect(result.invalidTokens.map((item) => item.key)).toEqual([
      "has",
      "before",
    ]);
  });

  it("serializes queries with quoting and round-trips through URLSearchParams", () => {
    const serialized = serializeSearchQuery(
      [
        { key: "from", value: "John Doe" },
        { key: "tag", value: "operating systems" },
        { key: "has", value: "pdf" },
      ],
      "virtual memory",
    );
    expect(serialized).toBe(
      'from:"John Doe" tag:"operating systems" has:pdf virtual memory',
    );

    const filters = tokensToStructuredFilters(
      [
        { key: "from", value: "John Doe" },
        { key: "tag", value: "operating systems" },
        { key: "is", value: "saved" },
        { key: "after", value: "2026-01" },
      ],
      '"page table" paging',
      "title-asc",
    );

    const params = searchFiltersToUrlParams(filters);
    expect(params.getAll("tag")).toEqual(["operating systems"]);
    expect(params.get("from")).toBe("John Doe");
    expect(params.get("is")).toBe("saved");
    expect(params.get("after")).toBe("2026-01");
    expect(params.get("sort")).toBe("title-asc");

    const reparsed = urlParamsToSearchFilters(params);
    expect(reparsed).toEqual(filters);

    const fromRecord = urlParamsToSearchFilters({
      q: "dp",
      tag: ["dsa", "DP"],
      author: "Alice",
      type: "py",
      in: "mine",
      sort: "title-desc",
    });
    expect(fromRecord).toEqual({
      q: "dp",
      textTerms: ["dp"],
      from: ["Alice"],
      tags: ["dsa", "dp"],
      has: [],
      ext: ["py"],
      is: ["mine"],
      sort: "title-desc",
    });

    const reconstructed = structuredFiltersToTokens(fromRecord);
    expect(reconstructed.freeText).toBe("dp");
    expect(reconstructed.tokens).toEqual([
      { key: "from", value: "Alice" },
      { key: "tag", value: "dsa" },
      { key: "tag", value: "dp" },
      { key: "ext", value: "py" },
      { key: "is", value: "mine" },
    ]);
  });

  it("resolves date boundaries deterministically and rejects impossible calendar dates", () => {
    const now = new Date("2026-12-02T15:30:00.000Z");

    expect(parseDateFilterBoundary("today", "after", now)?.toISOString()).toBe(
      "2026-12-02T00:00:00.000Z",
    );
    expect(parseDateFilterBoundary("today", "before", now)?.toISOString()).toBe(
      "2026-12-02T23:59:59.999Z",
    );
    expect(parseDateFilterBoundary("7d", "after", now)?.toISOString()).toBe(
      "2026-11-25T15:30:00.000Z",
    );
    expect(
      parseDateFilterBoundary("2026-02", "before", now)?.toISOString(),
    ).toBe("2026-02-28T23:59:59.999Z");
    expect(parseDateFilterBoundary("2024", "before", now)?.toISOString()).toBe(
      "2024-12-31T23:59:59.999Z",
    );
    expect(parseDateFilterBoundary("2026-02-29", "after", now)).toBeNull();
    expect(parseDateFilterBoundary("2026-13-01", "after", now)).toBeNull();
  });

  it("builds live browse filters without committing incomplete token drafts until submit", () => {
    const live = buildBrowseSearchFilters(
      [{ key: "is", value: "saved" }],
      "binary tree before:202",
      "title-asc",
      false,
    );
    expect(live).toEqual({
      q: "binary tree",
      textTerms: ["binary", "tree"],
      from: [],
      tags: [],
      has: [],
      ext: [],
      is: ["saved"],
      sort: "title-asc",
    });

    const committed = buildBrowseSearchFilters(
      [{ key: "is", value: "saved" }],
      "binary tree tag:cs",
      "title-asc",
      true,
    );
    expect(committed).toEqual({
      q: "binary tree",
      textTerms: ["binary", "tree"],
      from: [],
      tags: ["cs"],
      has: [],
      ext: [],
      is: ["saved"],
      sort: "title-asc",
    });
  });
});
