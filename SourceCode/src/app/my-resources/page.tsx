import { auth } from "@/auth";
import { fetchUploadedResources } from "@/lib/queries";
import { UploadedContent } from "@/app/uploaded/UploadedContent";

export default async function MyResourcesPage() {
  const session = await auth();
  const resources = await fetchUploadedResources();

  return (
    <UploadedContent
      initialResources={resources}
      isAuthenticated={Boolean(session?.user)}
    />
  );
}
