import { auth } from "@/auth";
import { fetchRecentlyViewedResources, fetchSavedResources } from "@/lib/api";

import { HomeContent } from "./HomeContent.ts";

export default async function HomePage() {
  const session = await auth();
  const userName = session?.user?.name ?? undefined;

  const [savedResources, recentResources] = await Promise.all([
    fetchSavedResources(),
    fetchRecentlyViewedResources(),
  ]);

  return (
    <HomeContent
      recentResources={recentResources}
      savedResources={savedResources}
      userName={userName}
    />
  );
}
