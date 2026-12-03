import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db, runTransactionWithRetry } from "@/lib/db";
import { buildResourceOrderBy, buildResourceSearchWhere } from "@/lib/queries";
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
import { getFriendlyFileType } from "@/lib/utils";
import {
  getFormFiles,
  getFormString,
  getFormStrings,
  MAX_LINKS_PER_RESOURCE,
  MAX_TITLE_LENGTH,
  MAX_URL_LENGTH,
  parsePaginationParams,
  parseResourceSearchParams,
  readMultipartFormData,
  validateSubmittedTags,
} from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const session = await auth();
    const uploadedBy = session?.user?.id;

    if (!uploadedBy) {
      return NextResponse.json(
        {
          error: "Unauthorised. Please sign in to upload resources.",
        },
        {
          status: 401,
        },
      );
    }

    const rate = checkRateLimit(`upload:${uploadedBy}`, 10, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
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
    const links = getFormStrings(formData, "links");
    const uploadedFileTokens = getFormStrings(formData, "uploadedFileTokens");
    const rawFiles = formData.getAll("files");
    const hasEmptyFile = rawFiles.some(
      (item) => item instanceof File && item.size === 0,
    );
    const cleanupUploadedTokens = () =>
      deleteStoredFiles(
        extractOwnedStorageKeysFromTokens(uploadedFileTokens, uploadedBy),
      );
    const failCreate = async (
      payload: Record<string, unknown>,
      status: number,
    ) => {
      await cleanupUploadedTokens();
      return NextResponse.json(payload, { status });
    };

    if (hasEmptyFile) {
      return failCreate(
        { error: "Empty (0-byte) files cannot be uploaded." },
        400,
      );
    }

    const files = getFormFiles(formData, "files");

    if (!title || title.length > MAX_TITLE_LENGTH) {
      return failCreate(
        {
          error: `Title is required and must be at most ${MAX_TITLE_LENGTH} characters.`,
        },
        400,
      );
    }

    const tagValidation = validateSubmittedTags(rawTagNames);
    if (!tagValidation.ok) {
      return failCreate({ error: tagValidation.error }, 400);
    }
    const uniqueTagNames = tagValidation.tags;

    const normalizedLinkSet = new Set<string>();
    for (const rawLink of links) {
      const trimmedLink = rawLink.trim();
      if (!trimmedLink) continue;
      if (trimmedLink.length > MAX_URL_LENGTH) {
        return failCreate(
          {
            error: `External link URLs must be at most ${MAX_URL_LENGTH} characters.`,
          },
          400,
        );
      }
      const safeUrl = normalizeSafeExternalUrl(trimmedLink);
      if (!safeUrl) {
        return failCreate(
          {
            error:
              "All external links must use a valid http:// or https:// URL.",
          },
          400,
        );
      }
      if (!normalizedLinkSet.has(safeUrl)) {
        if (normalizedLinkSet.size >= MAX_LINKS_PER_RESOURCE) {
          return failCreate(
            {
              error: `You can attach at most ${MAX_LINKS_PER_RESOURCE} external links per resource.`,
            },
            400,
          );
        }
        normalizedLinkSet.add(safeUrl);
      }
    }
    const normalizedLinks = Array.from(normalizedLinkSet);

    if (
      files.length === 0 &&
      uploadedFileTokens.length === 0 &&
      normalizedLinks.length === 0
    ) {
      return failCreate(
        {
          error: "At least one non-empty file or valid link is required.",
        },
        400,
      );
    }

    const savedFiles: StoredFile[] = [];
    let newResource: { resource_id: string };

    try {
      const safeBrowsingCheck = await verifyExternalUrlsDetailed(
        normalizedLinks,
        { allowUnverifiedOnOutage: true },
      );
      if (!safeBrowsingCheck.ok) {
        await cleanupUploadedTokens();
        return NextResponse.json(
          { error: safeBrowsingCheck.error },
          { status: safeBrowsingCheck.status },
        );
      }

      validateUploadBatch(files);

      const uploader = await db.users.findUnique({
        where: { user_id: uploadedBy },
        select: { user_id: true },
      });
      if (!uploader) {
        await cleanupUploadedTokens();
        return NextResponse.json(
          {
            error:
              "Your account session is no longer valid. Please sign in again.",
          },
          { status: 401 },
        );
      }

      const multipartBytes = files.reduce((sum, file) => sum + file.size, 0);
      const verifiedDirectFiles = await verifyDirectUploadedFiles(
        uploadedFileTokens,
        uploadedBy,
        files.length,
        multipartBytes,
      );
      savedFiles.push(...verifiedDirectFiles);

      for (const file of files) {
        if (file instanceof File && file.size > 0) {
          const fileData = await storeUploadedFile(file);
          savedFiles.push(fileData);
        }
      }

      newResource = await runTransactionWithRetry(
        async (tx: Prisma.TransactionClient) => {
          const folder = await tx.folders.create({
            data: {
              name: title.trim(),
            },
          });

          const tagConnections = await resolveTagIds(tx, uniqueTagNames);

          const resourceId = randomUUID();
          await tx.resources.create({
            data: {
              resource_id: resourceId,
              title: title.trim(),
              folder_id: folder.folder_id,
              uploaded_by: uploadedBy,
            },
          });

          if (savedFiles.length > 0) {
            await tx.resource_files.createMany({
              data: savedFiles.map((file) => ({
                resource_id: resourceId,
                file_name: file.fileName,
                file_type:
                  file.fileName.split(".").pop()?.toLowerCase() ||
                  file.fileType,
                file_size: file.fileSize,
                storage_key: file.storageKey,
              })),
            });
          }

          if (tagConnections.length > 0) {
            await tx.resource_tags.createMany({
              data: tagConnections.map((tagId) => ({
                resource_id: resourceId,
                tag_id: tagId,
              })),
            });
          }

          if (normalizedLinks.length > 0) {
            await tx.external_links.createMany({
              data: normalizedLinks.map((link) => ({
                resource_id: resourceId,
                url: link,
                verification_status: safeBrowsingCheck.verificationStatus,
                verified_at: safeBrowsingCheck.verifiedAt,
              })),
            });
          }

          return { resource_id: resourceId };
        },
      );
    } catch (error) {
      await deleteStoredFiles([
        ...savedFiles.map((file) => file.storageKey),
        ...extractOwnedStorageKeysFromTokens(uploadedFileTokens, uploadedBy),
      ]);
      throw error;
    }

    const serializedResource = JSON.parse(
      JSON.stringify(newResource, (_, v) =>
        typeof v === "bigint" ? v.toString() : v,
      ),
    );

    return NextResponse.json(
      {
        success: true,
        data: serializedResource,
      },
      {
        status: 201,
      },
    );
  } catch (error) {
    if (error instanceof FileValidationError) {
      return NextResponse.json(
        {
          error: error.message,
        },
        {
          status: 400,
        },
      );
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return NextResponse.json(
        {
          error:
            "Your account session is no longer valid. Please sign in again.",
        },
        {
          status: 401,
        },
      );
    }

    console.error("Resource upload error:", error);

    return NextResponse.json(
      {
        error: "Failed to process resource creation.",
      },
      {
        status: 500,
      },
    );
  }
}

