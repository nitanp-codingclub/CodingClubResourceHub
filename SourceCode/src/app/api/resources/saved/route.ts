import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getFriendlyFileType } from "@/lib/utils";

// GET /api/resources/saved
// Returns all resources saved by the currently authenticated user.
export async function GET() {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorised. Please sign in to view saved resources." },
        { status: 401 },
      );
    }

    const savedRows = await db.saved_resources.findMany({
      where: { user_id: userId },
      orderBy: { saved_at: "desc" },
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
          },
        },
      },
    });

    const formattedResources = savedRows.map(({ resources: resource }) => ({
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
      savedByCurrentUser: true,
      createdAt: resource.created_at,
    }));

    return NextResponse.json(formattedResources);
  } catch (error) {
    console.error("Failed to fetch saved resources:", error);
    return NextResponse.json(
      { error: "Failed to fetch saved resources." },
      { status: 500 },
    );
  }
}
