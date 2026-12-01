import { notFound } from "next/navigation";
import { requireAuthenticatedSession } from "@/lib/authGuard";
import { fetchResourceByIdFromDB, recordRecentView } from "@/lib/queries";
import { isModeratorEmail } from "@/lib/rateLimit";
import { ResourceDetailContent } from "./ResourceDetailContent";

type ResourcePageProps = {
  params: Promise<{ id: string }>;
};

export default async function ResourcePage({ params }: ResourcePageProps) {
  const session = await requireAuthenticatedSession();
  const userId = session.user?.id;
  if (!userId) notFound();

  const { id } = await params;
  const resource = await fetchResourceByIdFromDB(id, userId);

  if (!resource) notFound();

  await recordRecentView(userId, id);

  const isOwner = Boolean(
    userId &&
      ((resource.uploaderId && resource.uploaderId === userId) ||
        (resource.uploader?.id && resource.uploader.id === userId)),
  );
  const canModerate = isModeratorEmail(session.user?.email);

  return (
    <ResourceDetailContent
      canModerate={canModerate}
      isOwner={isOwner}
      resource={resource}
    />
  );
}