export async function GET(request: Request) {
  try {
    const session = await auth();
    const currentUserId = session?.user?.id;

    if (!currentUserId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rate = checkRateLimit(`list:${currentUserId}`, 120, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const { limit, offset } = parsePaginationParams(request);
    const searchCheck = parseResourceSearchParams(request);
    if (!searchCheck.ok) {
      return NextResponse.json({ error: searchCheck.error }, { status: 400 });
    }

    const where = buildResourceSearchWhere(searchCheck.filters, currentUserId);
    const orderBy = buildResourceOrderBy(searchCheck.filters.sort);

    const resources = await db.resources.findMany({
      where,
      take: limit,
      skip: offset,
      select: {
        resource_id: true,
        title: true,
        uploaded_by: true,
        created_at: true,
        folders: { select: { name: true } },
        users: {
          select: {
            name: true,
            avatar_url: true,
          },
        },
        resource_files: {
          select: {
            file_type: true,
            file_name: true,
          },
        },
        _count: {
          select: {
            external_links: true,
          },
        },
        resource_tags: {
          select: {
            tags: { select: { name: true } },
          },
        },
        saved_resources: {
          where: {
            user_id: currentUserId,
          },
          select: { user_id: true },
        },
      },
      orderBy,
    });

    const canModerate = isModeratorEmail(session?.user?.email);

    const formattedResources = resources.map((resource) => {
      const fileTypes = resource.resource_files.map((file) =>
        getFriendlyFileType(file.file_type || "", file.file_name),
      );
      if (fileTypes.length === 0 && resource._count.external_links > 0) {
        fileTypes.push("link");
      }
      const isOwner = resource.uploaded_by === currentUserId;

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
        isOwner,
        canDelete: isOwner || canModerate,

        createdAt: resource.created_at,
      };
    });

    return NextResponse.json(formattedResources);
  } catch (error) {
    console.error("Failed to fetch resources:", error);

    return NextResponse.json(
      {
        error: "Failed to fetch resources.",
      },
      {
        status: 500,
      },
    );
  }
}
