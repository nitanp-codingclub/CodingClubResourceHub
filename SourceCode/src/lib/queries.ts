/**
 * Server-only DB query helpers.
 * Import these in Server Components (page.tsx) where you have direct DB access
 * and auth() works correctly. Never import from client components.
 */

import { Prisma } from "@prisma/client";
import { getServerSession } from "@/lib/authGuard";
import { db } from "@/lib/db";
import { isModeratorEmail } from "@/lib/rateLimit";
import {
  type HasFilterValue,
  parseDateFilterBoundary,
  type SearchSortOption,
  type StructuredSearchFilters,
} from "@/lib/searchParser";
import { getFriendlyFileType, toResourceFileType } from "@/lib/utils";
import { MAX_PAGE_LIMIT, MAX_PAGE_OFFSET } from "@/lib/validation";
import type { ResourceDetail, ResourceSummary } from "@/types/resource";

export type PaginationOptions = {
  limit?: number;
  offset?: number;
};

const DEFAULT_UI_PAGE_LIMIT = 50;

export type ResourcePageResult = {
  items: ResourceSummary[];
  hasMore: boolean;
};

export type ResourceCollectionKind = "all" | "saved" | "recent" | "uploaded";

export type ResourceViewer = {
  userId?: string | null;
  email?: string | null;
};

function normalizePagination(options?: PaginationOptions): {
  take: number;
  skip: number;
} {
  const rawLimit = options?.limit ?? DEFAULT_UI_PAGE_LIMIT;
  const rawOffset = options?.offset ?? 0;
  const limit = Number.isFinite(rawLimit)
    ? Math.min(MAX_PAGE_LIMIT, Math.max(1, Math.trunc(rawLimit)))
    : DEFAULT_UI_PAGE_LIMIT;
  const skip = Number.isFinite(rawOffset)
    ? Math.min(MAX_PAGE_OFFSET, Math.max(0, Math.trunc(rawOffset)))
    : 0;
  return {
    take: limit,
    skip,
  };
}

// ---------------------------------------------------------------------------
// Shared formatter
// ---------------------------------------------------------------------------

type DbResourceRow = {
  resource_id: string;
  title?: string | null;
  uploaded_by: string;
  folders: { name: string } | null;
  users: { name: string };
  resource_files: { file_type: string | null; file_name: string }[];
  _count?: { external_links: number };
  resource_tags: { tags: { name: string } }[];
  saved_resources?: { user_id: string }[];
};

function formatResource(
  resource: DbResourceRow,
  currentUserId?: string,
  canModerate = false,
): ResourceSummary {
  const isOwner = Boolean(
    currentUserId && resource.uploaded_by === currentUserId,
  );
  const fileTypes = resource.resource_files.map((f) =>
    getFriendlyFileType(f.file_type ?? "", f.file_name),
  );
  const linksCount = resource._count?.external_links ?? 0;

  if (fileTypes.length === 0 && linksCount > 0) {
    fileTypes.push("link");
  }

  return {
    id: resource.resource_id,
    title: resource.title || resource.folders?.name || "Untitled resource",
    author: resource.users.name,
    fileTypes,
    linksCount,
    tags: resource.resource_tags.map((rt) => rt.tags.name),
    savedByCurrentUser: currentUserId
      ? Boolean(resource.saved_resources?.length)
      : false,
    isOwner,
    canDelete: isOwner || Boolean(currentUserId && canModerate),
  };
}

// ---------------------------------------------------------------------------
// Search query builders & suggestions
// ---------------------------------------------------------------------------

const HAS_EXTENSION_GROUPS: Record<
  Exclude<HasFilterValue, "file" | "link">,
  readonly string[]
