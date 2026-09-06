import type { CreateResourcePayload, CreateResourceResult } from "@/types/resource";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function fetchResources() {
  return [];
}

// POST /api/resources
// Sends the new resource (title, tags, files, links) to the backend as
// multipart/form-data so files can travel alongside the metadata.
export async function createResource(
  payload: CreateResourcePayload,
): Promise<CreateResourceResult> {
  const formData = new FormData();
  formData.append("title", payload.title);
  formData.append("tags", JSON.stringify(payload.tags));
  formData.append("links", JSON.stringify(payload.links));
  for (const file of payload.files) {
    formData.append("files", file, file.name);
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/resources`, {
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
    return { success: true, resourceId: data?.resource_id };
  } catch {
    return {
      success: false,
      error: "Could not reach the server. Please try again in a moment.",
    };
  }
}
