import { notFound } from "next/navigation";
import { requireAuthenticatedSession } from "@/lib/authGuard";
import {
  fetchResourceByIdFromDB,
  fetchUploadedResources,
  recordRecentView,
} from "@/lib/queries";
import { ResourceDetailContent } from "./ResourceDetailContent";

type ResourcePageProps = {
  params: Promise<{ id: string }>;
};

export default async function ResourcePage({ params }: ResourcePageProps) {
  const session = await requireAuthenticatedSession();
  const userId = session.user!.id!;

  const { id } = await params;
  const resource = await fetchResourceByIdFromDB(id, userId);

  if (!resource) notFound();

  void recordRecentView(userId, id);

  const isOwner = Boolean(
    userId &&
    ((resource.uploaderId && resource.uploaderId === userId) ||
      (resource.uploader?.id && resource.uploader.id === userId)),
  );

  return <ResourceDetailContent isOwner={isOwner} resource={resource} />;
}
