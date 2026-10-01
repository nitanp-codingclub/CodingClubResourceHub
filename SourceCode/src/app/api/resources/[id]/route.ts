import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getFriendlyFileType, toResourceFileType } from "@/lib/utils";

export async function GET(
  _: Request,
  {
    params,
  }: {
    params: Promise<{
      id: string;
    }>;
  },
) {
  const { id } = await params;
  try {
    const session = await auth();
    const currentUserId = session?.user?.id;

    const resource = await db.resources.findUnique({
      where: {
        resource_id: id,
      },
      include: {
        folders: true,
        users: {
          select: {
            name: true,
            avatar_url: true,
          },
        },
        resource_files: true,
        external_links: true,
        resource_tags: {
          include: {
            tags: true,
          },
        },
        saved_resources: currentUserId
          ? {
              where: {
                user_id: currentUserId,
              },
            }
          : false,
      },
    });

    if (!resource) {
      return NextResponse.json(
        { error: "Resource not found" },
        { status: 404 },
      );
    }

    if (currentUserId) {
      await db.recently_viewed.upsert({
        where: {
          user_id_resource_id: {
            user_id: currentUserId,
            resource_id: id,
          },
        },
        update: {
          viewed_at: new Date(),
        },
        create: {
          user_id: currentUserId,
          resource_id: id,
          viewed_at: new Date(),
        },
      });
    }

    const formattedResource = {
      id: resource.resource_id,
      title: resource.title || resource.folders?.name || "Untitled resource",
      uploader: {
        name: resource.users.name,
        avatarUrl: resource.users.avatar_url,
      },
      author: resource.users.name,
      authorAvatar: resource.users.avatar_url,
      tags: resource.resource_tags.map((rt) => rt.tags.name),
      files: resource.resource_files.map((file) => ({
        id: file.file_id,
        name: file.file_name,
        size: Number(file.file_size ?? 0),
        type: toResourceFileType(
          getFriendlyFileType(file.file_type || "", file.file_name),
        ),
        storageKey: file.storage_key,
        url: file.storage_key,
      })),
      links: resource.external_links.map((link) => ({
        id: link.link_id,
        url: link.url,
        title: link.title ?? link.url,
      })),
      savedByCurrentUser: Boolean(resource.saved_resources?.length),
      createdAt: resource.created_at?.toISOString(),
    };

    return NextResponse.json(formattedResource);
  } catch (_error) {
    return NextResponse.json(
      {
        error: "Failed to fetch resource details.",
      },
      {
        status: 500,
      },
    );
  }
}
