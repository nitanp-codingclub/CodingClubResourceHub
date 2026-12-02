"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { DeleteResourceDialog } from "@/components/resources/DeleteResourceDialog";
import { LoadMoreButton } from "@/components/resources/LoadMoreButton";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { ResourceStatusBanner } from "@/components/resources/ResourceStatusBanner";
import { TokenizedSearchBar } from "@/components/search/TokenizedSearchBar";
import { fetchResourcePage, fetchSearchSuggestions } from "@/lib/api";
import { useSavedResources } from "@/lib/saved-resources";
import {
  buildBrowseSearchFilters,
  createEmptySearchFilters,
  type SearchSortOption,
  type SearchToken,
  type StructuredSearchFilters,
  searchFiltersToUrlParams,
  structuredFiltersToTokens,
} from "@/lib/searchParser";
import { usePaginatedResources } from "@/lib/usePaginatedResources";
import { useResourceDelete } from "@/lib/useResourceDelete";
import { cn } from "@/lib/utils";
import type { ResourceSummary } from "@/types/resource";

import styles from "./page.module.css";

const SEARCH_DEBOUNCE_MS = 200;

const SORT_OPTIONS: { value: SearchSortOption; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "title-asc", label: "Title A to Z" },
  { value: "title-desc", label: "Title Z to A" },
];

type BrowseContentProps = {
  initialResources: ResourceSummary[];
  initialHasMore?: boolean;
  initialFilters?: StructuredSearchFilters;
};

type BrowseResultsState = {
  resources: ResourceSummary[];
  hasMore: boolean;
  queryKey: string;
  searchParams: URLSearchParams;
};

