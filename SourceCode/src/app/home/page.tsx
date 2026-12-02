import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";

import { HomeContent } from "./HomeContent";

export default async function HomePage() {
  const session = await requireAuthenticatedSession();
  const userName = session.user?.name ?? undefined;
  const viewer = {
    userId: session.user?.id,
    email: session.user?.email,
  };

  const [savedPage, recentPage] = await Promise.all([
    fetchResourcePageFromDB("saved", undefined, viewer),
    fetchResourcePageFromDB("recent", undefined, viewer),
  ]);

  return (
    <HomeContent
      hasMoreRecent={recentPage.hasMore}
      hasMoreSaved={savedPage.hasMore}
      recentResources={recentPage.items}
      savedResources={savedPage.items}
      userName={userName}
    />
  );
}
