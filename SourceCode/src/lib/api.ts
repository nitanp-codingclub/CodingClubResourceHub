import type {
  CreateResourcePayload,
  CreateResourceResult,
  ResourceDetail,
  ResourceExternalLink,
  ResourceFile,
  ResourceSummary,
} from "@/types/resource";

function getApiBaseUrl(): string {
  if (typeof window !== "undefined") return "";
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    `http://127.0.0.1:${process.env.PORT || 3000}`
  );
}

// GET /api/resources
export async function fetchResources(): Promise<ResourceSummary[]> {
  const response = await fetch(`${getApiBaseUrl()}/api/resources`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch resources (status ${response.status})`);
  }
  return await response.json();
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

// GET /api/resources/saved
export async function fetchSavedResources(): Promise<ResourceSummary[]> {
  const response = await fetch(`${getApiBaseUrl()}/api/resources/saved`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(
      `Failed to fetch saved resources (status ${response.status})`,
    );
  }
  return await response.json();
}

// GET /api/resources/recent
export async function fetchRecentlyViewedResources(): Promise<
  ResourceSummary[]
> {
  const response = await fetch(`${getApiBaseUrl()}/api/resources/recent`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(
      `Failed to fetch recent resources (status ${response.status})`,
    );
  }
  return await response.json();
}

// GET /api/resources/search?q=...
export async function searchResources(
  query: string,
): Promise<ResourceSummary[]> {
  if (!query.trim()) return [];
  const response = await fetch(
    `/api/resources/search?q=${encodeURIComponent(query)}`,
    { cache: "no-store" },
  );
  if (!response.ok) {
    throw new Error(`Search request failed (status ${response.status})`);
  }
  return await response.json();
}

// GET /api/resources/:id (for client-side callers; Server Components use fetchResourceByIdFromDB)
export async function fetchResourceById(
  id: string,
): Promise<ResourceDetail | null> {
  const response = await fetch(
    `${getApiBaseUrl()}/api/resources/${encodeURIComponent(id)}`,
    { cache: "no-store" },
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(
      `Failed to fetch resource details (status ${response.status})`,
    );
  }
  return await response.json();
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

// GET /api/resources/uploaded
export async function fetchUploadedResources(): Promise<ResourceSummary[]> {
  const response = await fetch(`${getApiBaseUrl()}/api/resources/uploaded`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(
      `Failed to fetch uploaded resources (status ${response.status})`,
    );
  }
  return await response.json();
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