> = {
  pdf: [".pdf"],
  image: [".png", ".jpg", ".jpeg", ".gif", ".webp"],
  doc: [".doc", ".docx", ".odt"],
  ppt: [".ppt", ".pptx", ".odp"],
  sheet: [".xls", ".xlsx", ".ods", ".csv"],
  code: [
    ".py",
    ".c",
    ".cpp",
    ".h",
    ".hpp",
    ".java",
    ".ts",
    ".tsx",
    ".css",
    ".sql",
    ".ipynb",
    ".rs",
    ".go",
    ".json",
    ".yaml",
    ".yml",
  ],
  archive: [".zip", ".tar", ".gz"],
  text: [".txt", ".md"],
};

function buildFileExtensionWhere(
  exts: readonly string[],
): Prisma.resourcesWhereInput {
  return {
    resource_files: {
      some: {
        OR: exts.flatMap((ext) => {
          const dotExt = ext.startsWith(".")
            ? ext.toLowerCase()
            : `.${ext.toLowerCase()}`;
          const bareExt = dotExt.slice(1);
          return [
            { file_name: { endsWith: dotExt, mode: "insensitive" as const } },
            { file_type: { equals: bareExt, mode: "insensitive" as const } },
          ];
        }),
      },
    },
  };
}

export function buildResourceSearchWhere(
  filters?: StructuredSearchFilters,
  currentUserId?: string,
): Prisma.resourcesWhereInput {
  if (!filters) return {};

  const andClauses: Prisma.resourcesWhereInput[] = [];

  if (filters.from.length > 0) {
    const fromClauses: Prisma.resourcesWhereInput[] = filters.from.map(
      (author) => {
        if (author === "me") {
          return currentUserId
            ? { uploaded_by: currentUserId }
            : { resource_id: { in: [] } };
        }
        return {
          users: { name: { contains: author, mode: "insensitive" } },
        };
      },
    );
    andClauses.push(
      fromClauses.length === 1 ? fromClauses[0] : { OR: fromClauses },
    );
  }

  for (const tag of filters.tags) {
    andClauses.push({
      resource_tags: {
        some: {
          tags: { name: { equals: tag, mode: "insensitive" } },
        },
      },
    });
  }

  for (const hasVal of filters.has) {
    if (hasVal === "file") {
      andClauses.push({ resource_files: { some: {} } });
    } else if (hasVal === "link") {
      andClauses.push({ external_links: { some: {} } });
    } else {
      andClauses.push(buildFileExtensionWhere(HAS_EXTENSION_GROUPS[hasVal]));
    }
  }

  for (const ext of filters.ext) {
    andClauses.push(buildFileExtensionWhere([ext]));
  }

  const createdAtFilter: Prisma.DateTimeNullableFilter = {};
  let hasCreatedAtFilter = false;
  if (filters.after) {
    const afterDate = parseDateFilterBoundary(filters.after, "after");
    if (afterDate) {
      createdAtFilter.gte = afterDate;
      hasCreatedAtFilter = true;
    }
  }
  if (filters.before) {
    const beforeDate = parseDateFilterBoundary(filters.before, "before");
    if (beforeDate) {
      createdAtFilter.lte = beforeDate;
      hasCreatedAtFilter = true;
    }
  }
  if (hasCreatedAtFilter) {
    andClauses.push({ created_at: createdAtFilter });
  }

  for (const scope of filters.is) {
    if (scope === "saved") {
      andClauses.push(
        currentUserId
          ? { saved_resources: { some: { user_id: currentUserId } } }
          : { resource_id: { in: [] } },
      );
    } else if (scope === "mine") {
      andClauses.push(
        currentUserId
          ? { uploaded_by: currentUserId }
          : { resource_id: { in: [] } },
      );
    }
  }

  for (const term of filters.textTerms) {
    andClauses.push({
      OR: [
        { title: { contains: term, mode: "insensitive" } },
        { folders: { name: { contains: term, mode: "insensitive" } } },
        { users: { name: { contains: term, mode: "insensitive" } } },
        {
          resource_tags: {
            some: { tags: { name: { contains: term, mode: "insensitive" } } },
          },
        },
        {
          resource_files: {
            some: { file_name: { contains: term, mode: "insensitive" } },
          },
        },
        {
          external_links: {
            some: {
              OR: [
                { title: { contains: term, mode: "insensitive" } },
                { url: { contains: term, mode: "insensitive" } },
              ],
            },
          },
        },
      ],
    });
  }

  if (andClauses.length === 0) return {};
  return andClauses.length === 1 ? andClauses[0] : { AND: andClauses };
}

