"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { DeleteResourceDialog } from "@/components/resources/DeleteResourceDialog";
import { LoadMoreButton } from "@/components/resources/LoadMoreButton";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { ResourceStatusBanner } from "@/components/resources/ResourceStatusBanner";
import { TokenizedSearchBar } from "@/components/search/TokenizedSearchBar";
import styles from "@/components/shared/ListPage.module.css";
import { useSavedResources } from "@/lib/saved-resources";
import type {
  SearchSortOption,
  StructuredSearchFilters,
} from "@/lib/searchParser";
import { useResourceDelete } from "@/lib/useResourceDelete";
import { useTokenizedResourceCollection } from "@/lib/useTokenizedSearchController";
import { cn } from "@/lib/utils";
import type { ResourceSummary } from "@/types/resource";

const SORT_OPTIONS: { value: SearchSortOption; label: string }[] = [
  { value: "newest", label: "Recently saved" },
  { value: "title-asc", label: "Title A to Z" },
  { value: "title-desc", label: "Title Z to A" },
];

type SavedContentProps = {
  initialResources: ResourceSummary[];
  initialHasMore?: boolean;
  initialFilters?: StructuredSearchFilters;
};

export function SavedContent({
  initialResources,
  initialHasMore = false,
  initialFilters,
}: SavedContentProps) {
  const { isSavePending, mergeSavedList, toggleSaved, withSavedState } =
    useSavedResources();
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
    endpoint: "/api/resources/saved",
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
    () =>
      hasActiveFilters
        ? withSavedState(paginatedResources).filter(
            (resource) => resource.savedByCurrentUser,
          )
        : mergeSavedList(paginatedResources),
    [hasActiveFilters, mergeSavedList, paginatedResources, withSavedState],
  );

  function handleToggleSave(id: string) {
    const target = resources.find((resource) => resource.id === id);
    if (target) void toggleSaved(target);
  }

  return (
    <div className={styles.page}>
      <Navbar />

      <main className={styles.main}>
        <section className={styles.hero}>
          <h1 className={styles.heading}>Saved Resources</h1>
          <p className={styles.subheading}>
            All the resources you&apos;ve saved for quick access.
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

        <div className={styles.toolbar}>
          <TokenizedSearchBar
            onChange={handleSearchChange}
            onRequestValueSuggestions={handleRequestSuggestions}
            onSubmit={handleSearchSubmit}
            placeholder="Search saved resources with filters or keywords..."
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
                <RotateCcw aria-hidden="true" size={15} strokeWidth={1.8} />{" "}
                Reset
              </button>
            )}
          </div>
        </div>

        <output aria-live="polite" className={styles.srOnly}>
          {isSearching ? "Searching saved resources..." : ""}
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
            <p className={styles.emptyTitle}>
              {hasActiveFilters
                ? "No saved resources match your search"
                : "No saved resources yet"}
            </p>
            <p className={styles.emptyHint}>
              {hasActiveFilters
                ? "Try changing your search or filters."
                : "Save resources from the Browse page to see them here."}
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
              <Link className={styles.browseLink} href="/browse">
                Browse Resources{" "}
                <ArrowRight aria-hidden="true" size={15} strokeWidth={1.8} />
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
