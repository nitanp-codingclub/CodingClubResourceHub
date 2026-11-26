import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchAllResourcesFromDB } from "@/lib/queries";

import { BrowseContent } from "./BrowseContent";

export default async function BrowsePage() {
  await requireAuthenticatedSession();
  const resources = await fetchAllResourcesFromDB();

  return <BrowseContent initialResources={resources} />;
}
