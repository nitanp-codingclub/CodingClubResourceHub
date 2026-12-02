import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  buildResourceOrderBy,
  buildUploadedResourceWhere,
} from "@/lib/queries";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { getFriendlyFileType } from "@/lib/utils";
import {
  parsePaginationParams,
  parseResourceSearchParams,
} from "@/lib/validation";

// GET /api/resources/uploaded
// Returns all resources uploaded by the currently authenticated user.
export async function GET(request: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json({ error: "Not signed in." }, { status: 401 });
    }

    const rate = checkRateLimit(`uploaded:${userId}`, 120, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const { limit, offset } = parsePaginationParams(request);
    const searchCheck = parseResourceSearchParams(request);
    if (!searchCheck.ok) {
      return NextResponse.json({ error: searchCheck.error }, { status: 400 });
    }

    const uploadedRows = await db.resources.findMany({
      where: buildUploadedResourceWhere(userId, searchCheck.filters),
      orderBy: buildResourceOrderBy(searchCheck.filters.sort),
      take: limit,
      skip: offset,
      select: {
        resource_id: true,
        title: true,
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
        saved_resources: {
          where: { user_id: userId },
          select: { user_id: true },
        },
      },
    });

    const formattedResources = uploadedRows.map((resource) => {
      const fileTypes = resource.resource_files.map((file) =>
        getFriendlyFileType(file.file_type || "", file.file_name),
      );
      if (fileTypes.length === 0 && resource._count.external_links > 0) {
        fileTypes.push("link");
      }

      return {
        id: resource.resource_id,
        title: resource.title || resource.folders?.name || "Untitled resource",
        author: resource.users.name,
        authorAvatar: resource.users.avatar_url,
        tags: resource.resource_tags.map((rt) => rt.tags.name),
        fileTypes,
        filesCount: resource.resource_files.length,
        linksCount: resource._count.external_links,
        savedByCurrentUser: Boolean(resource.saved_resources?.length),
        isOwner: true,
        canDelete: true,
        createdAt: resource.created_at,
      };
    });

    return NextResponse.json(formattedResources);
  } catch (_error) {
    console.error("Failed to fetch uploaded resources:", _error);
    return NextResponse.json(
      { error: "Failed to fetch uploaded resources." },
      { status: 500 },
    );
  }
}
