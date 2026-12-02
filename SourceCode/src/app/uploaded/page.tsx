import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";

import { UploadedContent } from "./UploadedContent";

export default async function UploadedPage() {
  const session = await requireAuthenticatedSession();
  const { items: resources, hasMore } = await fetchResourcePageFromDB(
    "uploaded",
    undefined,
    { userId: session.user?.id, email: session.user?.email },
  );

  return (
    <UploadedContent
      initialHasMore={hasMore}
      initialResources={resources}
      isAuthenticated={true}
    />
  );
}
