import { auth } from "@/auth";
import {
  fetchRecentlyViewedResourcesFromDB,
  fetchSavedResourcesFromDB,
} from "@/lib/queries";

import { HomeContent } from "./HomeContent";

export default async function HomePage() {
  const session = await auth();
  const userName = session?.user?.name ?? undefined;

  const [savedResources, recentResources] = await Promise.all([
    fetchSavedResourcesFromDB(),
    fetchRecentlyViewedResourcesFromDB(),
  ]);

  return (
    <HomeContent
      recentResources={recentResources}
      savedResources={savedResources}
      userName={userName}
    />
  );
}
