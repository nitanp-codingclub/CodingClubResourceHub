import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getFriendlyFileType } from "@/lib/utils";

// GET /api/resources/uploaded
// Returns all resources uploaded by the currently authenticated user.
export async function GET() {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json(
        { error: "Not signed in." },
        { status: 401 },
      );
    }

    const uploadedRows = await db.resources.findMany({
      where: { uploaded_by: userId },
      orderBy: { created_at: "desc" },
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
    });

    const formattedResources = uploadedRows.map((resource) => ({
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
    console.error("Failed to fetch uploaded resources:", _error);
    return NextResponse.json(
      { error: "Failed to fetch uploaded resources." },
      { status: 500 },
    );
  }
}
