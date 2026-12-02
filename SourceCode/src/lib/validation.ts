import { z } from "zod";
import {
  MAX_TAG_LENGTH,
  MAX_TAGS_COUNT,
  MAX_TITLE_LENGTH,
} from "./uploadRules";

export { MAX_TAG_LENGTH, MAX_TAGS_COUNT, MAX_TITLE_LENGTH };
export const DEFAULT_API_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 100;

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
  const offset = Number.isFinite(rawOffset) ? Math.max(0, rawOffset) : 0;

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
  url: z.string().trim().min(1, "Please enter a URL to verify."),
});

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

export function normalizeValidatedTags(rawTags: string[]): string[] {
  const parsed = rawTags
    .map((t) => tagSchema.safeParse(t))
    .filter((res): res is { success: true; data: string } => res.success)
    .map((res) => res.data);

  return Array.from(new Set(parsed)).slice(0, MAX_TAGS_COUNT);
}
