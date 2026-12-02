"use client";

import { FolderPlus, Plus, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { DeleteResourceDialog } from "@/components/resources/DeleteResourceDialog";
import { LoadMoreButton } from "@/components/resources/LoadMoreButton";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { ResourceStatusBanner } from "@/components/resources/ResourceStatusBanner";
import { TokenizedSearchBar } from "@/components/search/TokenizedSearchBar";
import { useSavedResources } from "@/lib/saved-resources";
import type {
  SearchSortOption,
  StructuredSearchFilters,
} from "@/lib/searchParser";
import { useResourceDelete } from "@/lib/useResourceDelete";
import { useTokenizedResourceCollection } from "@/lib/useTokenizedSearchController";
import { cn } from "@/lib/utils";
import type { ResourceSummary } from "@/types/resource";

import styles from "./page.module.css";

const SORT_OPTIONS: { value: SearchSortOption; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "title-asc", label: "Title A to Z" },
  { value: "title-desc", label: "Title Z to A" },
];

type UploadedContentProps = {
  initialResources: ResourceSummary[];
  initialHasMore?: boolean;
  initialFilters?: StructuredSearchFilters;
};

export function UploadedContent({
  initialResources,
  initialHasMore = false,
  initialFilters,
}: UploadedContentProps) {
  const { isSavePending, toggleSaved, withSavedState } = useSavedResources();
  const {
    tokens,
    queryText,
    sortBy,
    setSortBy,
    isSearching,
    searchError,
    dismissSearchError,
    hasActiveFilters,
    canReset,
    handleSearchChange,
    handleSearchSubmit,
    resetFilters,
    handleRequestSuggestions,
    paginatedResources,
    hasMore,
    isLoadingMore,
    loadMoreError,
    loadMore,
  } = useTokenizedResourceCollection({
    endpoint: "/api/resources/uploaded",
    initialResources,
    initialHasMore,
    initialFilters,
  });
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

  const showControls = resources.length > 0 || canReset || isSearching;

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

        {searchError && (
          <ResourceStatusBanner
            message={{ type: "error", text: searchError }}
            onDismiss={dismissSearchError}
          />
        )}

        {showControls && (
          <div className={styles.statsBar}>
            <span className={styles.resourceCount}>
              {resources.length}
              {hasMore ? "+" : ""}{" "}
              {resources.length === 1 && !hasMore ? "resource" : "resources"}{" "}
              found
            </span>
            <Link className={styles.createShortcutBtn} href="/create">
              <Plus aria-hidden="true" size={15} strokeWidth={2} />
              Add new resource
            </Link>
          </div>
        )}

        {showControls && (
          <div className={styles.toolbar}>
            <TokenizedSearchBar
              onChange={handleSearchChange}
              onRequestValueSuggestions={handleRequestSuggestions}
              onSubmit={handleSearchSubmit}
              placeholder="Search your uploads with filters or keywords..."
              queryText={queryText}
              registerGlobalShortcut
              tokens={tokens}
            />

            <div className={styles.filterGroup}>
              <select
                aria-label="Sort resources"
                className={styles.filterSelect}
                onChange={(event) =>
                  setSortBy(event.target.value as SearchSortOption)
                }
                value={sortBy}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              {canReset && (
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

        <output aria-live="polite" className={styles.srOnly}>
          {isSearching ? "Searching your uploaded resources..." : ""}
        </output>

        {resources.length > 0 ? (
          <div className={cn(styles.grid, isSearching && styles.gridUpdating)}>
            {resources.map((resource) => (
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

        <LoadMoreButton
          error={loadMoreError}
          hasMore={hasMore}
          isLoading={isLoadingMore || isSearching}
          onLoadMore={loadMore}
        />
      </main>

      <Footer />
      <DeleteResourceDialog {...dialogProps} />
    </div>
  );
}
