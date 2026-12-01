import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";

import { BrowseContent } from "./BrowseContent";

export default async function BrowsePage() {
  await requireAuthenticatedSession();
  const { items: resources, hasMore } = await fetchResourcePageFromDB("all");

  return (
    <BrowseContent initialHasMore={hasMore} initialResources={resources} />
  );
}
