import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";

import { RecentlyViewedContent } from "./RecentlyViewedContent";

export default async function RecentlyViewedPage() {
  await requireAuthenticatedSession();
  const { items: resources, hasMore } = await fetchResourcePageFromDB("recent");

  return (
    <RecentlyViewedContent
      initialHasMore={hasMore}
      initialResources={resources}
    />
  );
}
