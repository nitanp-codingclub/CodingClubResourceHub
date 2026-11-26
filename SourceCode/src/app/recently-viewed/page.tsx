import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchRecentlyViewedResourcesFromDB } from "@/lib/queries";

import { RecentlyViewedContent } from "./RecentlyViewedContent";

export default async function RecentlyViewedPage() {
  await requireAuthenticatedSession();
  const resources = await fetchRecentlyViewedResourcesFromDB();

  return <RecentlyViewedContent initialResources={resources} />;
}
