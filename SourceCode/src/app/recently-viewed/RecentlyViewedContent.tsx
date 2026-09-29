"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { TagMultiSelect } from "@/components/resources/TagMultiSelect";
import { toggleSavedResource } from "@/lib/api";
import type { ResourceSummary } from "@/types/resource";

import styles from "./page.module.css";

type SortOption = "title-asc" | "title-desc";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "title-asc", label: "Title A → Z" },
  { value: "title-desc", label: "Title Z → A" },
];

const ALL_AUTHORS = "__all_authors__";

type RecentlyViewedContentProps = {
  initialResources: ResourceSummary[];
};

export function RecentlyViewedContent({
  initialResources,
}: RecentlyViewedContentProps) {
  const [resources, setResources] = useState(initialResources);
  const [searchQuery, setSearchQuery] = useState("");
  const [authorFilter, setAuthorFilter] = useState(ALL_AUTHORS);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>("title-asc");

  const authors = useMemo(() => {
    const unique = new Set(resources.map((resource) => resource.author));
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [resources]);

  const tags = useMemo(() => {
    const unique = new Set(resources.flatMap((resource) => resource.tags));
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [resources]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    authorFilter !== ALL_AUTHORS ||
    selectedTags.length > 0;

  const visibleResources = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = resources.filter((resource) => {
      const matchesQuery =
        query === "" ||
        resource.title.toLowerCase().includes(query) ||
        resource.author.toLowerCase().includes(query) ||
        resource.tags.some((tag) => tag.toLowerCase().includes(query));

      const matchesAuthor =
        authorFilter === ALL_AUTHORS || resource.author === authorFilter;

      // Multi-tag filtering: a resource must have every selected tag.
      const matchesTag = selectedTags.every((tag) =>
        resource.tags.includes(tag),
      );

      return matchesQuery && matchesAuthor && matchesTag;
    });

    return [...filtered].sort((a, b) =>
      sortBy === "title-asc"
        ? a.title.localeCompare(b.title)
        : b.title.localeCompare(a.title),
    );
  }, [resources, searchQuery, authorFilter, selectedTags, sortBy]);

  function resetFilters() {
    setSearchQuery("");
    setAuthorFilter(ALL_AUTHORS);
    setSelectedTags([]);
  }

  async function handleToggleSave(id: string) {
    const target = resources.find((resource) => resource.id === id);
    if (!target) return;
    const nextSavedState = !target.savedByCurrentUser;

    setResources((current) =>
      current.map((resource) =>
        resource.id === id
          ? { ...resource, savedByCurrentUser: nextSavedState }
          : resource,
      ),
    );

    const result = await toggleSavedResource(id, nextSavedState);
    if (!result.success) {
      setResources((current) =>
        current.map((resource) =>
          resource.id === id
            ? { ...resource, savedByCurrentUser: !nextSavedState }
            : resource,
        ),
      );
    }
  }

  return (
    <div className={styles.page}>
      <Navbar />

      <main className={styles.main}>
        <section className={styles.hero}>
          <h1 className={styles.heading}>Recently Viewed</h1>
          <p className={styles.subheading}>
            Resources you&apos;ve recently opened, in the order you viewed them.
          </p>
        </section>

        <div className={styles.toolbar}>
          <input
            aria-label="Search recently viewed resources by title, author, or keyword"
            className={styles.searchInput}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search by title, author, or keyword..."
            type="search"
            value={searchQuery}
          />

          <div className={styles.filterGroup}>
            <select
              aria-label="Sort resources"
              className={styles.filterSelect}
              onChange={(event) => setSortBy(event.target.value as SortOption)}
              value={sortBy}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by author"
              className={styles.filterSelect}
              onChange={(event) => setAuthorFilter(event.target.value)}
              value={authorFilter}
            >
              <option value={ALL_AUTHORS}>All authors</option>
              {authors.map((author) => (
                <option key={author} value={author}>
                  {author}
                </option>
              ))}
            </select>

            <TagMultiSelect
              onChange={setSelectedTags}
              selected={selectedTags}
              tags={tags}
            />

            {hasActiveFilters && (
              <button
                className={styles.resetButton}
                onClick={resetFilters}
                type="button"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {visibleResources.length > 0 ? (
          <div className={styles.grid}>
            {visibleResources.map((resource) => (
              <ResourceCard
                key={resource.id}
                onToggleSave={handleToggleSave}
                {...resource}
              />
            ))}
          </div>
        ) : (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>
              {hasActiveFilters
                ? "No recently viewed resources match your search"
                : "No recently viewed resources"}
            </p>
            <p className={styles.emptyHint}>
              {hasActiveFilters
                ? "Try changing your search or filters."
                : "Resources you view will show up here."}
            </p>
            {hasActiveFilters && (
              <button
                className={styles.resetButton}
                onClick={resetFilters}
                type="button"
              >
                Clear filters
              </button>
            )}
            {!hasActiveFilters && (
              <Link className={styles.browseLink} href="/browse">
                Browse Resources <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
