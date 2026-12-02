"use client";

/**
 * Client-side source of truth for "is this resource saved?" across the app.
 *
 * Why this exists: every page used to copy the server-fetched list into its own
 * useState and toggle it locally, so a save made on one page was invisible to
 * every other page until a full reload (the Next.js router cache can also
 * re-show an earlier page's server data on back/forward navigation).
 *
 * Now there is one provider (mounted in the root layout, so it survives
 * client-side navigation). It records every save/unsave the user performs in
 * this session as an override, together with the resource summary. Pages keep
 * rendering their server data, but pass it through `withSavedState` /
 * `mergeSavedList`, so any change is reflected instantly everywhere.
 */

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

import type { StatusBannerMessage } from "@/components/resources/ResourceStatusBanner";
import { toggleSavedResource } from "@/lib/api";
import type { ResourceSummary } from "@/types/resource";

type SavedOverride = { saved: boolean; summary: ResourceSummary };
type Overrides = Record<string, SavedOverride>;

type SavedResourcesContextValue = {
  /** Effective saved state: local override first, then the server value. */
  isSaved: (id: string, serverValue?: boolean) => boolean;
  /** Flips saved state optimistically, persists it, rolls back on failure. */
  toggleSaved: (resource: ResourceSummary) => Promise<boolean>;
  /** Applies the effective saved flag to a list of resources and hides deleted ones. */
  withSavedState: (resources: ResourceSummary[]) => ResourceSummary[];
  /** For "saved" collections: drops unsaved/deleted items, adds newly saved ones. */
  mergeSavedList: (serverList: ResourceSummary[]) => ResourceSummary[];
  /** Marks a resource as deleted across all lists in the current client session. */
  markDeleted: (id: string) => void;
  /** Cross-page transient status banner (e.g. after deleting from detail view). */
  flashNotice: StatusBannerMessage | null;
  setFlashNotice: (notice: StatusBannerMessage | null) => void;
};

const SavedResourcesContext = createContext<SavedResourcesContextValue | null>(
  null,
);

export function SavedResourcesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [overrides, setOverrides] = useState<Overrides>({});
  const [deletedIds, setDeletedIds] = useState<Record<string, true>>({});
  const [flashNotice, setFlashNotice] = useState<StatusBannerMessage | null>(
    null,
  );
  // Latest request per resource, so a slow older response can't clobber a newer click.
  const requestCounter = useRef<Record<string, number>>({});
  const overridesRef = useRef(overrides);
  overridesRef.current = overrides;

  const markDeleted = useCallback((id: string) => {
    setDeletedIds((state) => (state[id] ? state : { ...state, [id]: true }));
    setOverrides((state) => {
      if (!state[id]) return state;
      const rest = { ...state };
      delete rest[id];
      return rest;
    });
  }, []);

  const isSaved = useCallback(
    (id: string, serverValue?: boolean) =>
      overrides[id]?.saved ?? Boolean(serverValue),
    [overrides],
  );

  const toggleSaved = useCallback(
    async (resource: ResourceSummary) => {
      const { id } = resource;
      const previous = overridesRef.current[id];
      const current = previous?.saved ?? Boolean(resource.savedByCurrentUser);
      const next = !current;
      const requestId = (requestCounter.current[id] ?? 0) + 1;
      requestCounter.current[id] = requestId;

      setOverrides((state) => ({
        ...state,
        [id]: {
          saved: next,
          summary: { ...resource, savedByCurrentUser: next },
        },
      }));

      const result = await toggleSavedResource(id, next);
      const isLatest = requestCounter.current[id] === requestId;

      if (!result.success) {
        if (isLatest) {
          setOverrides((state) => {
            const rest = { ...state };
            delete rest[id];
            return previous ? { ...rest, [id]: previous } : rest;
          });
        }
        setFlashNotice({
          type: "error",
          text: "Failed to update saved state. Please try again.",
        });
        return false;
      }

      // Re-sync the current route's server data with the database.
      if (isLatest) router.refresh();
      return true;
    },
    [router],
  );

  const withSavedState = useCallback(
    (resources: ResourceSummary[]) =>
      resources
        .filter((resource) => !deletedIds[resource.id])
        .map((resource) => {
          const override = overrides[resource.id];
          return override && override.saved !== resource.savedByCurrentUser
            ? { ...resource, savedByCurrentUser: override.saved }
            : resource;
        }),
    [deletedIds, overrides],
  );

  const mergeSavedList = useCallback(
    (serverList: ResourceSummary[]) => {
      const serverIds = new Set(serverList.map((resource) => resource.id));
      const kept = serverList
        .filter(
          (resource) =>
            !deletedIds[resource.id] && overrides[resource.id]?.saved !== false,
        )
        .map((resource) => ({ ...resource, savedByCurrentUser: true }));
      const added = Object.values(overrides)
        .filter(
          ({ saved, summary }) =>
            saved && !deletedIds[summary.id] && !serverIds.has(summary.id),
        )
        .map(({ summary }) => ({ ...summary, savedByCurrentUser: true }));
      return [...added, ...kept];
    },
    [deletedIds, overrides],
  );

  const value = useMemo(
    () => ({
      isSaved,
      toggleSaved,
      withSavedState,
      mergeSavedList,
      markDeleted,
      flashNotice,
      setFlashNotice,
    }),
    [
      isSaved,
      toggleSaved,
      withSavedState,
      mergeSavedList,
      markDeleted,
      flashNotice,
    ],
  );

  return (
    <SavedResourcesContext.Provider value={value}>
      {children}
    </SavedResourcesContext.Provider>
  );
}

export function useSavedResources() {
  const context = useContext(SavedResourcesContext);
  if (!context) {
    throw new Error(
      "useSavedResources must be used inside <SavedResourcesProvider>",
    );
  }
  return context;
}
