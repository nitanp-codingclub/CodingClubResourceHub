import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";
import { urlParamsToSearchFilters } from "@/lib/searchParser";

import { HomeContent } from "./HomeContent";

type HomePageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const [session, resolvedSearchParams] = await Promise.all([
    requireAuthenticatedSession(),
    searchParams ?? Promise.resolve({}),
  ]);
  const userName = session.user?.name ?? undefined;
  const viewer = {
    userId: session.user?.id,
    email: session.user?.email,
  };
  const initialFilters = urlParamsToSearchFilters(resolvedSearchParams);

  const [savedPage, recentPage] = await Promise.all([
    fetchResourcePageFromDB("saved", { limit: 12 }, viewer, initialFilters),
    fetchResourcePageFromDB("recent", { limit: 12 }, viewer, initialFilters),
  ]);

  return (
    <HomeContent
      hasMoreRecent={recentPage.hasMore}
      hasMoreSaved={savedPage.hasMore}
      initialFilters={initialFilters}
      recentResources={recentPage.items}
      savedResources={savedPage.items}
      userName={userName}
    />
  );
}
