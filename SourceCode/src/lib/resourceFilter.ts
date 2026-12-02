import type { ResourceSummary } from "@/types/resource";

export type SortOption = "default" | "title-asc" | "title-desc";

export const ALL_AUTHORS = "__all_authors__";

export function extractFilterOptions(resources: ResourceSummary[]): {
  authors: string[];
  tags: string[];
} {
  const authorSet = new Set<string>();
  const tagSet = new Set<string>();

  for (const resource of resources) {
    if (resource.author) authorSet.add(resource.author);
    for (const tag of resource.tags) {
      tagSet.add(tag);
    }
  }

  return {
    authors: Array.from(authorSet).sort((a, b) => a.localeCompare(b)),
    tags: Array.from(tagSet).sort((a, b) => a.localeCompare(b)),
  };
}

export function reconcileFilterSelections(
  authors: string[],
  tags: string[],
  authorFilter: string,
  selectedTags: string[],
): { effectiveAuthor: string; effectiveTags: string[] } {
  const effectiveAuthor =
    authorFilter === ALL_AUTHORS || authors.includes(authorFilter)
      ? authorFilter
      : ALL_AUTHORS;

  const availableTags = new Set(tags);
  const effectiveTags = selectedTags.filter((tag) => availableTags.has(tag));

  return { effectiveAuthor, effectiveTags };
}

export function filterAndSortResources(
  resources: ResourceSummary[],
  options: {
    query: string;
    authorFilter?: string;
    selectedTags: string[];
    sortBy: SortOption;
    includeAuthorInQuery?: boolean;
  },
): ResourceSummary[] {
  const q = options.query.trim().toLowerCase();
  const filtered = resources.filter((resource) => {
    const matchesQuery =
      q === "" ||
      resource.title.toLowerCase().includes(q) ||
      (options.includeAuthorInQuery !== false &&
        resource.author.toLowerCase().includes(q)) ||
      resource.tags.some((tag) => tag.toLowerCase().includes(q));

    const matchesAuthor =
      !options.authorFilter ||
      options.authorFilter === ALL_AUTHORS ||
      resource.author === options.authorFilter;

    const matchesTags = options.selectedTags.every((tag) =>
      resource.tags.includes(tag),
    );

    return matchesQuery && matchesAuthor && matchesTags;
  });

  if (options.sortBy === "default") {
    return filtered;
  }

  return [...filtered].sort((a, b) =>
    options.sortBy === "title-asc"
      ? a.title.localeCompare(b.title)
      : b.title.localeCompare(a.title),
  );
}
