import { auth } from "@/auth";
import { fetchUploadedResources } from "@/lib/queries";

import { UploadedContent } from "./UploadedContent";

export default async function UploadedPage() {
  const session = await auth();
  const resources = await fetchUploadedResources();

  return (
    <UploadedContent
      initialResources={resources}
      isAuthenticated={Boolean(session?.user)}
    />
  );
}
