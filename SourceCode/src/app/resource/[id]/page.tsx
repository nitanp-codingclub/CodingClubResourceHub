import { notFound } from "next/navigation";
import { fetchResourceById } from "@/lib/api";
import { recordRecentView } from "@/lib/queries";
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

  return <ResourceDetailContent resource={resource} />;
}

