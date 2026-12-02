"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { fetchResourcePage, type ResourcePageEndpoint } from "@/lib/api";
import type { ResourceSummary } from "@/types/resource";

export type UsePaginatedResourcesOptions = {
  searchParams?: URLSearchParams;
  queryKey?: string;
};

export function usePaginatedResources(
  initialResources: ResourceSummary[],
  initialHasMore: boolean,
  endpoint: ResourcePageEndpoint,
  pageSize = 50,
  options?: UsePaginatedResourcesOptions,
) {
  const effectivePageSize = Math.min(99, Math.max(1, Math.trunc(pageSize)));
  const searchParams = options?.searchParams;
  const queryKey = options?.queryKey ?? searchParams?.toString() ?? "";

  const [extraResources, setExtraResources] = useState<ResourceSummary[]>([]);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const prevInitialRef = useRef(initialResources);
  const prevQueryKeyRef = useRef(queryKey);
  const activeQueryKeyRef = useRef(queryKey);
  const loadMoreAbortRef = useRef<AbortController | null>(null);

  activeQueryKeyRef.current = queryKey;

  useEffect(() => {
    return () => {
      loadMoreAbortRef.current?.abort();
    };
  }, []);

  // Reconcile when initial server data or active search query changes.
  useEffect(() => {
    if (
      prevInitialRef.current !== initialResources ||
      prevQueryKeyRef.current !== queryKey
    ) {
      prevInitialRef.current = initialResources;
      prevQueryKeyRef.current = queryKey;
      loadMoreAbortRef.current?.abort();
      loadMoreAbortRef.current = null;
      inFlightRef.current = false;
      setIsLoadingMore(false);
      setExtraResources([]);
      setHasMore(initialHasMore);
      setLoadMoreError(null);
      return;
    }
    setHasMore((prev) => (extraResources.length === 0 ? initialHasMore : prev));
  }, [initialResources, initialHasMore, queryKey, extraResources.length]);

  const items = useMemo(() => {
    const seen = new Set<string>();
    const combined: ResourceSummary[] = [];
    for (const resource of [...initialResources, ...extraResources]) {
      if (seen.has(resource.id)) continue;
      seen.add(resource.id);
      combined.push(resource);
    }
    return combined;
  }, [initialResources, extraResources]);

  const loadMore = useCallback(async () => {
    if (!hasMore || inFlightRef.current) return;
    const capturedQueryKey = queryKey;
    const controller = new AbortController();
    loadMoreAbortRef.current?.abort();
    loadMoreAbortRef.current = controller;
    inFlightRef.current = true;
    setIsLoadingMore(true);
    setLoadMoreError(null);

    try {
      const next = await fetchResourcePage(
        endpoint,
        items.length,
        effectivePageSize,
        searchParams || controller.signal
          ? { searchParams, signal: controller.signal }
          : undefined,
      );
      if (
        controller.signal.aborted ||
        activeQueryKeyRef.current !== capturedQueryKey
      ) {
        return;
      }
      setExtraResources((current) => [...current, ...next.items]);
      setHasMore(next.hasMore);
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof DOMException && error.name === "AbortError")
      ) {
        return;
      }
      setLoadMoreError(
        error instanceof Error
          ? error.message
          : "Failed to load more resources.",
      );
    } finally {
      if (loadMoreAbortRef.current === controller) {
        loadMoreAbortRef.current = null;
        inFlightRef.current = false;
        setIsLoadingMore(false);
      }
    }
  }, [
    endpoint,
    hasMore,
    items.length,
    effectivePageSize,
    queryKey,
    searchParams,
  ]);

  return {
    items,
    hasMore,
    isLoadingMore,
    loadMoreError,
    loadMore,
  };
}