export function buildResourceOrderBy(
  sort?: SearchSortOption,
): Prisma.resourcesOrderByWithRelationInput[] {
  if (sort === "title-asc") {
    return [{ title: "asc" }, { created_at: "desc" }];
  }
  if (sort === "title-desc") {
    return [{ title: "desc" }, { created_at: "desc" }];
  }
  return [{ created_at: "desc" }];
}

function isEmptyWhere(where: Prisma.resourcesWhereInput): boolean {
  return Object.keys(where).length === 0;
}

export function buildUploadedResourceWhere(
  userId: string,
  filters?: StructuredSearchFilters,
): Prisma.resourcesWhereInput {
  const searchWhere = buildResourceSearchWhere(filters, userId);
  return isEmptyWhere(searchWhere)
    ? { uploaded_by: userId }
    : { AND: [{ uploaded_by: userId }, searchWhere] };
}

export function buildSavedResourceWhere(
  userId: string,
  filters?: StructuredSearchFilters,
): Prisma.saved_resourcesWhereInput {
  const resourceWhere = buildResourceSearchWhere(filters, userId);
  return isEmptyWhere(resourceWhere)
    ? { user_id: userId }
    : { user_id: userId, resources: resourceWhere };
}

export function buildSavedResourceOrderBy(
  sort?: SearchSortOption,
): Prisma.saved_resourcesOrderByWithRelationInput[] {
  if (sort === "title-asc") {
    return [{ resources: { title: "asc" } }, { saved_at: "desc" }];
  }
  if (sort === "title-desc") {
    return [{ resources: { title: "desc" } }, { saved_at: "desc" }];
  }
  return [{ saved_at: "desc" }];
}

export function buildRecentResourceWhere(
  userId: string,
  filters?: StructuredSearchFilters,
): Prisma.recently_viewedWhereInput {
  const resourceWhere = buildResourceSearchWhere(filters, userId);
  return isEmptyWhere(resourceWhere)
    ? { user_id: userId }
    : { user_id: userId, resources: resourceWhere };
}

export function buildRecentResourceOrderBy(
  sort?: SearchSortOption,
): Prisma.recently_viewedOrderByWithRelationInput[] {
  if (sort === "title-asc") {
    return [{ resources: { title: "asc" } }, { viewed_at: "desc" }];
  }
  if (sort === "title-desc") {
    return [{ resources: { title: "desc" } }, { viewed_at: "desc" }];
  }
  return [{ viewed_at: "desc" }];
}

function rankSuggestionMatches(
  names: string[],
  query: string,
  limit: number,
): string[] {
  const unique = Array.from(new Set(names));
  const lowerQuery = query.trim().toLowerCase();
  if (!lowerQuery) {
    return unique.slice(0, limit);
  }
  const prefixMatches: string[] = [];
  const otherMatches: string[] = [];
  for (const name of unique) {
    if (name.toLowerCase().startsWith(lowerQuery)) {
      prefixMatches.push(name);
    } else {
      otherMatches.push(name);
    }
  }
  return [...prefixMatches, ...otherMatches].slice(0, limit);
}

export async function fetchSearchSuggestionsFromDB({
  kind,
  query,
  limit = 10,
}: {
  kind: "tag" | "from";
  query: string;
  limit?: number;
}): Promise<string[]> {
  const safeLimit = Math.min(20, Math.max(1, Math.trunc(limit)));
  const trimmedQuery = query.trim();

  if (kind === "tag") {
    const rows = await db.tags.findMany({
      where: {
        resource_tags: { some: {} },
        ...(trimmedQuery
          ? { name: { contains: trimmedQuery, mode: "insensitive" } }
          : {}),
      },
      select: { name: true },
      orderBy: { name: "asc" },
      take: 100,
    });
    return rankSuggestionMatches(
      rows.map((row) => row.name),
      trimmedQuery,
      safeLimit,
    );
  }

  const rows = await db.users.findMany({
    where: {
      name: {
        not: "",
        ...(trimmedQuery
          ? { contains: trimmedQuery, mode: "insensitive" }
          : {}),
      },
      resources: { some: {} },
    },
    select: { name: true },
    orderBy: { name: "asc" },
    take: 100,
  });
  return rankSuggestionMatches(
    rows.map((row) => row.name),
    trimmedQuery,
    safeLimit,
  );
}

