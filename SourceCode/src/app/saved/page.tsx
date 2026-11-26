import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchSavedResourcesFromDB } from "@/lib/queries";

import { SavedContent } from "./SavedContent";

export default async function SavedPage() {
  await requireAuthenticatedSession();
  const resources = await fetchSavedResourcesFromDB();

  return <SavedContent initialResources={resources} />;
}
