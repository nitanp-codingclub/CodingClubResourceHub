import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourcePageFromDB } from "@/lib/queries";
import { urlParamsToSearchFilters } from "@/lib/searchParser";

import { UploadedContent } from "./UploadedContent";

type UploadedPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function UploadedPage({
  searchParams,
}: UploadedPageProps) {
  const [session, resolvedSearchParams] = await Promise.all([
    requireAuthenticatedSession(),
    searchParams ?? Promise.resolve({}),
  ]);
  const initialFilters = urlParamsToSearchFilters(resolvedSearchParams);
  const { items: resources, hasMore } = await fetchResourcePageFromDB(
    "uploaded",
    undefined,
    { userId: session.user?.id, email: session.user?.email },
    initialFilters,
  );

  return (
    <UploadedContent
      initialFilters={initialFilters}
      initialHasMore={hasMore}
      initialResources={resources}
    />
  );
}
