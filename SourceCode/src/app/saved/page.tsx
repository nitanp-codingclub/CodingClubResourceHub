import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";

import { SavedContent } from "./SavedContent";

export default async function SavedPage() {
  await requireAuthenticatedSession();
  const { items: resources, hasMore } = await fetchResourcePageFromDB("saved");

  return <SavedContent initialHasMore={hasMore} initialResources={resources} />;
}
