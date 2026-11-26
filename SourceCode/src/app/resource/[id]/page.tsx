import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { fetchResourceByIdFromDB, recordRecentView } from "@/lib/queries";
import { ResourceDetailContent } from "./ResourceDetailContent";

type ResourcePageProps = {
  params: Promise<{ id: string }>;
};

export default async function ResourcePage({ params }: ResourcePageProps) {
  const { id } = await params;
  const resource = await fetchResourceByIdFromDB(id);

  if (!resource) notFound();

  const session = await auth();
  const userId = session?.user?.id;

  if (userId) {
    void recordRecentView(userId, id);
  }

  const isOwner = Boolean(
    userId &&
      ((resource.uploaderId && resource.uploaderId === userId) ||
        (resource.uploader?.id && resource.uploader.id === userId)),
  );

  return <ResourceDetailContent isOwner={isOwner} resource={resource} />;
}