export function BrowseContent({
  initialResources,
  initialHasMore = false,
  initialFilters,
}: BrowseContentProps) {
  const resolvedInitialFilters = useMemo(
    () => initialFilters ?? createEmptySearchFilters(),
    [initialFilters],
  );
  const initialParsed = useMemo(
    () => structuredFiltersToTokens(resolvedInitialFilters),
    [resolvedInitialFilters],
  );
  const initialSort: SearchSortOption = resolvedInitialFilters.sort ?? "newest";
  const initialSearchParams = useMemo(
    () => searchFiltersToUrlParams(resolvedInitialFilters),
    [resolvedInitialFilters],
  );
  const initialQueryKey = initialSearchParams.toString();

  const { isSavePending, toggleSaved, withSavedState } = useSavedResources();
  const [tokens, setTokens] = useState<SearchToken[]>(initialParsed.tokens);
  const [queryText, setQueryText] = useState(initialParsed.freeText);
  const [sortBy, setSortBy] = useState<SearchSortOption>(initialSort);
  const [resultsState, setResultsState] = useState<BrowseResultsState>(() => ({
    resources: initialResources,
    hasMore: initialHasMore,
    queryKey: initialQueryKey,
    searchParams: initialSearchParams,
  }));
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchRequestIdRef = useRef(0);
  const lastRequestedKeyRef = useRef(initialQueryKey);
  const prevTokensKeyRef = useRef(JSON.stringify(initialParsed.tokens));
  const prevSortRef = useRef<SearchSortOption>(initialSort);
  const prevSsrResourcesRef = useRef(initialResources);
  const prevSsrKeyRef = useRef(initialQueryKey);

  const {
    items: paginatedResources,
    hasMore,
    isLoadingMore,
    loadMoreError,
    loadMore,
  } = usePaginatedResources(
    resultsState.resources,
    resultsState.hasMore,
    "/api/resources",
    50,
    {
      searchParams: resultsState.searchParams,
      queryKey: resultsState.queryKey,
    },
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

  // Sync state when SSR props change (e.g. router.refresh() after deletion or header link navigation).
  useEffect(() => {
    if (
      prevSsrResourcesRef.current === initialResources &&
      prevSsrKeyRef.current === initialQueryKey
    ) {
      return;
    }

    prevSsrResourcesRef.current = initialResources;
    prevSsrKeyRef.current = initialQueryKey;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;

    setTokens(initialParsed.tokens);
    setQueryText(initialParsed.freeText);
    setSortBy(initialSort);
    prevTokensKeyRef.current = JSON.stringify(initialParsed.tokens);
    prevSortRef.current = initialSort;
    lastRequestedKeyRef.current = initialQueryKey;
    setSearchError(null);
    setIsSearching(false);
    setResultsState({
      resources: initialResources,
      hasMore: initialHasMore,
      queryKey: initialQueryKey,
      searchParams: initialSearchParams,
    });
  }, [
    initialHasMore,
    initialParsed.freeText,
    initialParsed.tokens,
    initialQueryKey,
    initialResources,
    initialSearchParams,
    initialSort,
  ]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      searchAbortRef.current?.abort();
    };
  }, []);

  const runSearch = useCallback(async (filters: StructuredSearchFilters) => {
    const nextParams = searchFiltersToUrlParams(filters);
    const nextKey = nextParams.toString();

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    searchAbortRef.current?.abort();

    const controller = new AbortController();
    searchAbortRef.current = controller;
    const requestId = ++searchRequestIdRef.current;
    lastRequestedKeyRef.current = nextKey;

    if (typeof window !== "undefined") {
      const nextUrl = nextKey ? `/browse?${nextKey}` : "/browse";
      if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
        window.history.replaceState(null, "", nextUrl);
      }
    }

    setIsSearching(true);
    setSearchError(null);

    try {
      const page = await fetchResourcePage("/api/resources", 0, 50, {
        searchParams: nextParams,
        signal: controller.signal,
      });
      if (
        controller.signal.aborted ||
        searchRequestIdRef.current !== requestId
      ) {
        return;
      }
      setResultsState({
        resources: page.items,
        hasMore: page.hasMore,
        queryKey: nextKey,
        searchParams: nextParams,
      });
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof DOMException && error.name === "AbortError")
      ) {
        return;
      }
      if (searchRequestIdRef.current === requestId) {
        setSearchError(
          error instanceof Error
            ? error.message
            : "Failed to load matching resources.",
        );
      }
    } finally {
      if (searchRequestIdRef.current === requestId) {
        setIsSearching(false);
      }
    }
  }, []);

  // Live query sync: immediate for token pill and sort changes, debounced for free text.
  useEffect(() => {
    const tokensKey = JSON.stringify(tokens);
    const liveFilters = buildBrowseSearchFilters(
      tokens,
      queryText,
      sortBy,
      false,
    );
    const liveKey = searchFiltersToUrlParams(liveFilters).toString();

    const tokensOrSortChanged =
      prevTokensKeyRef.current !== tokensKey || prevSortRef.current !== sortBy;
    prevTokensKeyRef.current = tokensKey;
    prevSortRef.current = sortBy;

    if (liveKey === lastRequestedKeyRef.current) {
      return;
    }

    if (tokensOrSortChanged) {
      void runSearch(liveFilters);
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void runSearch(liveFilters);
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [tokens, queryText, sortBy, runSearch]);

  const handleSubmit = useCallback(
    (finalTokens: SearchToken[], finalFreeText: string) => {
      const committedFilters = buildBrowseSearchFilters(
        finalTokens,
        finalFreeText,
        sortBy,
        true,
      );
      prevTokensKeyRef.current = JSON.stringify(finalTokens);
      prevSortRef.current = sortBy;
      void runSearch(committedFilters);
    },
    [sortBy, runSearch],
  );

  const handleRequestSuggestions = useCallback(
    (key: "tag" | "from", query: string, signal: AbortSignal) =>
      fetchSearchSuggestions(key, query, signal, 10),
    [],
  );

  const hasActiveFilters = tokens.length > 0 || queryText.trim() !== "";
  const canReset = hasActiveFilters || sortBy !== "newest";

  function resetFilters() {
    const emptyFilters = createEmptySearchFilters();
    setTokens([]);
    setQueryText("");
    setSortBy("newest");
    prevTokensKeyRef.current = "[]";
    prevSortRef.current = "newest";
    void runSearch(emptyFilters);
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
          <h1 className={styles.heading}>Browse Resources</h1>
          <p className={styles.subheading}>
            Search and filter notes, sheets, and links shared by the community.
          </p>
        </section>

        <ResourceStatusBanner
          message={statusMessage}
          onDismiss={dismissStatus}
        />

        {searchError && (
          <ResourceStatusBanner
            message={{ type: "error", text: searchError }}
            onDismiss={() => setSearchError(null)}
          />
        )}

        <div className={styles.toolbar}>
          <TokenizedSearchBar
            onChange={(nextTokens, nextQueryText) => {
              setTokens(nextTokens);
              setQueryText(nextQueryText);
            }}
            onRequestValueSuggestions={handleRequestSuggestions}
            onSubmit={handleSubmit}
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
          {isSearching ? "Searching resources..." : ""}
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
          isLoading={isLoadingMore || isSearching}
          onLoadMore={loadMore}
        />
      </main>

      <Footer />
      <DeleteResourceDialog {...dialogProps} />
    </div>
  );
}
