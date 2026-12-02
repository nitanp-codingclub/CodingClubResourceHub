import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  buildSavedResourceOrderBy,
  buildSavedResourceWhere,
} from "@/lib/queries";
import {
  checkRateLimit,
  isModeratorEmail,
  rateLimitResponse,
} from "@/lib/rateLimit";
import { getFriendlyFileType } from "@/lib/utils";
import {
  parsePaginationParams,
  parseResourceSearchParams,
} from "@/lib/validation";

// GET /api/resources/saved
// Returns all resources saved by the currently authenticated user.
export async function GET(request: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorised. Please sign in to view saved resources." },
        { status: 401 },
      );
    }

    const rate = checkRateLimit(`saved:${userId}`, 120, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const { limit, offset } = parsePaginationParams(request);
    const searchCheck = parseResourceSearchParams(request);
    if (!searchCheck.ok) {
      return NextResponse.json({ error: searchCheck.error }, { status: 400 });
    }

    const savedRows = await db.saved_resources.findMany({
      where: buildSavedResourceWhere(userId, searchCheck.filters),
      orderBy: buildSavedResourceOrderBy(searchCheck.filters.sort),
      take: limit,
      skip: offset,
      select: {
        resources: {
          select: {
            resource_id: true,
            title: true,
            uploaded_by: true,
            created_at: true,
            folders: { select: { name: true } },
            users: {
              select: { name: true, avatar_url: true },
            },
            resource_files: {
              select: { file_type: true, file_name: true },
            },
            _count: {
              select: { external_links: true },
            },
            resource_tags: {
              select: { tags: { select: { name: true } } },
            },
          },
        },
      },
    });

    const canModerate = isModeratorEmail(session?.user?.email);

    const formattedResources = savedRows.map(({ resources: resource }) => {
      const fileTypes = resource.resource_files.map((file) =>
        getFriendlyFileType(file.file_type || "", file.file_name),
      );
      if (fileTypes.length === 0 && resource._count.external_links > 0) {
        fileTypes.push("link");
      }
      const isOwner = resource.uploaded_by === userId;

      return {
        id: resource.resource_id,
        title: resource.title || resource.folders?.name || "Untitled resource",
        author: resource.users.name,
        authorAvatar: resource.users.avatar_url,
        tags: resource.resource_tags.map((rt) => rt.tags.name),
        fileTypes,
        filesCount: resource.resource_files.length,
        linksCount: resource._count.external_links,
        savedByCurrentUser: true,
        isOwner,
        canDelete: isOwner || canModerate,
        createdAt: resource.created_at,
      };
    });

    return NextResponse.json(formattedResources);
  } catch (error) {
    console.error("Failed to fetch saved resources:", error);
    return NextResponse.json(
      { error: "Failed to fetch saved resources." },
      { status: 500 },
    );
  }
}
