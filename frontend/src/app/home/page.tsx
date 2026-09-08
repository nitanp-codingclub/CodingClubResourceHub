import { auth } from "@/auth";
import {
  fetchRecentlyViewedResources,
  fetchResources,
  fetchSavedResources,
} from "@/lib/api";

import { HomeContent } from "./HomeContent";

export default async function HomePage() {
  const session = await auth();
  const userName = session?.user?.name ?? undefined;

  const [resources, savedResources, recentResources] = await Promise.all([
    fetchResources(),
    fetchSavedResources(),
    fetchRecentlyViewedResources(),
  ]);

  return (
    <HomeContent
      initialResources={resources}
      recentResources={recentResources}
      savedResources={savedResources}
      userName={userName}
    />
  );
}
