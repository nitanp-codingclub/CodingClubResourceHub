import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";

import { BrowseContent } from "./BrowseContent";

export default async function BrowsePage() {
  const session = await requireAuthenticatedSession();
  const { items: resources, hasMore } = await fetchResourcePageFromDB(
    "all",
    undefined,
    { userId: session.user?.id, email: session.user?.email },
  );

  return (
    <BrowseContent initialHasMore={hasMore} initialResources={resources} />
  );
}
