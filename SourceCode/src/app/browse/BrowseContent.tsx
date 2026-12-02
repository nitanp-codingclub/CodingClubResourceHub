"use client";

import { ArrowRight, FolderCheck, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { DeleteResourceDialog } from "@/components/resources/DeleteResourceDialog";
import { LoadMoreButton } from "@/components/resources/LoadMoreButton";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { ResourceStatusBanner } from "@/components/resources/ResourceStatusBanner";
import { TagMultiSelect } from "@/components/resources/TagMultiSelect";
import { useSavedResources } from "@/lib/saved-resources";
import { usePaginatedResources } from "@/lib/usePaginatedResources";
import { useResourceDelete } from "@/lib/useResourceDelete";
import type { ResourceSummary } from "@/types/resource";

import styles from "./page.module.css";

type SortOption = "title-asc" | "title-desc";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "title-asc", label: "Title A to Z" },
  { value: "title-desc", label: "Title Z to A" },
];

const ALL_AUTHORS = "__all_authors__";

type BrowseContentProps = {
  initialResources: ResourceSummary[];
  initialHasMore?: boolean;
};

export function BrowseContent({
  initialResources,
  initialHasMore = false,
}: BrowseContentProps) {
  const { isSavePending, toggleSaved, withSavedState } = useSavedResources();
  const {
    items: paginatedResources,
    hasMore,
    isLoadingMore,
    loadMoreError,
    loadMore,
  } = usePaginatedResources(initialResources, initialHasMore, "/api/resources");
  const {
    deletingId,
    statusMessage,
    dismissStatus,
    requestDelete,
    dialogProps,
  } = useResourceDelete();
  const resources = useMemo(
    () => withSavedState(paginatedResources),
    [withSavedState, paginatedResources],
  );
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

  function handleToggleSave(id: string) {
    const target = resources.find((resource) => resource.id === id);
    if (target) void toggleSaved(target);
  }

  return (
    <div className={styles.page}>
      <Navbar />

      <main className={styles.main}>
        <section className={styles.hero}>
          <div className={styles.heroRow}>
            <div>
              <h1 className={styles.heading}>Browse Resources</h1>
              <p className={styles.subheading}>
                Search and filter notes, sheets, and links shared by the
                community.
              </p>
            </div>
            <Link className={styles.myUploadsBadge} href="/uploaded">
              <FolderCheck aria-hidden="true" size={15} strokeWidth={1.8} />
              My Uploads
            </Link>
          </div>
        </section>

        <ResourceStatusBanner
          message={statusMessage}
          onDismiss={dismissStatus}
        />

        <div className={styles.toolbar}>
          <input
            aria-label="Search resources by title, author, or keyword"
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
                <RotateCcw aria-hidden="true" size={15} strokeWidth={1.8} />{" "}
                Reset
              </button>
            )}
          </div>
        </div>

        {visibleResources.length > 0 ? (
          <div className={styles.grid}>
            {visibleResources.map((resource) => (
              <ResourceCard
                isDeleting={deletingId === resource.id}
                isSavePending={isSavePending(resource.id)}
                key={resource.id}
                onDelete={(resourceId) =>
                  requestDelete(resourceId, resource.title)
                }
                onToggleSave={handleToggleSave}
                {...resource}
              />
            ))}
          </div>
        ) : (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>
              {hasActiveFilters
                ? "No resources found"
                : "No resources available yet"}
            </p>
            <p className={styles.emptyHint}>
              {hasActiveFilters
                ? "Try changing your search or filters."
                : "Resources will appear here once they are added."}
            </p>
            {hasActiveFilters && (
              <button
                className={styles.resetButton}
                onClick={resetFilters}
                type="button"
              >
                <RotateCcw aria-hidden="true" size={15} strokeWidth={1.8} />{" "}
                Clear filters
              </button>
            )}
            {!hasActiveFilters && (
              <Link className={styles.browseLink} href="/create">
                Create a Resource{" "}
                <ArrowRight aria-hidden="true" size={15} strokeWidth={1.8} />
              </Link>
            )}
          </div>
        )}

        <LoadMoreButton
          error={loadMoreError}
          hasMore={hasMore}
          isLoading={isLoadingMore}
          onLoadMore={loadMore}
        />
      </main>

      <Footer />
      <DeleteResourceDialog {...dialogProps} />
    </div>
  );
}
