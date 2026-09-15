import { fetchAllResourcesFromDB } from "@/lib/queries";

import { BrowseContent } from "./BrowseContent";

export default async function BrowsePage() {
  const resources = await fetchAllResourcesFromDB();

  return <BrowseContent initialResources={resources} />;
}
