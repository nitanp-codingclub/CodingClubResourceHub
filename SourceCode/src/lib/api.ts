import { MAX_AUTHOR_FILTER_LENGTH } from "@/lib/searchParser";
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

export type FetchResourcePageOptions = {
  searchParams?: URLSearchParams;
  signal?: AbortSignal;
};

// Paginated client-side list fetch backed by the /api/resources* endpoints.
export async function fetchResourcePage(
  endpoint: ResourcePageEndpoint,
  offset: number,
  limit = 50,
  options?: FetchResourcePageOptions,
): Promise<{ items: ResourceSummary[]; hasMore: boolean }> {
  const effectiveLimit = Math.min(99, Math.max(1, Math.trunc(limit)));
  const requestLimit = effectiveLimit + 1;
  const params = new URLSearchParams();
  params.set("limit", String(requestLimit));
  params.set("offset", String(Math.max(0, Math.trunc(offset))));

  if (options?.searchParams) {
    for (const [key, value] of options.searchParams.entries()) {
      if (key === "limit" || key === "offset") continue;
      params.append(key, value);
    }
  }

  const response = await fetch(
    `${endpoint}?${params.toString()}`,
    options?.signal
      ? { cache: "no-store", signal: options.signal }
      : { cache: "no-store" },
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

// Fetches autocomplete suggestions from GET /api/resources/suggestions.
export async function fetchSearchSuggestions(
  kind: "tag" | "from",
  query: string,
  signal?: AbortSignal,
  limit = 10,
): Promise<string[]> {
  const params = new URLSearchParams();
  params.set("kind", kind);
  const trimmedQuery = query.trim().slice(0, MAX_AUTHOR_FILTER_LENGTH);
  if (trimmedQuery) {
    params.set("q", trimmedQuery);
  }
  params.set("limit", String(Math.min(20, Math.max(1, Math.trunc(limit)))));

  const response = await fetch(
    `/api/resources/suggestions?${params.toString()}`,
    signal ? { cache: "no-store", signal } : { cache: "no-store" },
  );
  if (!response.ok) {
    throw new Error(
      `Failed to fetch search suggestions (status ${response.status})`,
    );
  }
  const body = (await response.json()) as { suggestions?: unknown };
  if (!Array.isArray(body?.suggestions)) {
    return [];
  }
  return body.suggestions.filter(
    (item): item is string => typeof item === "string",
  );
}

type PresignedUploadItem = {
  storageKey: string;
  fileName: string;
  contentType: string;
  uploadUrl: string;
  uploadToken: string;
};

type PresignResponse = {
  directUpload?: boolean;
  uploads?: PresignedUploadItem[];
  error?: string;
};

async function abortUploadedTokens(uploadTokens: string[]): Promise<void> {
  if (uploadTokens.length === 0) return;
  await fetch("/api/uploads/abort", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uploadTokens }),
  }).catch(() => {});
}

async function prepareDirectFileUploads(
  files: File[],
  options: {
    mode: "create" | "edit";
    resourceId?: string;
    existingFileIds?: string[];
  },
): Promise<
  | { ok: true; directUpload: false; tokens: [] }
  | { ok: true; directUpload: true; tokens: string[] }
  | { ok: false; error: string }
