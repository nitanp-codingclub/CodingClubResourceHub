import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  FileValidationError,
  saveFileLocally,
  StoredFile,
  validateUploadBatch,
} from "@/lib/storage";
import { getFriendlyFileType, toResourceFileType } from "@/lib/utils";
import { normalizeSafeExternalUrl } from "@/lib/url";
import { verifyExternalUrlsWithSafeBrowsing } from "@/lib/urlSafety";
import { Prisma } from "@prisma/client";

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

    if (!currentUserId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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
      title: resource.folders?.name || "Untitled resource",
      uploader: {
        id: resource.uploaded_by ?? undefined,
        name: resource.users.name,
        avatarUrl: resource.users.avatar_url,
      },
      uploaderId: resource.uploaded_by ?? undefined,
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
        url: `/api/files/${file.file_id}`,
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

export async function PATCH(
  request: Request,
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
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorised. Please sign in to update resources." },
        { status: 401 },
      );
    }

    const existingResource = await db.resources.findUnique({
      where: { resource_id: id },
    });

    if (!existingResource) {
      return NextResponse.json(
        { error: "Resource not found." },
        { status: 404 },
      );
    }

    if (existingResource.uploaded_by !== userId) {
      return NextResponse.json(
        { error: "Forbidden. You are not authorised to edit this resource." },
        { status: 403 },
      );
    }

    const formData = await request.formData();
    const title = (formData.get("title") as string)?.trim();
    const rawTagNames = formData.getAll("tags") as string[];
    const rawLinks = formData.getAll("links") as string[];
    const existingFileIds = formData.getAll("existingFileIds") as string[];
    const newFiles = formData.getAll("newFiles") as File[];

    if (!title) {
      return NextResponse.json(
        { error: "Title is required." },
        { status: 400 },
      );
    }

    const uniqueTagNames = Array.from(
      new Set(rawTagNames.map((t) => t.trim().toLowerCase()))
    ).filter(Boolean);

    validateUploadBatch(newFiles, existingFileIds.length);

    // Save newly uploaded files to local storage
    const savedNewFiles: StoredFile[] = [];
    for (const file of newFiles) {
      if (file instanceof File && file.size > 0) {
        const fileData = await saveFileLocally(file);
        savedNewFiles.push(fileData);
      }
    }

    // Parse and validate external links
    const parsedLinks: { url: string; title: string }[] = [];
    for (const item of rawLinks) {
      let rawUrl = item;
      let linkTitle = item;
      try {
        const parsed = JSON.parse(item);
        rawUrl = typeof parsed?.url === "string" ? parsed.url : "";
        linkTitle = typeof parsed?.title === "string" && parsed.title.trim() ? parsed.title.trim() : rawUrl;
      } catch {
        // Plain string link
      }

      const safeUrl = normalizeSafeExternalUrl(rawUrl);
      if (!safeUrl) {
        return NextResponse.json(
          { error: "All external links must use a valid http:// or https:// URL." },
          { status: 400 },
        );
      }

      parsedLinks.push({ url: safeUrl, title: linkTitle || safeUrl });
    }

    const safeBrowsingCheck = await verifyExternalUrlsWithSafeBrowsing(
      parsedLinks.map((l) => l.url),
    );
    if (!safeBrowsingCheck.ok) {
      return NextResponse.json(
        { error: safeBrowsingCheck.error },
        { status: safeBrowsingCheck.status },
      );
    }

    await db.$transaction(async (tx: Prisma.TransactionClient) => {
      // 1. Update title & folder
      if (existingResource.folder_id) {
        await tx.folders.update({
          where: { folder_id: existingResource.folder_id },
          data: { name: title },
        });
      }

      // 2. Sync Tags
      await tx.resource_tags.deleteMany({
        where: { resource_id: id },
      });

      const tagConnections = await Promise.all(
        uniqueTagNames.map(async (tagName) => {
          const tag = await tx.tags.upsert({
            where: { name: tagName },
            update: {},
            create: { name: tagName },
          });
          return tag.tag_id;
        })
      );

      if (tagConnections.length > 0) {
        await tx.resource_tags.createMany({
          data: tagConnections.map((tagId) => ({
            resource_id: id,
            tag_id: tagId,
          })),
        });
      }

      // 3. Sync External Links
      await tx.external_links.deleteMany({
        where: { resource_id: id },
      });

      if (parsedLinks.length > 0) {
        await tx.external_links.createMany({
          data: parsedLinks.map((link) => ({
            resource_id: id,
            url: link.url,
            title: link.title || link.url,
          })),
        });
      }

      // 4. Sync Files
      await tx.resource_files.deleteMany({
        where: {
          resource_id: id,
          file_id: { notIn: existingFileIds },
        },
      });

      if (savedNewFiles.length > 0) {
        await tx.resource_files.createMany({
          data: savedNewFiles.map((file) => ({
            resource_id: id,
            file_name: file.fileName,
            file_type:
              file.fileName.split(".").pop()?.toLowerCase() || file.fileType,
            file_size: file.fileSize,
            storage_key: file.storageKey,
          })),
        });
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof FileValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Failed to update resource:", error);
    return NextResponse.json(
      { error: "Failed to update resource." },
      { status: 500 },
    );
  }
}

