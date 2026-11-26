import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  deleteLocalFiles,
  type StoredFile,
  saveFileLocally,
} from "@/lib/storage";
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
      new Set(rawTagNames.map((t) => t.trim().toLowerCase())),
    ).filter(Boolean);

    // Parse external links
    const parsedLinks = rawLinks.map((item) => {
      try {
        return JSON.parse(item);
      } catch {
        return { url: item, title: item };
      }
    });

    const savedNewFiles: StoredFile[] = [];
    let removedStorageKeys: string[] = [];

    try {
      // Save newly uploaded files to local storage
      for (const file of newFiles) {
        if (file instanceof File && file.size > 0) {
          const fileData = await saveFileLocally(file);
          savedNewFiles.push(fileData);
        }
      }

      removedStorageKeys = await db.$transaction(
        async (tx: Prisma.TransactionClient) => {
          // 1. Update resource title, updated_at, and linked folder
          await tx.resources.update({
            where: { resource_id: id },
            data: {
              title,
              updated_at: new Date(),
            },
          });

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
            }),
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
          const filesToRemove = await tx.resource_files.findMany({
            where: {
              resource_id: id,
              file_id: { notIn: existingFileIds },
            },
            select: { file_id: true, storage_key: true },
          });

          if (filesToRemove.length > 0) {
            await tx.resource_files.deleteMany({
              where: {
                resource_id: id,
                file_id: { in: filesToRemove.map((file) => file.file_id) },
              },
            });
          }

          if (savedNewFiles.length > 0) {
            await tx.resource_files.createMany({
              data: savedNewFiles.map((file) => ({
                resource_id: id,
                file_name: file.fileName,
                file_type:
                  file.fileName.split(".").pop()?.toLowerCase() ||
                  file.fileType,
                file_size: file.fileSize,
                storage_key: file.storageKey,
              })),
            });
          }

          return filesToRemove.map((file) => file.storage_key);
        },
      );
    } catch (txError) {
      // Roll back newly written disk files if saving or the DB transaction fails.
      await deleteLocalFiles(savedNewFiles.map((file) => file.storageKey));
      throw txError;
    }

    // Remove deleted files from disk only after the DB transaction commits.
    await deleteLocalFiles(removedStorageKeys);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to update resource:", error);
    return NextResponse.json(
      { error: "Failed to update resource." },
      { status: 500 },
    );
  }
}
