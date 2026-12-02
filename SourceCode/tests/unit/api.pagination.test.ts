import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchResourcePage, fetchSearchSuggestions } from "@/lib/api";
import type { ResourceSummary } from "@/types/resource";

function makeSummary(index: number): ResourceSummary {
  return {
    id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    title: `Resource ${index}`,
    author: "Test Author",
    fileTypes: ["txt"],
    tags: [],
  };
}

describe("fetchResourcePage pagination", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("caps effectiveLimit at 99 so limit=100 preserves accurate hasMore detection", async () => {
    let requestedUrl = "";
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      const rows = Array.from({ length: 100 }, (_, i) => makeSummary(i));
      return new Response(JSON.stringify(rows), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const page = await fetchResourcePage("/api/resources", 0, 100);

    expect(requestedUrl).toBe("/api/resources?limit=100&offset=0");
    expect(page.hasMore).toBe(true);
    expect(page.items).toHaveLength(99);
  });

  it("returns hasMore=false when server returns <= requested limit", async () => {
    globalThis.fetch = vi.fn(async () => {
      const rows = Array.from({ length: 50 }, (_, i) => makeSummary(i));
      return new Response(JSON.stringify(rows), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const page = await fetchResourcePage("/api/resources/saved", 50, 50);

    expect(page.hasMore).toBe(false);
    expect(page.items).toHaveLength(50);
  });

  it("appends active searchParams while preserving authoritative limit and offset", async () => {
    let requestedUrl = "";
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const searchParams = new URLSearchParams();
    searchParams.set("q", "binary tree");
    searchParams.append("tag", "dsa");
    searchParams.append("tag", "trees");
    searchParams.set("sort", "title-asc");
    searchParams.set("limit", "10");
    searchParams.set("offset", "999");

    await fetchResourcePage("/api/resources", 50, 50, { searchParams });

    const parsed = new URL(requestedUrl, "http://localhost");
    expect(parsed.pathname).toBe("/api/resources");
    expect(parsed.searchParams.get("limit")).toBe("51");
    expect(parsed.searchParams.get("offset")).toBe("50");
    expect(parsed.searchParams.get("q")).toBe("binary tree");
    expect(parsed.searchParams.getAll("tag")).toEqual(["dsa", "trees"]);
    expect(parsed.searchParams.get("sort")).toBe("title-asc");
  });
});

describe("fetchSearchSuggestions", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("requests /api/resources/suggestions with clamped limit and returns string suggestions", async () => {
    let requestedUrl = "";
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      return new Response(
        JSON.stringify({ suggestions: ["algorithms", "algebra", 123] }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    }) as typeof fetch;

    const suggestions = await fetchSearchSuggestions(
      "tag",
      "  alg  ",
      undefined,
      50,
    );

    const parsed = new URL(requestedUrl, "http://localhost");
    expect(parsed.pathname).toBe("/api/resources/suggestions");
    expect(parsed.searchParams.get("kind")).toBe("tag");
    expect(parsed.searchParams.get("q")).toBe("alg");
    expect(parsed.searchParams.get("limit")).toBe("20");
    expect(suggestions).toEqual(["algorithms", "algebra"]);
  });

  it("throws an informative error when the suggestions endpoint returns non-OK status", async () => {
    globalThis.fetch = vi.fn(
      async () => new Response("Too many requests", { status: 429 }),
    ) as typeof fetch;

    await expect(fetchSearchSuggestions("from", "al")).rejects.toThrow(
      "status 429",
    );
  });
});
