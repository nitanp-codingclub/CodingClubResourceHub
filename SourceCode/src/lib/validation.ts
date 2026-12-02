import { z } from "zod";
import {
  MAX_AUTHOR_FILTER_LENGTH,
  MAX_FILTERS_PER_KIND,
  MAX_SEARCH_QUERY_LENGTH,
  parseDateFilterBoundary,
  parseSearchInput,
  SEARCH_SORT_OPTIONS,
  type SearchFilterKey,
  type SearchSortOption,
  type StructuredSearchFilters,
  tokensToStructuredFilters,
  validateSearchToken,
} from "./searchParser";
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

const searchQueryTextSchema = z
  .string()
  .trim()
  .max(
    MAX_SEARCH_QUERY_LENGTH,
    `Search query must be at most ${MAX_SEARCH_QUERY_LENGTH} characters.`,
  );

const searchSortSchema = z.enum(SEARCH_SORT_OPTIONS);

const suggestionsQuerySchema = z.object({
  kind: z.enum(["tag", "from"]),
  q: z
    .string()
    .trim()
    .max(
      MAX_AUTHOR_FILTER_LENGTH,
      `Suggestion query must be at most ${MAX_AUTHOR_FILTER_LENGTH} characters.`,
    )
    .optional()
    .default(""),
  limit: z.number().int().min(1).max(20).optional().default(10),
});

function readNonEmptySearchValues(
  searchParams: URLSearchParams,
  keys: readonly string[],
): string[] {
  const values: string[] = [];
  for (const key of keys) {
    for (const raw of searchParams.getAll(key)) {
      const trimmed = raw.trim();
      if (trimmed) {
        values.push(trimmed);
      }
    }
  }
  return values;
}

function validateParamTokenList(
  key: SearchFilterKey,
  rawValues: string[],
): { ok: true; values: string[] } | { ok: false; error: string } {
  if (rawValues.length > MAX_FILTERS_PER_KIND) {
    return {
      ok: false,
      error: `You can specify at most ${MAX_FILTERS_PER_KIND} ${key}: filters.`,
    };
  }

  const normalized: string[] = [];
  for (const raw of rawValues) {
    const check = validateSearchToken(key, raw);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    normalized.push(check.value);
  }
  return { ok: true, values: normalized };
}

export function parseResourceSearchParams(
  request: Request,
):
  | { ok: true; filters: StructuredSearchFilters }
  | { ok: false; error: string } {
  const { searchParams } = new URL(request.url);

  const rawQParam = searchParams.get("q");
  let q = "";
  if (rawQParam !== null) {
    const parsedQ = searchQueryTextSchema.safeParse(rawQParam);
    if (!parsedQ.success) {
      return {
        ok: false,
        error:
          parsedQ.error.issues[0]?.message ?? "Invalid search query parameter.",
      };
    }
    q = parsedQ.data;
  }

  const parsedInline = parseSearchInput(q, { commitTrailingTokens: true });
  if (parsedInline.invalidTokens.length > 0) {
    return {
      ok: false,
      error: parsedInline.invalidTokens[0].error,
    };
  }

  const fromCheck = validateParamTokenList(
    "from",
    readNonEmptySearchValues(searchParams, ["from", "author"]),
  );
  if (!fromCheck.ok) return fromCheck;

  const tagCheck = validateParamTokenList(
    "tag",
    readNonEmptySearchValues(searchParams, ["tag", "tags"]),
  );
  if (!tagCheck.ok) return tagCheck;

  const hasCheck = validateParamTokenList(
    "has",
    readNonEmptySearchValues(searchParams, ["has"]),
  );
  if (!hasCheck.ok) return hasCheck;

  const extCheck = validateParamTokenList(
    "ext",
    readNonEmptySearchValues(searchParams, ["ext", "type"]),
  );
  if (!extCheck.ok) return extCheck;

  const isCheck = validateParamTokenList(
    "is",
    readNonEmptySearchValues(searchParams, ["is", "in"]),
  );
  if (!isCheck.ok) return isCheck;

  const rawAfter = searchParams.get("after")?.trim();
  let after: string | undefined;
  if (rawAfter) {
    if (!parseDateFilterBoundary(rawAfter, "after")) {
      return {
        ok: false,
        error: `Invalid after: date "${rawAfter}". Use YYYY-MM-DD, YYYY-MM, YYYY, today, 7d, or 30d.`,
      };
    }
    after = rawAfter.toLowerCase();
  }

  const rawBefore = searchParams.get("before")?.trim();
  let before: string | undefined;
  if (rawBefore) {
    if (!parseDateFilterBoundary(rawBefore, "before")) {
      return {
        ok: false,
        error: `Invalid before: date "${rawBefore}". Use YYYY-MM-DD, YYYY-MM, YYYY, today, 7d, or 30d.`,
      };
    }
    before = rawBefore.toLowerCase();
  }

  const rawSort = searchParams.get("sort")?.trim().toLowerCase();
  let sort: SearchSortOption | undefined;
  if (rawSort) {
    const parsedSort = searchSortSchema.safeParse(rawSort);
    if (!parsedSort.success) {
      return {
        ok: false,
        error: `Unsupported sort option "${rawSort}".`,
      };
    }
    sort = parsedSort.data;
  }

  const explicitTokens = [
    ...fromCheck.values.map((value) => ({ key: "from" as const, value })),
    ...tagCheck.values.map((value) => ({ key: "tag" as const, value })),
    ...hasCheck.values.map((value) => ({ key: "has" as const, value })),
    ...extCheck.values.map((value) => ({ key: "ext" as const, value })),
    ...isCheck.values.map((value) => ({ key: "is" as const, value })),
    ...(after ? [{ key: "after" as const, value: after }] : []),
    ...(before ? [{ key: "before" as const, value: before }] : []),
  ];

  return {
    ok: true,
    filters: tokensToStructuredFilters(explicitTokens, q, sort),
  };
}

export function parseSuggestionsParams(request: Request):
  | {
      ok: true;
      kind: "tag" | "from";
      q: string;
      limit: number;
    }
  | { ok: false; error: string } {
  const { searchParams } = new URL(request.url);
  const rawLimit = searchParams.get("limit");
  let parsedLimitNum: number | undefined;
  if (rawLimit !== null && rawLimit.trim() !== "") {
    if (!/^\d+$/.test(rawLimit.trim())) {
      return { ok: false, error: "Invalid limit parameter." };
    }
    parsedLimitNum = Number.parseInt(rawLimit.trim(), 10);
  }

  const parsed = suggestionsQuerySchema.safeParse({
    kind: searchParams.get("kind"),
    q: searchParams.get("q") ?? "",
    limit: parsedLimitNum,
  });

  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Invalid suggestion query parameters.",
    };
  }

  return {
    ok: true,
    kind: parsed.data.kind,
    q: parsed.data.q,
    limit: parsed.data.limit,
  };
}
