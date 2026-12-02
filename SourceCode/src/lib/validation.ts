import { z } from "zod";
import {
  MAX_LINK_TITLE_LENGTH,
  MAX_LINKS_PER_RESOURCE,
  MAX_TAG_LENGTH,
  MAX_TAGS_COUNT,
  MAX_TITLE_LENGTH,
  MAX_URL_LENGTH,
} from "./uploadRules";

export {
  MAX_LINK_TITLE_LENGTH,
  MAX_LINKS_PER_RESOURCE,
  MAX_TAG_LENGTH,
  MAX_TAGS_COUNT,
  MAX_TITLE_LENGTH,
  MAX_URL_LENGTH,
};
export const DEFAULT_API_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 100;
export const MAX_PAGE_OFFSET = 100_000;

export function parsePaginationParams(request: Request): {
  limit: number;
  offset: number;
} {
  const { searchParams } = new URL(request.url);
  const rawLimit = Number.parseInt(searchParams.get("limit") ?? "", 10);
  const rawOffset = Number.parseInt(searchParams.get("offset") ?? "", 10);

  const limit = Number.isFinite(rawLimit)
    ? Math.min(MAX_PAGE_LIMIT, Math.max(1, rawLimit))
    : DEFAULT_API_PAGE_LIMIT;
  const offset = Number.isFinite(rawOffset)
    ? Math.min(MAX_PAGE_OFFSET, Math.max(0, rawOffset))
    : 0;

  return { limit, offset };
}

export const uuidSchema = z.string().uuid();

export const titleSchema = z
  .string()
  .trim()
  .min(1, "Title is required.")
  .max(
    MAX_TITLE_LENGTH,
    `Title must be at most ${MAX_TITLE_LENGTH} characters.`,
  );

export const tagSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(MAX_TAG_LENGTH);

export const verifyLinkBodySchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Please enter a URL to verify.")
    .max(MAX_URL_LENGTH, `URL must be at most ${MAX_URL_LENGTH} characters.`),
});

export const saveResourceBodySchema = z
  .object({
    saved: z.boolean().optional(),
  })
  .strict();

export function isValidUuid(value: unknown): value is string {
  return uuidSchema.safeParse(value).success;
}

export function getFormString(formData: FormData, key: string): string | null {
  const parsed = z.string().safeParse(formData.get(key));
  return parsed.success ? parsed.data.trim() : null;
}

export function getFormStrings(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .filter((item): item is string => z.string().safeParse(item).success);
}

export function getFormFiles(formData: FormData, key: string): File[] {
  return formData
    .getAll(key)
    .filter((item): item is File => item instanceof File && item.size > 0);
}

export async function readMultipartFormData(
  request: Request,
): Promise<FormData | null> {
  const contentType = request.headers?.get("content-type")?.toLowerCase() ?? "";
  if (contentType && !contentType.includes("multipart/form-data")) {
    return null;
  }

  try {
    return await request.formData();
  } catch {
    return null;
  }
}

export function validateSubmittedTags(
  rawTags: string[],
): { ok: true; tags: string[] } | { ok: false; error: string } {
  const deduped = new Set<string>();

  for (const rawTag of rawTags) {
    const trimmed = rawTag.trim();
    if (!trimmed) continue;

    if (trimmed.length > MAX_TAG_LENGTH) {
      return {
        ok: false,
        error: `Each tag must be at most ${MAX_TAG_LENGTH} characters.`,
      };
    }

    const normalized = trimmed.toLowerCase();
    if (!deduped.has(normalized)) {
      if (deduped.size >= MAX_TAGS_COUNT) {
        return {
          ok: false,
          error: `You can add at most ${MAX_TAGS_COUNT} tags.`,
        };
      }
      deduped.add(normalized);
    }
  }

  return { ok: true, tags: Array.from(deduped) };
}

export function normalizeValidatedTags(rawTags: string[]): string[] {
  const parsed = rawTags
    .map((t) => tagSchema.safeParse(t))
    .filter((res): res is { success: true; data: string } => res.success)
    .map((res) => res.data);

  return Array.from(new Set(parsed)).slice(0, MAX_TAGS_COUNT);
}
