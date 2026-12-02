"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  fetchResourcePage,
  fetchSearchSuggestions,
  type ResourcePageEndpoint,
} from "@/lib/api";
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
import type { ResourceSummary } from "@/types/resource";

const SEARCH_DEBOUNCE_MS = 200;

export type UseTokenizedSearchControllerOptions<TData> = {
  initialFilters?: StructuredSearchFilters;
  initialData: TData;
  fetchResults: (
    searchParams: URLSearchParams,
    signal: AbortSignal,
  ) => Promise<TData>;
  defaultErrorMessage?: string;
};

type SearchResultState<TData> = {
  data: TData;
  queryKey: string;
  searchParams: URLSearchParams;
};

/**
 * Shared client controller for TokenizedSearchBar + Sort UIs:
 * manages token/text/sort state, debounced fetches, AbortController cancellation,
 * URL query-param synchronization, SSR re-sync, and suggestion lookups.
 */
export function useTokenizedSearchController<TData>({
  initialFilters,
  initialData,
  fetchResults,
  defaultErrorMessage = "Failed to load matching resources.",
}: UseTokenizedSearchControllerOptions<TData>) {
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

  const [tokens, setTokens] = useState<SearchToken[]>(initialParsed.tokens);
  const [queryText, setQueryText] = useState(initialParsed.freeText);
  const [sortBy, setSortBy] = useState<SearchSortOption>(initialSort);
  const [resultsState, setResultsState] = useState<SearchResultState<TData>>(
    () => ({
      data: initialData,
      queryKey: initialQueryKey,
      searchParams: initialSearchParams,
    }),
  );
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchRequestIdRef = useRef(0);
  const lastRequestedKeyRef = useRef(initialQueryKey);
  const prevTokensKeyRef = useRef(JSON.stringify(initialParsed.tokens));
  const prevSortRef = useRef<SearchSortOption>(initialSort);
  const prevSsrDataRef = useRef(initialData);
  const prevSsrKeyRef = useRef(initialQueryKey);

  // Sync state when SSR props change (e.g. router.refresh() or link navigation).
  useEffect(() => {
    if (
      prevSsrDataRef.current === initialData &&
      prevSsrKeyRef.current === initialQueryKey
    ) {
      return;
    }

    prevSsrDataRef.current = initialData;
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
      data: initialData,
      queryKey: initialQueryKey,
      searchParams: initialSearchParams,
    });
  }, [
    initialData,
    initialParsed.freeText,
    initialParsed.tokens,
    initialQueryKey,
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

  const runSearch = useCallback(
    async (filters: StructuredSearchFilters) => {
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
        const pathname = window.location.pathname;
        const nextUrl = nextKey ? `${pathname}?${nextKey}` : pathname;
        if (
          `${window.location.pathname}${window.location.search}` !== nextUrl
        ) {
          window.history.replaceState(null, "", nextUrl);
        }
      }

      setIsSearching(true);
      setSearchError(null);

      try {
        const nextData = await fetchResults(nextParams, controller.signal);
        if (
          controller.signal.aborted ||
          searchRequestIdRef.current !== requestId
        ) {
          return;
        }
        setResultsState({
          data: nextData,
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
            error instanceof Error ? error.message : defaultErrorMessage,
          );
        }
      } finally {
        if (searchRequestIdRef.current === requestId) {
          setIsSearching(false);
        }
      }
    },
    [defaultErrorMessage, fetchResults],
  );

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

  const handleSearchChange = useCallback(
    (nextTokens: SearchToken[], nextQueryText: string) => {
      setTokens(nextTokens);
      setQueryText(nextQueryText);
    },
    [],
  );

  const handleSearchSubmit = useCallback(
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

  const resetFilters = useCallback(() => {
    const emptyFilters = createEmptySearchFilters();
    setTokens([]);
    setQueryText("");
    setSortBy("newest");
    prevTokensKeyRef.current = "[]";
    prevSortRef.current = "newest";
    void runSearch(emptyFilters);
  }, [runSearch]);

  const handleRequestSuggestions = useCallback(
    (key: "tag" | "from", query: string, signal: AbortSignal) =>
      fetchSearchSuggestions(key, query, signal, 10),
    [],
  );

  const dismissSearchError = useCallback(() => {
    setSearchError(null);
  }, []);

  const hasActiveFilters = tokens.length > 0 || queryText.trim() !== "";
  const canReset = hasActiveFilters || sortBy !== "newest";

  return {
    tokens,
    queryText,
    sortBy,
    setSortBy,
    results: resultsState.data,
    resultsQueryKey: resultsState.queryKey,
    resultsSearchParams: resultsState.searchParams,
    isSearching,
    searchError,
    dismissSearchError,
    hasActiveFilters,
    canReset,
    handleSearchChange,
    handleSearchSubmit,
    resetFilters,
    handleRequestSuggestions,
  };
}

type ResourceCollectionSnapshot = {
  resources: ResourceSummary[];
  hasMore: boolean;
};

/**
 * Convenience hook for paginated single-collection resource pages
 * (/browse, /saved, /uploaded, /recently-viewed).
 */
export function useTokenizedResourceCollection({
  endpoint,
  initialResources,
  initialHasMore = false,
  initialFilters,
  pageSize = 50,
}: {
  endpoint: ResourcePageEndpoint;
  initialResources: ResourceSummary[];
  initialHasMore?: boolean;
  initialFilters?: StructuredSearchFilters;
  pageSize?: number;
}) {
  const initialData = useMemo<ResourceCollectionSnapshot>(
    () => ({
      resources: initialResources,
      hasMore: initialHasMore,
    }),
    [initialResources, initialHasMore],
  );

  const fetchResults = useCallback(
    async (
      searchParams: URLSearchParams,
      signal: AbortSignal,
    ): Promise<ResourceCollectionSnapshot> => {
      const page = await fetchResourcePage(endpoint, 0, pageSize, {
        searchParams,
        signal,
      });
      return {
        resources: page.items,
        hasMore: page.hasMore,
      };
    },
    [endpoint, pageSize],
  );

  const controller = useTokenizedSearchController({
    initialFilters,
    initialData,
    fetchResults,
  });

  const pagination = usePaginatedResources(
    controller.results.resources,
    controller.results.hasMore,
    endpoint,
    pageSize,
    {
      searchParams: controller.resultsSearchParams,
      queryKey: controller.resultsQueryKey,
    },
  );

  return {
    ...controller,
    paginatedResources: pagination.items,
    hasMore: pagination.hasMore,
    isLoadingMore: pagination.isLoadingMore,
    loadMoreError: pagination.loadMoreError,
    loadMore: pagination.loadMore,
  };
}
