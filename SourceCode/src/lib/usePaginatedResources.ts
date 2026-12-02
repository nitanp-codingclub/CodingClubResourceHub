"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { fetchResourcePage, type ResourcePageEndpoint } from "@/lib/api";
import type { ResourceSummary } from "@/types/resource";

export function usePaginatedResources(
  initialResources: ResourceSummary[],
  initialHasMore: boolean,
  endpoint: ResourcePageEndpoint,
  pageSize = 50,
) {
  const effectivePageSize = Math.min(99, Math.max(1, Math.trunc(pageSize)));
  const [extraResources, setExtraResources] = useState<ResourceSummary[]>([]);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const prevInitialRef = useRef(initialResources);

  // Reconcile when initial server data changes (e.g. after router.refresh).
  useEffect(() => {
    if (prevInitialRef.current !== initialResources) {
      prevInitialRef.current = initialResources;
      setExtraResources([]);
      setHasMore(initialHasMore);
      setLoadMoreError(null);
      return;
    }
    setHasMore((prev) => (extraResources.length === 0 ? initialHasMore : prev));
  }, [initialResources, initialHasMore, extraResources.length]);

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
    inFlightRef.current = true;
    setIsLoadingMore(true);
    setLoadMoreError(null);

    try {
      const next = await fetchResourcePage(
        endpoint,
        items.length,
        effectivePageSize,
      );
      setExtraResources((current) => [...current, ...next.items]);
      setHasMore(next.hasMore);
    } catch (error) {
      setLoadMoreError(
        error instanceof Error
          ? error.message
          : "Failed to load more resources.",
      );
    } finally {
      inFlightRef.current = false;
      setIsLoadingMore(false);
    }
  }, [endpoint, hasMore, items.length, effectivePageSize]);

  return {
    items,
    hasMore,
    isLoadingMore,
    loadMoreError,
    loadMore,
  };
}
