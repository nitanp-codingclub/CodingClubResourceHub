"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo } from "react";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { DeleteResourceDialog } from "@/components/resources/DeleteResourceDialog";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { ResourceStatusBanner } from "@/components/resources/ResourceStatusBanner";
import { TokenizedSearchBar } from "@/components/search/TokenizedSearchBar";
import { fetchResourcePage } from "@/lib/api";
import { useSavedResources } from "@/lib/saved-resources";
import type {
  SearchSortOption,
  StructuredSearchFilters,
} from "@/lib/searchParser";
import { useResourceDelete } from "@/lib/useResourceDelete";
import { useTokenizedSearchController } from "@/lib/useTokenizedSearchController";
import { cn } from "@/lib/utils";
import type { ResourceSummary } from "@/types/resource";

import styles from "./page.module.css";

type HomeContentProps = {
  userName?: string;
  savedResources: ResourceSummary[];
  recentResources: ResourceSummary[];
  hasMoreSaved?: boolean;
  hasMoreRecent?: boolean;
  initialFilters?: StructuredSearchFilters;
};

type HomeCollectionsSnapshot = {
  saved: ResourceSummary[];
  recent: ResourceSummary[];
  hasMoreSaved: boolean;
  hasMoreRecent: boolean;
};

const SORT_OPTIONS: { value: SearchSortOption; label: string }[] = [
  { value: "newest", label: "Most recent" },
  { value: "title-asc", label: "Title A to Z" },
  { value: "title-desc", label: "Title Z to A" },
];

export function HomeContent({
  userName,
  savedResources,
  recentResources,
  hasMoreSaved = false,
  hasMoreRecent = false,
  initialFilters,
}: HomeContentProps) {
  const { isSavePending, mergeSavedList, toggleSaved, withSavedState } =
    useSavedResources();
  const {
    deletingId,
    statusMessage,
    dismissStatus,
    requestDelete,
    dialogProps,
  } = useResourceDelete();

  const initialData = useMemo<HomeCollectionsSnapshot>(
    () => ({
      saved: savedResources,
      recent: recentResources,
      hasMoreSaved,
      hasMoreRecent,
    }),
    [savedResources, recentResources, hasMoreSaved, hasMoreRecent],
  );

  const fetchResults = useCallback(
    async (
      searchParams: URLSearchParams,
      signal: AbortSignal,
    ): Promise<HomeCollectionsSnapshot> => {
      const [savedPage, recentPage] = await Promise.all([
        fetchResourcePage("/api/resources/saved", 0, 50, {
          searchParams,
          signal,
        }),
        fetchResourcePage("/api/resources/recent", 0, 50, {
          searchParams,
          signal,
        }),
      ]);
      return {
        saved: savedPage.items,
        recent: recentPage.items,
        hasMoreSaved: savedPage.hasMore,
        hasMoreRecent: recentPage.hasMore,
      };
    },
    [],
  );

  const {
    tokens,
    queryText,
    sortBy,
    setSortBy,
    results,
    resultsQueryKey,
    isSearching,
    searchError,
    dismissSearchError,
    hasActiveFilters,
    canReset,
    handleSearchChange,
    handleSearchSubmit,
    resetFilters,
    handleRequestSuggestions,
  } = useTokenizedSearchController({
    initialFilters,
    initialData,
    fetchResults,
  });

  const saved = useMemo(
    () =>
      hasActiveFilters
        ? withSavedState(results.saved).filter(
            (resource) => resource.savedByCurrentUser,
          )
        : mergeSavedList(results.saved),
    [hasActiveFilters, mergeSavedList, results.saved, withSavedState],
  );
  const recent = useMemo(
    () => withSavedState(results.recent),
    [results.recent, withSavedState],
  );

  function toggleSave(id: string) {
    const target = [...saved, ...recent].find((resource) => resource.id === id);
    if (target) void toggleSaved(target);
  }

  const firstName = userName?.split(" ")[0];
  const savedHref = resultsQueryKey ? `/saved?${resultsQueryKey}` : "/saved";
  const recentHref = resultsQueryKey
    ? `/recently-viewed?${resultsQueryKey}`
    : "/recently-viewed";

  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <section className={styles.hero}>
          <h1 className={styles.heading}>
            {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
          </h1>
          <p className={styles.subheading}>
            Find notes, sheets, and project resources shared across the Coding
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

        <div className={styles.toolbar}>
          <TokenizedSearchBar
            onChange={handleSearchChange}
            onRequestValueSuggestions={handleRequestSuggestions}
            onSubmit={handleSearchSubmit}
            placeholder="Search saved and recently viewed with filters or keywords..."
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
          {isSearching ? "Searching your resources..." : ""}
        </output>

        <ResourceSection
          deletingId={deletingId}
          emptyMessage={
            hasActiveFilters
              ? "No saved resources match your search."
              : "You haven't saved any resources yet."
          }
          hasMore={results.hasMoreSaved}
          heading="Saved Resources"
          href={savedHref}
          isSavePending={isSavePending}
          isUpdating={isSearching}
          onDelete={requestDelete}
          onToggleSave={toggleSave}
          resources={saved}
        />
        <ResourceSection
          deletingId={deletingId}
          emptyMessage={
            hasActiveFilters
              ? "No recently viewed resources match your search."
              : "Resources you view will show up here."
          }
          hasMore={results.hasMoreRecent}
          heading="Recently Viewed"
          href={recentHref}
          isSavePending={isSavePending}
          isUpdating={isSearching}
          onDelete={requestDelete}
          onToggleSave={toggleSave}
          resources={recent}
        />
      </main>
      <Footer />
      <DeleteResourceDialog {...dialogProps} />
    </div>
  );
}

type ResourceSectionProps = {
  deletingId: string | null;
  emptyMessage: string;
  hasMore?: boolean;
  heading: string;
  href: string;
  isSavePending: (id: string) => boolean;
  isUpdating?: boolean;
  onDelete: (id: string, title?: string) => void;
  onToggleSave: (id: string) => void;
  resources: ResourceSummary[];
};

function ResourceSection({
  deletingId,
  emptyMessage,
  hasMore = false,
  heading,
  href,
  isSavePending,
  isUpdating = false,
  onDelete,
  onToggleSave,
  resources,
}: ResourceSectionProps) {
  const headingId = `${heading.toLowerCase().replaceAll(" ", "-")}-heading`;
  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle} id={headingId}>
          {heading}
        </h2>
        <Link className={styles.viewAll} href={href}>
          {hasMore ? "View all (showing latest)" : "View all"}
          <ArrowRight aria-hidden="true" size={15} strokeWidth={1.8} />
        </Link>
      </div>
      {resources.length > 0 ? (
        <div className={cn(styles.grid, isUpdating && styles.gridUpdating)}>
          {resources.map((resource) => (
            <ResourceCard
              isDeleting={deletingId === resource.id}
              isSavePending={isSavePending(resource.id)}
              key={resource.id}
              onDelete={(resourceId) => onDelete(resourceId, resource.title)}
              onToggleSave={onToggleSave}
              {...resource}
            />
          ))}
        </div>
      ) : (
        <p className={styles.emptyState}>{emptyMessage}</p>
      )}
    </section>
  );
}
