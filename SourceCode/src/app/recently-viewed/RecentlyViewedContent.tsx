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
  { value: "newest", label: "Recently viewed" },
  { value: "title-asc", label: "Title A to Z" },
  { value: "title-desc", label: "Title Z to A" },
];

type RecentlyViewedContentProps = {
  initialResources: ResourceSummary[];
  initialHasMore?: boolean;
  initialFilters?: StructuredSearchFilters;
};

export function RecentlyViewedContent({
  initialResources,
  initialHasMore = false,
  initialFilters,
}: RecentlyViewedContentProps) {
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
    endpoint: "/api/resources/recent",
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

  function handleToggleSave(id: string) {
    const target = resources.find((resource) => resource.id === id);
    if (target) void toggleSaved(target);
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
            placeholder="Search recently viewed with filters or keywords..."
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
          {isSearching ? "Searching recently viewed resources..." : ""}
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
