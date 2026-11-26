/**
 * Server-only DB query helpers.
 * Import these in Server Components (page.tsx) where you have direct DB access
 * and auth() works correctly. Never import from client components.
 */

import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getFriendlyFileType, toResourceFileType } from "@/lib/utils";
import type { ResourceDetail, ResourceSummary } from "@/types/resource";

// ---------------------------------------------------------------------------
// Shared formatter
// ---------------------------------------------------------------------------

type DbResourceRow = {
  resource_id: string;
  title?: string | null;
  created_at: Date | null;
  folders: { name: string } | null;
  users: { name: string; avatar_url: string | null };
  resource_files: { file_type: string | null; file_name: string }[];
  external_links: unknown[];
  resource_tags: { tags: { name: string } }[];
  saved_resources?: { user_id: string; resource_id: string }[];
};

function formatResource(
  resource: DbResourceRow,
  currentUserId?: string,
): ResourceSummary {
  return {
    id: resource.resource_id,
    title: resource.title || resource.folders?.name || "Untitled resource",
    author: resource.users.name,
    fileTypes: resource.resource_files.map((f) =>
      getFriendlyFileType(f.file_type ?? "", f.file_name),
    ) as ResourceSummary["fileTypes"],
    tags: resource.resource_tags.map((rt) => rt.tags.name),
    savedByCurrentUser: currentUserId
      ? Boolean(resource.saved_resources?.length)
      : false,
  };
}

// ---------------------------------------------------------------------------
// fetchAllResourcesFromDB
// Used by the Browse page — includes per-user savedByCurrentUser flag.
// ---------------------------------------------------------------------------

export async function fetchAllResourcesFromDB(): Promise<ResourceSummary[]> {
  const session = await auth();
  const currentUserId = session?.user?.id;

  const resources = await db.resources.findMany({
    include: {
      folders: true,
      users: { select: { name: true, avatar_url: true } },
      resource_files: true,
      external_links: true,
      resource_tags: { include: { tags: true } },
      saved_resources: currentUserId
        ? { where: { user_id: currentUserId } }
        : false,
    },
    orderBy: { created_at: "desc" },
  });

  return resources.map((r) => formatResource(r, currentUserId));
}

// ---------------------------------------------------------------------------
// fetchSavedResourcesFromDB
// Used by the Home page — only resources the current user has saved.
// ---------------------------------------------------------------------------

export async function fetchSavedResourcesFromDB(): Promise<ResourceSummary[]> {
  const session = await auth();
  const currentUserId = session?.user?.id;

  if (!currentUserId) return [];

  const rows = await db.saved_resources.findMany({
    where: { user_id: currentUserId },
    orderBy: { saved_at: "desc" },
    include: {
      resources: {
        include: {
          folders: true,
          users: { select: { name: true, avatar_url: true } },
          resource_files: true,
          external_links: true,
          resource_tags: { include: { tags: true } },
        },
      },
    },
  });

  return rows.map(({ resources: r }) =>
    formatResource(
      {
        resource_id: r.resource_id,
        title: r.title,
        created_at: r.created_at,
        folders: r.folders,
        users: r.users,
        resource_files: r.resource_files,
        external_links: r.external_links,
        resource_tags: r.resource_tags,
        saved_resources: [
          { user_id: currentUserId, resource_id: r.resource_id },
        ],
      },
      currentUserId,
    ),
  );
}

export async function fetchRecentlyViewedResourcesFromDB(): Promise<
  ResourceSummary[]
> {
  const session = await auth();
  const currentUserId = session?.user?.id;

  if (!currentUserId) return [];

  const rows = await db.recently_viewed.findMany({
    where: { user_id: currentUserId },
    orderBy: { viewed_at: "desc" },
    include: {
      resources: {
        include: {
          folders: true,
          users: { select: { name: true, avatar_url: true } },
          resource_files: true,
          external_links: true,
          resource_tags: { include: { tags: true } },
          saved_resources: { where: { user_id: currentUserId } },
        },
      },
    },
  });

  return rows.map(({ resources: r }) =>
    formatResource(
      {
        resource_id: r.resource_id,
        title: r.title,
        created_at: r.created_at,
        folders: r.folders,
        users: r.users,
        resource_files: r.resource_files,
        external_links: r.external_links,
        resource_tags: r.resource_tags,
        saved_resources: r.saved_resources,
      },
      currentUserId,
    ),
  );
}

export async function recordRecentView(
  userId: string,
  resourceId: string,
): Promise<void> {
  try {
    await db.recently_viewed.upsert({
      where: {
        user_id_resource_id: {
          user_id: userId,
          resource_id: resourceId,
        },
      },
      update: {
        viewed_at: new Date(),
      },
      create: {
        user_id: userId,
        resource_id: resourceId,
        viewed_at: new Date(),
      },
    });
  } catch (error) {
    console.error("Error recording recent view:", error);
  }
}

export async function fetchUploadedResources(): Promise<ResourceSummary[]> {
  const session = await auth();
  const currentUserId = session?.user?.id;

  if (!currentUserId) return [];

  const rows = await db.resources.findMany({
    where: { uploaded_by: currentUserId },
    orderBy: { created_at: "desc" },
    include: {
      folders: true,
      users: { select: { name: true, avatar_url: true } },
      resource_files: true,
      external_links: true,
      resource_tags: { include: { tags: true } },
      saved_resources: { where: { user_id: currentUserId } },
    },
  });

  return rows.map((r) =>
    formatResource(
      {
        resource_id: r.resource_id,
        title: r.title,
        created_at: r.created_at,
        folders: r.folders,
        users: r.users,
        resource_files: r.resource_files,
        external_links: r.external_links,
        resource_tags: r.resource_tags,
        saved_resources: r.saved_resources,
      },
      currentUserId,
    ),
  );
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchResourceByIdFromDB(
  id: string,
  currentUserId?: string,
): Promise<ResourceDetail | null> {
  if (!UUID_REGEX.test(id)) {
    return null;
  }

  const resolvedUserId = currentUserId ?? (await auth())?.user?.id;

  const resource = await db.resources.findUnique({
    where: { resource_id: id },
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
      saved_resources: resolvedUserId
        ? {
          where: {
            user_id: resolvedUserId,
          },
        }
        : false,
    },
  });

  if (!resource) {
    return null;
  }

  return {
    id: resource.resource_id,
    title: resource.title || resource.folders?.name || "Untitled resource",
    uploader: {
      id: resource.uploaded_by ?? undefined,
      name: resource.users.name,
      avatarUrl: resource.users.avatar_url ?? undefined,
    },
    uploaderId: resource.uploaded_by ?? undefined,
    author: resource.users.name,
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
}
