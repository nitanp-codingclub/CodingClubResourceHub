import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db, runTransactionWithRetry } from "@/lib/db";
import { upsertRecentViewStrict } from "@/lib/queries";
import {
  checkRateLimit,
  isModeratorEmail,
  rateLimitResponse,
} from "@/lib/rateLimit";
import {
  deleteStoredFiles,
  extractOwnedStorageKeysFromTokens,
  FileValidationError,
  type StoredFile,
  storeUploadedFile,
  validateUploadBatch,
  verifyDirectUploadedFiles,
} from "@/lib/storage";
import { resolveTagIds } from "@/lib/tags";
import { normalizeSafeExternalUrl } from "@/lib/url";
import { verifyExternalUrlsDetailed } from "@/lib/urlSafety";
import { getFriendlyFileType, toResourceFileType } from "@/lib/utils";
import {
  getFormFiles,
  getFormString,
  getFormStrings,
  isValidUuid,
  MAX_LINK_TITLE_LENGTH,
  MAX_LINKS_PER_RESOURCE,
  MAX_TITLE_LENGTH,
  MAX_URL_LENGTH,
  readMultipartFormData,
  validateSubmittedTags,
} from "@/lib/validation";

class ResourceNotFoundError extends Error {
  constructor(message = "Resource not found.") {
    super(message);
    this.name = "ResourceNotFoundError";
  }
}

class ResourceForbiddenError extends Error {
  constructor(
    message = "Forbidden. You are not authorised to edit this resource.",
  ) {
    super(message);
    this.name = "ResourceForbiddenError";
  }
}

