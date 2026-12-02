import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";

import { RecentlyViewedContent } from "./RecentlyViewedContent";

export default async function RecentlyViewedPage() {
  const session = await requireAuthenticatedSession();
  const { items: resources, hasMore } = await fetchResourcePageFromDB(
    "recent",
    undefined,
    { userId: session.user?.id, email: session.user?.email },
  );

  return (
    <RecentlyViewedContent
      initialHasMore={hasMore}
      initialResources={resources}
    />
  );
}
