"use client";

import { ArrowRight, FolderPlus, Plus, RotateCcw } from "lucide-react";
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

type UploadedContentProps = {
  initialResources: ResourceSummary[];
  initialHasMore?: boolean;
  isAuthenticated: boolean;
};

export function UploadedContent({
  initialResources,
  initialHasMore = false,
  isAuthenticated,
}: UploadedContentProps) {
  const { isSavePending, toggleSaved, withSavedState } = useSavedResources();
  const {
    items: paginatedResources,
    hasMore,
    isLoadingMore,
    loadMoreError,
    loadMore,
  } = usePaginatedResources(
    initialResources,
    initialHasMore,
    "/api/resources/uploaded",
  );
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
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>("title-asc");

  const tags = useMemo(() => {
    const unique = new Set(resources.flatMap((resource) => resource.tags));
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [resources]);

  const hasActiveFilters = searchQuery.trim() !== "" || selectedTags.length > 0;

  const visibleResources = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = resources.filter((resource) => {
      const matchesQuery =
        query === "" ||
        resource.title.toLowerCase().includes(query) ||
        resource.tags.some((tag) => tag.toLowerCase().includes(query));

      const matchesTag = selectedTags.every((tag) =>
        resource.tags.includes(tag),
      );

      return matchesQuery && matchesTag;
    });

    return [...filtered].sort((a, b) =>
      sortBy === "title-asc"
        ? a.title.localeCompare(b.title)
        : b.title.localeCompare(a.title),
    );
  }, [resources, searchQuery, selectedTags, sortBy]);

  function resetFilters() {
    setSearchQuery("");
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
          <h1 className={styles.heading}>My Uploaded Resources</h1>
          <p className={styles.subheading}>
            All the notes, sheets, and materials you have shared with the Coding
            Club.
          </p>
        </section>

        <ResourceStatusBanner
          message={statusMessage}
          onDismiss={dismissStatus}
        />

        {isAuthenticated && resources.length > 0 && (
          <div className={styles.statsBar}>
            <span className={styles.resourceCount}>
              {visibleResources.length}{" "}
              {visibleResources.length === 1 ? "resource" : "resources"} found
            </span>
            <Link className={styles.createShortcutBtn} href="/create">
              <Plus aria-hidden="true" size={15} strokeWidth={2} />
              Add new resource
            </Link>
          </div>
        )}

        {isAuthenticated && resources.length > 0 && (
          <div className={styles.toolbar}>
            <input
              aria-label="Search your uploaded resources by title or keyword"
              className={styles.searchInput}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search your uploads by title or keyword..."
              type="search"
              value={searchQuery}
            />

            <div className={styles.filterGroup}>
              <select
                aria-label="Sort resources"
                className={styles.filterSelect}
                onChange={(event) =>
                  setSortBy(event.target.value as SortOption)
                }
                value={sortBy}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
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
                  <RotateCcw aria-hidden="true" size={15} strokeWidth={1.8} />
                  Reset
                </button>
              )}
            </div>
          </div>
        )}

        {!isAuthenticated ? (
          <div className={styles.emptyState}>
            <span className={styles.emptyIcon}>
              <FolderPlus aria-hidden="true" size={24} strokeWidth={1.8} />
            </span>
            <p className={styles.emptyTitle}>Sign in to view your resources</p>
            <p className={styles.emptyHint}>
              You need to be signed in to see the resources you have uploaded.
            </p>
            <Link className={styles.actionLink} href="/login">
              Sign In{" "}
              <ArrowRight aria-hidden="true" size={15} strokeWidth={1.8} />
            </Link>
          </div>
        ) : visibleResources.length > 0 ? (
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
            <span className={styles.emptyIcon}>
              <FolderPlus aria-hidden="true" size={24} strokeWidth={1.8} />
            </span>
            <p className={styles.emptyTitle}>
              {hasActiveFilters
                ? "No uploaded resources match your search"
                : "No resources uploaded yet"}
            </p>
            <p className={styles.emptyHint}>
              {hasActiveFilters
                ? "Try clearing your search or filters to see all your uploaded resources."
                : "You haven't uploaded any resources yet. Share study sheets, code repositories, or notes with the club."}
            </p>
            {hasActiveFilters ? (
              <button
                className={styles.resetButton}
                onClick={resetFilters}
                type="button"
              >
                <RotateCcw aria-hidden="true" size={15} strokeWidth={1.8} />
                Clear filters
              </button>
            ) : (
              <Link className={styles.actionLink} href="/create">
                <Plus aria-hidden="true" size={16} strokeWidth={2} />
                Upload Your First Resource
              </Link>
            )}
          </div>
        )}

        {isAuthenticated && (
          <LoadMoreButton
            error={loadMoreError}
            hasMore={hasMore}
            isLoading={isLoadingMore}
            onLoadMore={loadMore}
          />
        )}
      </main>

      <Footer />
      <DeleteResourceDialog {...dialogProps} />
    </div>
  );
}