class ResourceConflictError extends Error {
  constructor(
    message = "This resource was modified concurrently. Please refresh and try again.",
  ) {
    super(message);
    this.name = "ResourceConflictError";
  }
}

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

    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid resource ID." },
        { status: 400 },
      );
    }

    const rate = checkRateLimit(`detail:${currentUserId}`, 120, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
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
      try {
        await upsertRecentViewStrict(currentUserId, id);
      } catch (recentError) {
        if (
          recentError instanceof Prisma.PrismaClientKnownRequestError &&
          recentError.code === "P2003"
        ) {
          return NextResponse.json(
            { error: "Resource not found" },
            { status: 404 },
          );
        }
        throw recentError;
      }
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
        url: `/api/files/${file.file_id}`,
      })),
      links: resource.external_links.map((link) => ({
        id: link.link_id,
        url: link.url,
        title: link.title ?? link.url,
        verificationStatus: link.verification_status,
      })),
      savedByCurrentUser: Boolean(resource.saved_resources?.length),
      createdAt: resource.created_at?.toISOString(),
      updatedAt: resource.updated_at?.toISOString(),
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

    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid resource ID." },
        { status: 400 },
      );
    }

    const rate = checkRateLimit(`edit:${userId}`, 20, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const existingResource = await db.resources.findUnique({
      where: { resource_id: id },
      select: { resource_id: true, uploaded_by: true },
    });

    if (!existingResource) {
      return NextResponse.json(
        { error: "Resource not found." },
        { status: 404 },
      );
    }

    if (
      existingResource.uploaded_by !== userId &&
      !isModeratorEmail(session?.user?.email)
    ) {
      return NextResponse.json(
        { error: "Forbidden. You are not authorised to edit this resource." },
        { status: 403 },
      );
    }

    const formData = await readMultipartFormData(request);
    if (!formData) {
      return NextResponse.json(
        { error: "Request must be valid multipart/form-data." },
        { status: 400 },
      );
    }
    const title = getFormString(formData, "title");
    const rawTagNames = getFormStrings(formData, "tags");
    const rawLinks = getFormStrings(formData, "links");
    const existingFileIds = getFormStrings(formData, "existingFileIds");
    const uploadedFileTokens = getFormStrings(formData, "uploadedFileTokens");
    const cleanupUploadedTokens = () =>
      deleteStoredFiles(
        extractOwnedStorageKeysFromTokens(uploadedFileTokens, userId),
      );
    const failPatch = async (
      payload: Record<string, unknown>,
      status: number,
    ) => {
      await cleanupUploadedTokens();
      return NextResponse.json(payload, { status });
    };

    const hasExpectedUpdatedAt = formData.has("expectedUpdatedAt");
    const rawExpectedUpdatedAt = getFormString(formData, "expectedUpdatedAt");
    let expectedUpdatedAtMs: number | null = null;
    if (hasExpectedUpdatedAt) {
      if (!rawExpectedUpdatedAt) {
        return failPatch({ error: "Invalid resource version timestamp." }, 400);
      }
      const parsedTime = Date.parse(rawExpectedUpdatedAt);
      if (Number.isNaN(parsedTime)) {
        return failPatch({ error: "Invalid resource version timestamp." }, 400);
      }
      expectedUpdatedAtMs = parsedTime;
    }
    const rawNewFiles = formData.getAll("newFiles");
    if (rawNewFiles.some((item) => item instanceof File && item.size === 0)) {
      return failPatch(
        { error: "Empty (0-byte) files cannot be uploaded." },
        400,
      );
    }
    const newFiles = getFormFiles(formData, "newFiles");

    if (!title || title.length > MAX_TITLE_LENGTH) {
      return failPatch(
        {
          error: `Title is required and must be at most ${MAX_TITLE_LENGTH} characters.`,
        },
        400,
      );
    }

    if (!existingFileIds.every(isValidUuid)) {
      return failPatch(
        { error: "One or more existing file IDs are invalid." },
        400,
      );
    }

    const uniqueExistingFileIds = Array.from(new Set(existingFileIds));
    const initialResourceFiles = await db.resource_files.findMany({
      where: { resource_id: id },
      select: { file_id: true, file_size: true },
    });
    const initialFileById = new Map(
      initialResourceFiles.map((file) => [file.file_id, file]),
    );
    const keptFiles = uniqueExistingFileIds
      .map((fileId) => initialFileById.get(fileId))
      .filter((file): file is { file_id: string; file_size: bigint | null } =>
        Boolean(file),
      );
    const keptFilesCount = keptFiles.length;

    if (keptFilesCount !== uniqueExistingFileIds.length) {
      return failPatch(
        {
          error:
            "One or more existing file IDs do not belong to this resource.",
        },
        400,
      );
    }

    const keptBytes = keptFiles.reduce(
      (sum, file) => sum + Number(file.file_size ?? 0),
      0,
    );

    const tagValidation = validateSubmittedTags(rawTagNames);
    if (!tagValidation.ok) {
      return failPatch({ error: tagValidation.error }, 400);
    }
    const uniqueTagNames = tagValidation.tags;

    try {
      validateUploadBatch(newFiles, keptFilesCount, keptBytes);
    } catch (validationError) {
      await cleanupUploadedTokens();
      throw validationError;
    }

    // Parse and validate external links
    const parsedLinksByUrl = new Map<string, { url: string; title: string }>();
    for (const item of rawLinks) {
      let rawUrl = item;
      let explicitTitle: string | null = null;
      try {
        const parsed = JSON.parse(item);
        rawUrl = typeof parsed?.url === "string" ? parsed.url : "";
        explicitTitle =
          typeof parsed?.title === "string" && parsed.title.trim()
            ? parsed.title.trim()
            : null;
      } catch {
        // Plain string link
      }

      const trimmedUrl = rawUrl.trim();
      if (!trimmedUrl) continue;

      if (trimmedUrl.length > MAX_URL_LENGTH) {
        return failPatch(
          {
            error: `External link URLs must be at most ${MAX_URL_LENGTH} characters.`,
          },
          400,
        );
      }

      const safeUrl = normalizeSafeExternalUrl(trimmedUrl);
      if (!safeUrl) {
        return failPatch(
          {
            error:
              "All external links must use a valid http:// or https:// URL.",
          },
          400,
        );
      }

      const isCustomTitle =
        explicitTitle !== null &&
        explicitTitle !== trimmedUrl &&
        explicitTitle !== safeUrl;

      if (
        isCustomTitle &&
        explicitTitle &&
        explicitTitle.length > MAX_LINK_TITLE_LENGTH
      ) {
        return failPatch(
          {
            error: `External link titles must be at most ${MAX_LINK_TITLE_LENGTH} characters.`,
          },
          400,
        );
      }

      const linkTitle =
        isCustomTitle && explicitTitle ? explicitTitle : safeUrl;

      if (!parsedLinksByUrl.has(safeUrl)) {
        if (parsedLinksByUrl.size >= MAX_LINKS_PER_RESOURCE) {
          return failPatch(
            {
              error: `You can attach at most ${MAX_LINKS_PER_RESOURCE} external links per resource.`,
            },
            400,
          );
        }
        parsedLinksByUrl.set(safeUrl, { url: safeUrl, title: linkTitle });
      }
    }
    const parsedLinks = Array.from(parsedLinksByUrl.values());

    if (
      keptFilesCount + newFiles.length + uploadedFileTokens.length === 0 &&
      parsedLinks.length === 0
    ) {
      return failPatch(
        {
          error: "At least one non-empty file or valid link is required.",
        },
        400,
      );
    }

    const safeBrowsingCheck = await verifyExternalUrlsDetailed(
      parsedLinks.map((l) => l.url),
      { allowUnverifiedOnOutage: true },
    );
    if (!safeBrowsingCheck.ok) {
      await cleanupUploadedTokens();
      return NextResponse.json(
        { error: safeBrowsingCheck.error },
        { status: safeBrowsingCheck.status },
      );
    }

    const savedNewFiles: StoredFile[] = [];
    let transactionResult: {
      removedStorageKeys: string[];
      updatedAt: string;
      files: {
        id: string;
        name: string;
        size: number;
        type: ReturnType<typeof toResourceFileType>;
        url: string;
      }[];
      links: {
        id: string;
        title: string;
        url: string;
      }[];
    };

    try {
      const multipartBytes = newFiles.reduce((sum, f) => sum + f.size, 0);
      const verifiedDirectFiles = await verifyDirectUploadedFiles(
        uploadedFileTokens,
        userId,
        keptFilesCount + newFiles.length,
        keptBytes + multipartBytes,
      );
      savedNewFiles.push(...verifiedDirectFiles);

      for (const file of newFiles) {
        if (file instanceof File && file.size > 0) {
          const fileData = await storeUploadedFile(file);
          savedNewFiles.push(fileData);
        }
      }

      transactionResult = await runTransactionWithRetry(
        async (tx: Prisma.TransactionClient) => {
          // Lock the resource row so concurrent PATCH/DELETE requests serialize cleanly.
          const lockedRows = await tx.$queryRaw<
            Array<{
              resource_id: string;
              uploaded_by: string;
              folder_id: string | null;
              updated_at: Date | null;
            }>
          >`
            SELECT resource_id, uploaded_by, folder_id, updated_at
            FROM resources
            WHERE resource_id = CAST(${id} AS uuid)
            FOR UPDATE
          `;
          const lockedResource = lockedRows[0];
          if (!lockedResource) {
            throw new ResourceNotFoundError();
          }
          if (
            lockedResource.uploaded_by !== userId &&
            !isModeratorEmail(session?.user?.email)
          ) {
            throw new ResourceForbiddenError();
          }

          if (expectedUpdatedAtMs !== null) {
            const currentUpdatedAtMs =
              lockedResource.updated_at?.getTime() ?? null;
            if (
              currentUpdatedAtMs === null ||
              currentUpdatedAtMs !== expectedUpdatedAtMs
            ) {
              throw new ResourceConflictError();
            }
          }

          const currentFiles = await tx.resource_files.findMany({
            where: { resource_id: id },
            select: { file_id: true, file_size: true, storage_key: true },
          });
          const hasSameFileSet =
            currentFiles.length === initialFileById.size &&
            currentFiles.every((file) => initialFileById.has(file.file_id));
          if (!hasSameFileSet) {
            throw new ResourceConflictError();
          }

          const nowMs = Date.now();
          const prevUpdatedAtMs = lockedResource.updated_at?.getTime() ?? 0;
          const nextUpdatedAt = new Date(
            nowMs > prevUpdatedAtMs ? nowMs : prevUpdatedAtMs + 1,
          );

          // 1. Update resource title, updated_at, and linked folder
          await tx.resources.update({
            where: { resource_id: id },
            data: {
              title,
              updated_at: nextUpdatedAt,
            },
          });

          if (lockedResource.folder_id) {
            await tx.folders.updateMany({
              where: { folder_id: lockedResource.folder_id },
              data: { name: title },
            });
          }

          // 2. Sync Tags
          await tx.resource_tags.deleteMany({
            where: { resource_id: id },
          });

          const tagConnections = await resolveTagIds(tx, uniqueTagNames);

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
                verification_status: safeBrowsingCheck.verificationStatus,
                verified_at: safeBrowsingCheck.verifiedAt,
              })),
            });
          }

          // 4. Sync Files
          const keptFileIdSet = new Set(uniqueExistingFileIds);
          const filesToRemove = currentFiles.filter(
            (file) => !keptFileIdSet.has(file.file_id),
          );

          if (filesToRemove.length > 0) {
            await tx.resource_files.deleteMany({
              where: {
                resource_id: id,
                file_id: { in: filesToRemove.map((file) => file.file_id) },
              },
            });
          }

          const remainingExistingFiles = currentFiles.filter((file) =>
            keptFileIdSet.has(file.file_id),
          );
          const remainingExistingCount = remainingExistingFiles.length;
          const remainingExistingBytes = remainingExistingFiles.reduce(
            (sum, file) => sum + Number(file.file_size ?? 0),
            0,
          );
          if (
            remainingExistingCount + savedNewFiles.length === 0 &&
            parsedLinks.length === 0
          ) {
            throw new FileValidationError(
              "At least one non-empty file or valid link is required.",
            );
          }
          validateUploadBatch(
            newFiles,
            remainingExistingCount,
            remainingExistingBytes,
          );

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

          const updatedFiles = await tx.resource_files.findMany({
            where: { resource_id: id },
          });
          const updatedLinks = await tx.external_links.findMany({
            where: { resource_id: id },
          });

          const removedKeys = filesToRemove.map((file) => file.storage_key);
          const stillReferenced =
            removedKeys.length > 0
              ? await tx.resource_files.findMany({
                  where: { storage_key: { in: removedKeys } },
                  select: { storage_key: true },
                })
              : [];
          const referencedSet = new Set(
            stillReferenced.map((file) => file.storage_key),
          );

          return {
            removedStorageKeys: removedKeys.filter(
              (key) => !referencedSet.has(key),
            ),
            updatedAt: nextUpdatedAt.toISOString(),
            files: updatedFiles.map((file) => ({
              id: file.file_id,
              name: file.file_name,
              size: Number(file.file_size ?? 0),
              type: toResourceFileType(
                getFriendlyFileType(file.file_type || "", file.file_name),
              ),
              url: `/api/files/${file.file_id}`,
            })),
            links: updatedLinks.map((link) => ({
              id: link.link_id,
              title: link.title ?? link.url,
              url: link.url,
              verificationStatus: link.verification_status,
            })),
          };
        },
      );
    } catch (txError) {
      // Roll back newly stored files if saving or the DB transaction fails.
      await deleteStoredFiles([
        ...savedNewFiles.map((file) => file.storageKey),
        ...extractOwnedStorageKeysFromTokens(uploadedFileTokens, userId),
      ]);
      throw txError;
    }

    // Remove deleted files from storage only after the DB transaction commits.
    await deleteStoredFiles(transactionResult.removedStorageKeys);

    return NextResponse.json({
      success: true,
      data: {
        title,
        tags: uniqueTagNames,
        updatedAt: transactionResult.updatedAt,
        files: transactionResult.files,
        links: transactionResult.links,
      },
    });
  } catch (error) {
    if (error instanceof FileValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof ResourceForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof ResourceConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (
      error instanceof ResourceNotFoundError ||
      (error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025")
    ) {
      return NextResponse.json(
        { error: "Resource not found." },
        { status: 404 },
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return NextResponse.json(
        {
          error:
            "The resource or a referenced tag was modified concurrently. Please try again.",
        },
        { status: 409 },
      );
    }
    console.error("Failed to update resource:", error);
    return NextResponse.json(
      { error: "Failed to update resource." },
      { status: 500 },
    );
  }
}

export async function DELETE(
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
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorised. Please sign in to delete resources." },
        { status: 401 },
      );
    }

    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid resource ID." },
        { status: 400 },
      );
    }

    const rate = checkRateLimit(`delete:${userId}`, 20, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const existingResource = await db.resources.findUnique({
      where: { resource_id: id },
      select: { resource_id: true, uploaded_by: true },
    });

    if (!existingResource) {
      return NextResponse.json(
        { error: "Resource not found." },
        { status: 404 },
      );
    }

    if (
      existingResource.uploaded_by !== userId &&
      !isModeratorEmail(session?.user?.email)
    ) {
      return NextResponse.json(
        { error: "Forbidden. You are not authorised to delete this resource." },
        { status: 403 },
      );
    }

    const keysToDelete = await runTransactionWithRetry(
      async (tx: Prisma.TransactionClient) => {
        const lockedRows = await tx.$queryRaw<
          Array<{
            resource_id: string;
            uploaded_by: string;
            folder_id: string | null;
          }>
        >`
          SELECT resource_id, uploaded_by, folder_id
          FROM resources
          WHERE resource_id = CAST(${id} AS uuid)
          FOR UPDATE
        `;
        const lockedResource = lockedRows[0];
        if (!lockedResource) {
          throw new ResourceNotFoundError();
        }
        if (
          lockedResource.uploaded_by !== userId &&
          !isModeratorEmail(session?.user?.email)
        ) {
          throw new ResourceForbiddenError(
            "Forbidden. You are not authorised to delete this resource.",
          );
        }

        const currentFiles = await tx.resource_files.findMany({
          where: { resource_id: id },
          select: { storage_key: true },
        });
        const storageKeys = currentFiles.map((file) => file.storage_key);

        await tx.resources.delete({
          where: { resource_id: id },
        });

        if (lockedResource.folder_id) {
          await tx.folders.deleteMany({
            where: {
              folder_id: lockedResource.folder_id,
              resources: { none: {} },
            },
          });
        }

        if (storageKeys.length === 0) {
          return [];
        }

        // Only unlink files that are not still referenced by any other resource.
        const stillReferenced = await tx.resource_files.findMany({
          where: { storage_key: { in: storageKeys } },
          select: { storage_key: true },
        });
        const referencedSet = new Set(
          stillReferenced.map((file) => file.storage_key),
        );
        return storageKeys.filter((key) => !referencedSet.has(key));
      },
    );

    await deleteStoredFiles(keysToDelete);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof ResourceForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (
      error instanceof ResourceNotFoundError ||
      (error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025")
    ) {
      return NextResponse.json(
        { error: "Resource not found." },
        { status: 404 },
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return NextResponse.json(
        {
          error:
            "The resource or a referenced tag was modified concurrently. Please try again.",
        },
        { status: 409 },
      );
    }
    console.error("Failed to delete resource:", error);
    return NextResponse.json(
      { error: "Failed to delete resource." },
      { status: 500 },
    );
  }
}
