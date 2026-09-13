import { fetchResources } from "@/lib/api";

import { BrowseContent } from "./BrowseContent";

export default async function BrowsePage() {
  const resources = await fetchResources();

  return <BrowseContent initialResources={resources} />;
}
