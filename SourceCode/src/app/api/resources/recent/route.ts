import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getFriendlyFileType } from "@/lib/utils";

// GET /api/resources/recent
// Returns recently viewed resources for the currently authenticated user.
export async function GET() {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorised. Please sign in to view recent resources." },
        { status: 401 },
      );
    }

    const recentRows = await db.recently_viewed.findMany({
      where: { user_id: userId },
      orderBy: { viewed_at: "desc" },
      include: {
        resources: {
          include: {
            folders: true,
            users: {
              select: { name: true, avatar_url: true },
            },
            resource_files: true,
            external_links: true,
            resource_tags: {
              include: { tags: true },
            },
            saved_resources: {
              where: { user_id: userId },
            },
          },
        },
      },
    });

    const formattedResources = recentRows.map(({ resources: resource }) => ({
      id: resource.resource_id,
      title: resource.title || resource.folders?.name || "Untitled resource",
      author: resource.users.name,
      authorAvatar: resource.users.avatar_url,
      tags: resource.resource_tags.map((rt) => rt.tags.name),
      fileTypes: resource.resource_files.map((file) =>
        getFriendlyFileType(file.file_type || "", file.file_name),
      ),
      filesCount: resource.resource_files.length,
      linksCount: resource.external_links.length,
      savedByCurrentUser: Boolean(resource.saved_resources?.length),
      createdAt: resource.created_at,
    }));

    return NextResponse.json(formattedResources);
  } catch (_error) {
    console.error("Failed to fetch recent resources:", _error);
    return NextResponse.json(
      { error: "Failed to fetch recent resources." },
      { status: 500 },
    );
  }
}
