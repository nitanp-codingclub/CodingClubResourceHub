import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";

import { SavedContent } from "./SavedContent";

export default async function SavedPage() {
  const session = await requireAuthenticatedSession();
  const { items: resources, hasMore } = await fetchResourcePageFromDB(
    "saved",
    undefined,
    { userId: session.user?.id, email: session.user?.email },
  );

  return <SavedContent initialHasMore={hasMore} initialResources={resources} />;
}
