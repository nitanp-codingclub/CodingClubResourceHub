import { describe, expect, it } from "vitest";
import {
  ALL_AUTHORS,
  extractFilterOptions,
  filterAndSortResources,
  reconcileFilterSelections,
} from "@/lib/resourceFilter";
import type { ResourceSummary } from "@/types/resource";

const SAMPLE: ResourceSummary[] = [
  {
    id: "1",
    title: "Zebra Notes",
    author: "Alice",
    fileTypes: ["PDF"],
    tags: ["math"],
  },
  {
    id: "2",
    title: "Alpha Guide",
    author: "Bob",
    fileTypes: ["TXT"],
    tags: ["dsa"],
  },
];

describe("resourceFilter", () => {
  it("preserves server chronological order when sortBy is default", () => {
    const sorted = filterAndSortResources(SAMPLE, {
      query: "",
      authorFilter: ALL_AUTHORS,
      selectedTags: [],
      sortBy: "default",
    });

    expect(sorted.map((item) => item.id)).toEqual(["1", "2"]);
  });

  it("resets stale authorFilter and deleted selectedTags cleanly", () => {
    const remaining = [SAMPLE[0]];
    const { authors, tags } = extractFilterOptions(remaining);
    const { effectiveAuthor, effectiveTags } = reconcileFilterSelections(
      authors,
      tags,
      "Bob",
      ["math", "dsa"],
    );

    expect(effectiveAuthor).toBe(ALL_AUTHORS);
    expect(effectiveTags).toEqual(["math"]);
  });
});
