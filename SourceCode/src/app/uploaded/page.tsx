import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";

import { UploadedContent } from "./UploadedContent";

export default async function UploadedPage() {
  await requireAuthenticatedSession();
  const { items: resources, hasMore } =
    await fetchResourcePageFromDB("uploaded");

  return (
    <UploadedContent
      initialHasMore={hasMore}
      initialResources={resources}
      isAuthenticated={true}
    />
  );
}
