import { z } from "zod";

export const MAX_TITLE_LENGTH = 200;
export const MAX_TAGS_COUNT = 20;
export const MAX_TAG_LENGTH = 50;

export const uuidSchema = z.string().uuid();

export const titleSchema = z
  .string()
  .trim()
  .min(1, "Title is required.")
  .max(MAX_TITLE_LENGTH, `Title must be at most ${MAX_TITLE_LENGTH} characters.`);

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
