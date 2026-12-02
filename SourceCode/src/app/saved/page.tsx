import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";
import { urlParamsToSearchFilters } from "@/lib/searchParser";

import { SavedContent } from "./SavedContent";

type SavedPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SavedPage({ searchParams }: SavedPageProps) {
  const [session, resolvedSearchParams] = await Promise.all([
    requireAuthenticatedSession(),
    searchParams ?? Promise.resolve({}),
  ]);
  const initialFilters = urlParamsToSearchFilters(resolvedSearchParams);
  const { items: resources, hasMore } = await fetchResourcePageFromDB(
    "saved",
    undefined,
    { userId: session.user?.id, email: session.user?.email },
    initialFilters,
  );

  return (
    <SavedContent
      initialFilters={initialFilters}
      initialHasMore={hasMore}
      initialResources={resources}
    />
  );
}
