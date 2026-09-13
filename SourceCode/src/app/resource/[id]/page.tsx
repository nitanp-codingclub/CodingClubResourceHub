import { notFound } from "next/navigation";

import { fetchResourceById } from "@/lib/api";

import { ResourceDetailContent } from "./ResourceDetailContent";

type ResourcePageProps = {
  params: Promise<{ id: string }>;
};

export default async function ResourcePage({ params }: ResourcePageProps) {
  const { id } = await params;
  const resource = await fetchResourceById(id);

  if (!resource) notFound();

  return <ResourceDetailContent resource={resource} />;
}