// ---------------------------------------------------------------------------
// Paginated resource collection queries
// ---------------------------------------------------------------------------

export async function fetchResourcePageFromDB(
  kind: ResourceCollectionKind,
  pagination?: PaginationOptions,
  viewer?: ResourceViewer,
  filters?: StructuredSearchFilters,
): Promise<ResourcePageResult> {
  const sessionUser = viewer ? undefined : (await getServerSession())?.user;
  const currentUserId = (viewer ? viewer.userId : sessionUser?.id) ?? undefined;
  const canModerate = isModeratorEmail(
    viewer ? viewer.email : sessionUser?.email,
  );
  const { take, skip } = normalizePagination(pagination);

  if (kind === "all") {
    const where = buildResourceSearchWhere(filters, currentUserId);
    const orderBy = buildResourceOrderBy(filters?.sort);
    const rows = await db.resources.findMany({
      where,
      take: take + 1,
      skip,
      select: {
        resource_id: true,
        title: true,
        uploaded_by: true,
        folders: { select: { name: true } },
        users: { select: { name: true } },
        resource_files: { select: { file_type: true, file_name: true } },
        _count: { select: { external_links: true } },
        resource_tags: { select: { tags: { select: { name: true } } } },
        saved_resources: currentUserId
          ? {
              where: { user_id: currentUserId },
              select: { user_id: true },
            }
          : false,
      },
      orderBy,
    });

    const hasMore = rows.length > take;
    const pageRows = hasMore ? rows.slice(0, take) : rows;
    return {
      items: pageRows.map((r) => formatResource(r, currentUserId, canModerate)),
      hasMore,
    };
  }

  if (!currentUserId) {
    return { items: [], hasMore: false };
  }

  if (kind === "saved") {
    const rows = await db.saved_resources.findMany({
      where: buildSavedResourceWhere(currentUserId, filters),
      orderBy: buildSavedResourceOrderBy(filters?.sort),
      take: take + 1,
      skip,
      select: {
        resources: {
          select: {
            resource_id: true,
            title: true,
            uploaded_by: true,
            folders: { select: { name: true } },
            users: { select: { name: true } },
            resource_files: { select: { file_type: true, file_name: true } },
            _count: { select: { external_links: true } },
            resource_tags: { select: { tags: { select: { name: true } } } },
          },
        },
      },
    });

    const hasMore = rows.length > take;
    const pageRows = hasMore ? rows.slice(0, take) : rows;
    return {
      items: pageRows.map(({ resources: r }) =>
        formatResource(
          {
            resource_id: r.resource_id,
            title: r.title,
            uploaded_by: r.uploaded_by,
            folders: r.folders,
            users: r.users,
            resource_files: r.resource_files,
            _count: r._count,
            resource_tags: r.resource_tags,
            saved_resources: [{ user_id: currentUserId }],
          },
          currentUserId,
          canModerate,
        ),
      ),
      hasMore,
    };
  }

  if (kind === "recent") {
    const rows = await db.recently_viewed.findMany({
      where: buildRecentResourceWhere(currentUserId, filters),
      orderBy: buildRecentResourceOrderBy(filters?.sort),
      take: take + 1,
      skip,
      select: {
        resources: {
          select: {
            resource_id: true,
            title: true,
            uploaded_by: true,
            folders: { select: { name: true } },
            users: { select: { name: true } },
            resource_files: { select: { file_type: true, file_name: true } },
            _count: { select: { external_links: true } },
            resource_tags: { select: { tags: { select: { name: true } } } },
            saved_resources: {
              where: { user_id: currentUserId },
              select: { user_id: true },
            },
          },
        },
      },
    });

    const hasMore = rows.length > take;
    const pageRows = hasMore ? rows.slice(0, take) : rows;
    return {
      items: pageRows.map(({ resources: r }) =>
        formatResource(
          {
            resource_id: r.resource_id,
            title: r.title,
            uploaded_by: r.uploaded_by,
            folders: r.folders,
            users: r.users,
            resource_files: r.resource_files,
            _count: r._count,
            resource_tags: r.resource_tags,
            saved_resources: r.saved_resources,
          },
          currentUserId,
          canModerate,
        ),
      ),
      hasMore,
    };
  }

  const rows = await db.resources.findMany({
    where: buildUploadedResourceWhere(currentUserId, filters),
    orderBy: buildResourceOrderBy(filters?.sort),
    take: take + 1,
    skip,
    select: {
      resource_id: true,
      title: true,
      uploaded_by: true,
      folders: { select: { name: true } },
      users: { select: { name: true } },
      resource_files: { select: { file_type: true, file_name: true } },
      _count: { select: { external_links: true } },
      resource_tags: { select: { tags: { select: { name: true } } } },
      saved_resources: {
        where: { user_id: currentUserId },
        select: { user_id: true },
      },
    },
  });

  const hasMore = rows.length > take;
  const pageRows = hasMore ? rows.slice(0, take) : rows;
  return {
    items: pageRows.map((r) =>
      formatResource(
        {
          resource_id: r.resource_id,
          title: r.title,
          uploaded_by: r.uploaded_by,
          folders: r.folders,
          users: r.users,
          resource_files: r.resource_files,
          _count: r._count,
          resource_tags: r.resource_tags,
          saved_resources: r.saved_resources,
        },
        currentUserId,
        canModerate,
      ),
    ),
    hasMore,
  };
}

