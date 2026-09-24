import { fetchRecentlyViewedResourcesFromDB } from "@/lib/queries";

import { RecentlyViewedContent } from "./RecentlyViewedContent";

export default async function RecentlyViewedPage() {
  const resources = await fetchRecentlyViewedResourcesFromDB();

  return <RecentlyViewedContent initialResources={resources} />;
}
