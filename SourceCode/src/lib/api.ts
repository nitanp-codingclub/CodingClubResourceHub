import type {
  CreateResourcePayload,
  CreateResourceResult,
  ResourceExternalLink,
  ResourceFile,
  ResourceSummary,
} from "@/types/resource";

export type ResourcePageEndpoint =
  | "/api/resources"
  | "/api/resources/saved"
  | "/api/resources/recent"
  | "/api/resources/uploaded";

// Paginated client-side list fetch backed by the /api/resources* endpoints.
export async function fetchResourcePage(
  endpoint: ResourcePageEndpoint,
  offset: number,
  limit = 50,
): Promise<{ items: ResourceSummary[]; hasMore: boolean }> {
  const effectiveLimit = Math.min(99, Math.max(1, Math.trunc(limit)));
  const requestLimit = effectiveLimit + 1;
  const response = await fetch(
    `${endpoint}?limit=${requestLimit}&offset=${Math.max(0, Math.trunc(offset))}`,
    { cache: "no-store" },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(
      body?.error ??
        `Failed to load more resources (status ${response.status})`,
    );
  }
  const rows = (await response.json()) as ResourceSummary[];
  const hasMore = rows.length > effectiveLimit;
  return {
    items: hasMore ? rows.slice(0, effectiveLimit) : rows,
    hasMore,
  };
}

// POST /api/resources
// Sends the new resource (title, tags, files, links) to the backend as
// multipart/form-data so files can travel alongside the metadata.
export async function createResource(
  payload: CreateResourcePayload,
): Promise<CreateResourceResult> {
  const formData = new FormData();
  formData.append("title", payload.title);
  for (const tag of payload.tags) {
    formData.append("tags", tag);
  }
  for (const link of payload.links) {
    formData.append("links", link);
  }
  for (const file of payload.files) {
    formData.append("files", file, file.name);
  }

  try {
    const response = await fetch(`/api/resources`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      return {
        success: false,
        error: body?.error ?? `Request failed with status ${response.status}`,
      };
    }

    const data = await response.json().catch(() => null);
    return { success: true, resourceId: data?.data?.resource_id };
  } catch {
    return {
      success: false,
      error: "Could not reach the server. Please try again in a moment.",
    };
  }
}

// POST /api/resources/:id/save (toggle)
// Sends { saved: boolean } to the backend. Returns { success: false } on
// failure so callers can revert their optimistic UI update.
export async function toggleSavedResource(
  id: string,
  nextSavedState: boolean,
): Promise<{ success: boolean }> {
  try {
    const response = await fetch(
      `/api/resources/${encodeURIComponent(id)}/save`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saved: nextSavedState }),
      },
    );
    if (!response.ok) throw new Error("Save endpoint unavailable");
    return { success: true };
  } catch {
    return { success: false };
  }
}

// PATCH /api/resources/:id
// Updates an existing resource (title, tags, files, links).
export async function updateResource(
  id: string,
  payload: {
    title: string;
    tags: string[];
    files: ResourceFile[];
    links: ResourceExternalLink[];
  },
): Promise<{
  success: boolean;
  data?: {
    title: string;
    tags: string[];
    files: ResourceFile[];
    links: ResourceExternalLink[];
  };
  error?: string;
}> {
  const formData = new FormData();
  formData.append("title", payload.title);
  for (const tag of payload.tags) {
    formData.append("tags", tag);
  }

  payload.files.forEach((file) => {
    if (file.fileObject) {
      formData.append("newFiles", file.fileObject, file.name);
    } else {
      formData.append("existingFileIds", file.id);
    }
  });

  payload.links.forEach((link) => {
    formData.append(
      "links",
      JSON.stringify({ title: link.title, url: link.url }),
    );
  });

  try {
    const response = await fetch(`/api/resources/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: formData,
    });

    const body = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        success: false,
        error: body?.error ?? `Request failed with status ${response.status}`,
      };
    }

    return { success: true, data: body?.data };
  } catch {
    return {
      success: false,
      error: "Could not reach the server. Please try again in a moment.",
    };
  }
}

// DELETE /api/resources/:id
export async function deleteResource(
  id: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const response = await fetch(`/api/resources/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      return {
        success: false,
        error: body?.error ?? `Request failed with status ${response.status}`,
      };
    }

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Could not reach the server. Please try again in a moment.",
    };
  }
}