export async function fetchAllResourcesFromDB(
  pagination?: PaginationOptions,
): Promise<ResourceSummary[]> {
  return (await fetchResourcePageFromDB("all", pagination)).items;
}

export async function fetchSavedResourcesFromDB(
  pagination?: PaginationOptions,
): Promise<ResourceSummary[]> {
  return (await fetchResourcePageFromDB("saved", pagination)).items;
}

export async function fetchRecentlyViewedResourcesFromDB(
  pagination?: PaginationOptions,
): Promise<ResourceSummary[]> {
  return (await fetchResourcePageFromDB("recent", pagination)).items;
}

export async function upsertRecentViewStrict(
  userId: string,
  resourceId: string,
): Promise<void> {
  const viewedAt = new Date();
  try {
    await db.recently_viewed.upsert({
      where: {
        user_id_resource_id: {
          user_id: userId,
          resource_id: resourceId,
        },
      },
      update: {
        viewed_at: viewedAt,
      },
      create: {
        user_id: userId,
        resource_id: resourceId,
        viewed_at: viewedAt,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      await db.recently_viewed.updateMany({
        where: {
          user_id: userId,
          resource_id: resourceId,
        },
        data: {
          viewed_at: viewedAt,
        },
      });
      return;
    }
    throw error;
  }
}

export async function recordRecentView(
  userId: string,
  resourceId: string,
): Promise<void> {
  try {
    await upsertRecentViewStrict(userId, resourceId);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return;
    }
    console.error("Error recording recent view:", error);
  }
}

export async function fetchUploadedResources(
  pagination?: PaginationOptions,
): Promise<ResourceSummary[]> {
  return (await fetchResourcePageFromDB("uploaded", pagination)).items;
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

  const resolvedUserId = currentUserId ?? (await getServerSession())?.user?.id;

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
      verificationStatus: link.verification_status,
    })),
    savedByCurrentUser: Boolean(resource.saved_resources?.length),
    createdAt: resource.created_at?.toISOString(),
    updatedAt: resource.updated_at?.toISOString(),
  };
}
