import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchUploadedResources } from "@/lib/queries";

import { UploadedContent } from "./UploadedContent";

export default async function UploadedPage() {
  await requireAuthenticatedSession();
  const resources = await fetchUploadedResources();

  return (
    <UploadedContent
      initialResources={resources}
      isAuthenticated={true}
    />
  );
}
