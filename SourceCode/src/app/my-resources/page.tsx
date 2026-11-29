import { UploadedContent } from "@/app/uploaded/UploadedContent";
import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchUploadedResources } from "@/lib/queries";

export default async function MyResourcesPage() {
  await requireAuthenticatedSession();
  const resources = await fetchUploadedResources();

  return (
    <UploadedContent initialResources={resources} isAuthenticated={true} />
  );
}
