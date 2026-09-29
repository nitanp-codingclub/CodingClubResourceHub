import { notFound } from "next/navigation";
import { fetchResourceById } from "@/lib/api";
import { fetchUploadedResources, recordRecentView } from "@/lib/queries";
import { ResourceDetailContent } from "./ResourceDetailContent";

type ResourcePageProps = {
  params: Promise<{ id: string }>;
};

export default async function ResourcePage({ params }: ResourcePageProps) {
  const { id } = await params;
  const resource = await fetchResourceById(id);

  if (!resource) notFound();

  const { auth } = await import("@/auth");
  const session = await auth();
  const userId = session?.user?.id;

  if (userId) {
    void recordRecentView(userId, id);
  }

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

