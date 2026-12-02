import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";
import { urlParamsToSearchFilters } from "@/lib/searchParser";

import { RecentlyViewedContent } from "./RecentlyViewedContent";

type RecentlyViewedPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function RecentlyViewedPage({
  searchParams,
}: RecentlyViewedPageProps) {
  const [session, resolvedSearchParams] = await Promise.all([
    requireAuthenticatedSession(),
    searchParams ?? Promise.resolve({}),
  ]);
  const initialFilters = urlParamsToSearchFilters(resolvedSearchParams);
  const { items: resources, hasMore } = await fetchResourcePageFromDB(
    "recent",
    undefined,
    { userId: session.user?.id, email: session.user?.email },
    initialFilters,
  );

  return (
    <RecentlyViewedContent
      initialFilters={initialFilters}
      initialHasMore={hasMore}
      initialResources={resources}
    />
  );
}
