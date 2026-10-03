import { mockResourceDetails } from "@/data/mockResourceDetails";
import {
	mockAllResources,
	mockRecentlyViewedResources,
	mockSavedResources,
} from "@/data/mockResources";
import type {
	CreateResourcePayload,
	CreateResourceResult,
	ResourceDetail,
	ResourceExternalLink,
	ResourceFile,
	ResourceSummary,
} from "@/types/resource";

// GET /api/resources
// NOTE: this backend route does not exist yet. Falls back to mock data
// (src/data/mockResources.ts) so the Browse page has a full catalog to
// search/filter/sort against.
export async function fetchResources(): Promise<ResourceSummary[]> {
	try {
		const baseUrl = typeof window === "undefined" ? process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000" : ""; // I should deal with this later lmfao
		const response = await fetch(`${baseUrl}/api/resources`, {
			cache: "no-store",
		});
		if (!response.ok) throw new Error("Resources endpoint unavailable");
		return await response.json();
	} catch {
		return mockAllResources;
	}
}

// POST /api/resources
// Sends the new resource (title, tags, files, links) to the backend as
// multipart/form-data so files can travel alongside the metadata.
export async function createResource(
	payload: CreateResourcePayload,
): Promise<CreateResourceResult> {
	const formData = new FormData();
	formData.append("title", payload.title);
	payload.tags.forEach((tag) => formData.append("tags", tag));
	payload.links.forEach((link) => formData.append("links", link));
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
// Returns resources the current user has saved. Uses an absolute base URL
// so this function works when called from a server component as well as
// from the client.
export async function fetchSavedResources(): Promise<ResourceSummary[]> {
	try {
		const baseUrl = typeof window === "undefined" ? process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000" : "";
		const response = await fetch(`${baseUrl}/api/resources/saved`, {
			cache: "no-store",
		});
		if (!response.ok) throw new Error("Saved resources endpoint unavailable");
		return await response.json();
	} catch {
		return mockSavedResources;
	}
}

// GET /api/resources/recent
// NOTE: this backend route does not exist yet. Falls back to mock data
// (src/data/mockResources.ts) so the Home page has something to render.
export async function fetchRecentlyViewedResources(): Promise<ResourceSummary[]> {
	try {
		const baseUrl = typeof window === "undefined" ? process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000" : "";
		const response = await fetch(`${baseUrl}/api/resources/recent`, {
			cache: "no-store",
		});
		if (!response.ok) throw new Error("Recently viewed endpoint unavailable");
		return await response.json();
	} catch {
		return mockRecentlyViewedResources;
	}
}

// GET /api/resources/search?q=...
// NOTE: this backend route does not exist yet. The Home page search bar
// calls this so it's wired end-to-end the moment the endpoint exists;
// for now it resolves to an empty result set instead of throwing.
export async function searchResources(query: string): Promise<ResourceSummary[]> {
	if (!query.trim()) return [];
	try {
		const response = await fetch(
			`/api/resources/search?q=${encodeURIComponent(query)}`,
		);
		if (!response.ok) throw new Error("Search endpoint unavailable");
		return await response.json();
	} catch {
		return [];
	}
}

// GET /api/resources/:id
// NOTE: this backend route does not exist yet. Falls back to
// src/data/mockResourceDetails.ts. Returns null when the resource can't
// be found in either source, which the page treats as a 404.
export async function fetchResourceById(id: string): Promise<ResourceDetail | null> {
	try {
		const baseUrl = typeof window === "undefined" ? process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000" : "";
		const response = await fetch(`${baseUrl}/api/resources/${id}`);
		if (response.status === 404) return null;
		if (!response.ok) throw new Error("Resource detail endpoint unavailable");
		return await response.json();
	}
	catch {
		return mockResourceDetails[id] ?? null;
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
		const response = await fetch(`/api/resources/${id}/save`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ saved: nextSavedState }),
		});
		if (!response.ok) throw new Error("Save endpoint unavailable");
		return { success: true };
	} catch {
		return { success: false };
	}
}

// GET /api/resources/uploaded
// Fetches resources uploaded by the current user.
export async function fetchUploadedResources(): Promise<ResourceSummary[]> {
	try {
		const baseUrl = typeof window === "undefined" ? process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000" : "";
		const response = await fetch(`${baseUrl}/api/resources/uploaded`, {
			cache: "no-store",
		});
		if (!response.ok) throw new Error("Uploaded resources endpoint unavailable");
		return await response.json();
	}
	catch {
		return [];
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
): Promise<{ success: boolean; error?: string }> {
	const formData = new FormData();
	formData.append("title", payload.title);
	payload.tags.forEach((tag) => formData.append("tags", tag));

	payload.files.forEach((file) => {
		if (file.fileObject) {
			formData.append("newFiles", file.fileObject, file.name);
		} else {
			formData.append("existingFileIds", file.id);
		}
	});

	payload.links.forEach((link) => {
		formData.append("links", JSON.stringify({ title: link.title, url: link.url }));
	});

	try {
		const response = await fetch(`/api/resources/${id}`, {
			method: "PATCH",
			body: formData,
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

