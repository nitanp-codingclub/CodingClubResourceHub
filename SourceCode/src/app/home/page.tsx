import { auth } from "@/auth";
import { fetchSavedResourcesFromDB } from "@/lib/queries";
import { mockRecentlyViewedResources } from "@/data/mockResources";

import { HomeContent } from "./HomeContent";

export default async function HomePage() {
  const session = await auth();
  const userName = session?.user?.name ?? undefined;

  const [savedResources, recentResources] = await Promise.all([
    fetchSavedResourcesFromDB(),
    // Recently viewed doesn't have a backend yet — use mock data for now
    Promise.resolve(mockRecentlyViewedResources),
  ]);

  return (
    <HomeContent
      recentResources={recentResources}
      savedResources={savedResources}
      userName={userName}
    />
  );
}
