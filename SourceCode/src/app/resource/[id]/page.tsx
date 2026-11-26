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

  let isOwner = false;
  if (userId) {
    if (resource.uploaderId && resource.uploaderId === userId) {
      isOwner = true;
    } else if (resource.uploader?.id && resource.uploader.id === userId) {
      isOwner = true;
    } else {
      try {
        const uploaded = await fetchUploadedResources();
        isOwner = uploaded.some((r) => r.id === resource.id);
      } catch (err) {
        console.error("Failed to verify resource ownership:", err);
      }
    }
  }

  return <ResourceDetailContent isOwner={isOwner} resource={resource} />;
}

