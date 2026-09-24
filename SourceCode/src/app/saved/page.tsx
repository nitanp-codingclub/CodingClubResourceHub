import { fetchSavedResourcesFromDB } from "@/lib/queries";

import { SavedContent } from "./SavedContent";

export default async function SavedPage() {
  const resources = await fetchSavedResourcesFromDB();

  return <SavedContent initialResources={resources} />;
}
