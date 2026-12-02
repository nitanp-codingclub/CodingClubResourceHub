import { UploadedContent } from "@/app/uploaded/UploadedContent";
import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";

export default async function MyResourcesPage() {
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