> {
  if (files.length === 0) {
    return { ok: true, directUpload: false, tokens: [] };
  }

  if (files.some((file) => file.size === 0)) {
    return { ok: false, error: "Empty (0-byte) files cannot be uploaded." };
  }

  let presignResponse: Response;
  try {
    presignResponse = await fetch("/api/uploads/presign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: options.mode,
        resourceId: options.resourceId,
        existingFileIds: options.existingFileIds,
        files: files.map((file) => ({
          name: file.name,
          type: file.type,
          size: file.size,
        })),
      }),
    });
  } catch {
    return {
      ok: false,
      error: "Could not reach the server. Please try again in a moment.",
    };
  }

  const presignBody = (await presignResponse
    .json()
    .catch(() => null)) as PresignResponse | null;

  if (!presignResponse.ok) {
    return {
      ok: false,
      error:
        presignBody?.error ??
        `Upload preparation failed with status ${presignResponse.status}`,
    };
  }

  if (!presignBody?.directUpload) {
    return { ok: true, directUpload: false, tokens: [] };
  }

  const uploads = presignBody.uploads ?? [];
  if (uploads.length !== files.length) {
    return {
      ok: false,
      error: "Failed to prepare all upload URLs. Please try again.",
    };
  }

  const completedTokens: string[] = [];
  const CONCURRENCY = 4;
  let nextIndex = 0;

  try {
    async function worker(): Promise<void> {
      while (nextIndex < uploads.length) {
        const index = nextIndex;
        nextIndex += 1;
        const item = uploads[index];
        const file = files[index];
        const putResponse = await fetch(item.uploadUrl, {
          method: "PUT",
          headers: {
            "Content-Type": item.contentType,
          },
          body: file,
        });
        if (!putResponse.ok) {
          throw new Error(
            `Object storage upload failed for "${file.name}" (status ${putResponse.status}).`,
          );
        }
        completedTokens.push(item.uploadToken);
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, uploads.length) }, () =>
        worker(),
      ),
    );
  } catch (uploadError) {
    await abortUploadedTokens(completedTokens);
    return {
      ok: false,
      error:
        uploadError instanceof Error
          ? uploadError.message
          : "Failed to upload files to cloud storage. Please try again.",
    };
  }

  return {
    ok: true,
    directUpload: true,
    tokens: uploads.map((item) => item.uploadToken),
  };
}

// POST /api/resources
// Uploads files directly to Neon Object Storage when enabled (bypassing Vercel's
// 4.5 MB payload limit), or sends multipart/form-data locally.
export async function createResource(
  payload: CreateResourcePayload,
): Promise<CreateResourceResult> {
  const prep = await prepareDirectFileUploads(payload.files, {
    mode: "create",
  });
  if (!prep.ok) {
    return { success: false, error: prep.error };
  }

  const formData = new FormData();
  formData.append("title", payload.title);
  for (const tag of payload.tags) {
    formData.append("tags", tag);
  }
  for (const link of payload.links) {
    formData.append("links", link);
  }
  if (prep.directUpload) {
    for (const token of prep.tokens) {
      formData.append("uploadedFileTokens", token);
    }
  } else {
    for (const file of payload.files) {
      formData.append("files", file, file.name);
    }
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
    if (prep.directUpload) {
      await abortUploadedTokens(prep.tokens);
    }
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
    expectedUpdatedAt?: string;
  },
): Promise<{
  success: boolean;
  data?: {
    title: string;
    tags: string[];
    updatedAt?: string;
    files: ResourceFile[];
    links: ResourceExternalLink[];
  };
  error?: string;
}> {
  const existingFileIds: string[] = [];
  const newFileObjects: File[] = [];

  for (const file of payload.files) {
    if (file.fileObject) {
      newFileObjects.push(file.fileObject);
    } else {
      existingFileIds.push(file.id);
    }
  }

  const prep = await prepareDirectFileUploads(newFileObjects, {
    mode: "edit",
    resourceId: id,
    existingFileIds,
  });
  if (!prep.ok) {
    return { success: false, error: prep.error };
  }

  const formData = new FormData();
  formData.append("title", payload.title);
  if (payload.expectedUpdatedAt) {
    formData.append("expectedUpdatedAt", payload.expectedUpdatedAt);
  }
  for (const tag of payload.tags) {
    formData.append("tags", tag);
  }
  for (const existingId of existingFileIds) {
    formData.append("existingFileIds", existingId);
  }
  if (prep.directUpload) {
    for (const token of prep.tokens) {
      formData.append("uploadedFileTokens", token);
    }
  } else {
    for (const file of payload.files) {
      if (file.fileObject) {
        formData.append("newFiles", file.fileObject, file.name);
      }
    }
  }

  for (const link of payload.links) {
    formData.append(
      "links",
      JSON.stringify({ title: link.title, url: link.url }),
    );
  }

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
    if (prep.directUpload) {
      await abortUploadedTokens(prep.tokens);
    }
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
