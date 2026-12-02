import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";
import { urlParamsToSearchFilters } from "@/lib/searchParser";

import { BrowseContent } from "./BrowseContent";

type BrowsePageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function BrowsePage({ searchParams }: BrowsePageProps) {
  const [session, resolvedSearchParams] = await Promise.all([
    requireAuthenticatedSession(),
    searchParams ?? Promise.resolve({}),
  ]);
  const initialFilters = urlParamsToSearchFilters(resolvedSearchParams);
  const { items: resources, hasMore } = await fetchResourcePageFromDB(
    "all",
    undefined,
    { userId: session.user?.id, email: session.user?.email },
    initialFilters,
  );

  return (
    <BrowseContent
      initialFilters={initialFilters}
      initialHasMore={hasMore}
      initialResources={resources}
    />
  );
}
