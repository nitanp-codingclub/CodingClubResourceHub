import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchResourcePage } from "@/lib/api";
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
});
