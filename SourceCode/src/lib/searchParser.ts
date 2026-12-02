import { ALLOWED_EXTENSION_NAMES, MAX_TAG_LENGTH } from "@/lib/uploadRules";

export const MAX_SEARCH_QUERY_LENGTH = 500;
export const MAX_AUTHOR_FILTER_LENGTH = 120;
export const MAX_FILTERS_PER_KIND = 20;

export const SEARCH_FILTER_KEYS = [
  "from",
  "tag",
  "has",
  "ext",
  "before",
  "after",
  "is",
] as const;

export type SearchFilterKey = (typeof SEARCH_FILTER_KEYS)[number];

export const HAS_FILTER_VALUES = [
  "file",
  "link",
  "pdf",
  "image",
  "doc",
  "ppt",
  "sheet",
  "code",
  "archive",
  "text",
] as const;

export type HasFilterValue = (typeof HAS_FILTER_VALUES)[number];

export const IS_FILTER_VALUES = ["saved", "mine"] as const;

export type IsFilterValue = (typeof IS_FILTER_VALUES)[number];

export const DATE_PRESET_VALUES = ["today", "7d", "30d"] as const;

export type DatePresetValue = (typeof DATE_PRESET_VALUES)[number];

export const SEARCH_SORT_OPTIONS = [
  "newest",
  "title-asc",
  "title-desc",
] as const;

export type SearchSortOption = (typeof SEARCH_SORT_OPTIONS)[number];

export type SearchFilterDefinition = {
  key: SearchFilterKey;
  aliases: readonly string[];
  label: string;
  description: string;
  syntaxExample: string;
  repeatable: boolean;
  valueHint: string;
};

export const SEARCH_FILTER_DEFINITIONS: readonly SearchFilterDefinition[] = [
  {
    key: "from",
    aliases: ["author"],
    label: "from:",
    description: "Filter by uploader name",
    syntaxExample: 'from:"John Doe"',
    repeatable: true,
    valueHint: "author name or me",
  },
  {
    key: "tag",
    aliases: [],
    label: "tag:",
    description: "Match resources with tag",
    syntaxExample: 'tag:"operating systems"',
    repeatable: true,
    valueHint: "tag name",
  },
  {
    key: "has",
    aliases: [],
    label: "has:",
    description: "Contains file, link, or media type",
    syntaxExample: "has:pdf",
    repeatable: true,
    valueHint: "file, link, pdf, image, code...",
  },
  {
    key: "ext",
    aliases: ["type"],
    label: "ext:",
    description: "Match specific file extension",
    syntaxExample: "ext:py",
    repeatable: true,
    valueHint: "pdf, py, docx, csv...",
  },
  {
    key: "before",
    aliases: [],
    label: "before:",
    description: "Uploaded on or before date",
    syntaxExample: "before:2026-12-01",
    repeatable: false,
    valueHint: "YYYY-MM-DD, today, 7d, 30d",
  },
  {
    key: "after",
    aliases: [],
    label: "after:",
    description: "Uploaded on or after date",
    syntaxExample: "after:7d",
    repeatable: false,
    valueHint: "YYYY-MM-DD, today, 7d, 30d",
  },
  {
    key: "is",
    aliases: ["in"],
    label: "is:",
    description: "Scope to saved or your uploads",
    syntaxExample: "is:saved",
    repeatable: true,
    valueHint: "saved, mine",
  },
] as const;

export type FilterValueSuggestion = {
  value: string;
  label: string;
  description: string;
};

export const HAS_FILTER_SUGGESTIONS: readonly FilterValueSuggestion[] = [
  { value: "file", label: "file", description: "Any uploaded file" },
  { value: "link", label: "link", description: "External web link" },
  { value: "pdf", label: "pdf", description: "PDF document" },
  { value: "image", label: "image", description: "PNG, JPG, GIF, WEBP" },
  { value: "doc", label: "doc", description: "Word / ODT document" },
  { value: "ppt", label: "ppt", description: "Slides / PowerPoint" },
  { value: "sheet", label: "sheet", description: "Excel / ODS / CSV sheet" },
  { value: "code", label: "code", description: "Source code & notebooks" },
  { value: "archive", label: "archive", description: "ZIP, TAR, GZ archive" },
  { value: "text", label: "text", description: "TXT or Markdown notes" },
];

export const IS_FILTER_SUGGESTIONS: readonly FilterValueSuggestion[] = [
  { value: "saved", label: "saved", description: "Resources you bookmarked" },
  { value: "mine", label: "mine", description: "Resources you uploaded" },
];

export const DATE_FILTER_SUGGESTIONS: readonly FilterValueSuggestion[] = [
  { value: "today", label: "today", description: "Today (UTC)" },
  { value: "7d", label: "7d", description: "7 days ago" },
  { value: "30d", label: "30d", description: "30 days ago" },
];

export const EXT_FILTER_SUGGESTIONS: readonly FilterValueSuggestion[] =
  ALLOWED_EXTENSION_NAMES.map((ext) => ({
    value: ext,
    label: ext,
    description: `.${ext} file`,
  }));

const FILTER_KEY_ALIAS_MAP: Record<string, SearchFilterKey> = {
  from: "from",
  author: "from",
  tag: "tag",
  has: "has",
  ext: "ext",
  type: "ext",
  before: "before",
  after: "after",
  is: "is",
  in: "is",
};

const HAS_VALUE_ALIASES: Record<string, HasFilterValue> = {
  file: "file",
  files: "file",
  link: "link",
  links: "link",
  url: "link",
  pdf: "pdf",
  image: "image",
  images: "image",
  img: "image",
  doc: "doc",
  docs: "doc",
  document: "doc",
  ppt: "ppt",
  pptx: "ppt",
  slides: "ppt",
  slide: "ppt",
  sheet: "sheet",
  sheets: "sheet",
  xls: "sheet",
  xlsx: "sheet",
  csv: "sheet",
  spreadsheet: "sheet",
  code: "code",
  archive: "archive",
  zip: "archive",
  text: "text",
  notes: "text",
  md: "text",
};

const IS_VALUE_ALIASES: Record<string, IsFilterValue> = {
  saved: "saved",
  bookmarked: "saved",
  mine: "mine",
  me: "mine",
  uploaded: "mine",
};

const EXTENSION_REGEX = /^[a-z0-9]{1,12}$/;
const ISO_YEAR_REGEX = /^(\d{4})$/;
const ISO_MONTH_REGEX = /^(\d{4})-(\d{2})$/;
const ISO_DAY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function resolveFilterKey(rawKey: string): SearchFilterKey | null {
  const normalized = rawKey.trim().toLowerCase();
  if (!normalized || normalized.includes("/")) return null;
  return FILTER_KEY_ALIAS_MAP[normalized] ?? null;
}

function daysInUtcMonth(year: number, monthIndexZeroBased: number): number {
  return new Date(Date.UTC(year, monthIndexZeroBased + 1, 0)).getUTCDate();
}

export function parseDateFilterBoundary(
  rawValue: string,
  bound: "after" | "before",
  now: Date = new Date(),
): Date | null {
  const value = rawValue.trim().toLowerCase();
  if (!value) return null;

  if (value === "today") {
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    const day = now.getUTCDate();
    return bound === "after"
      ? new Date(Date.UTC(year, month, day, 0, 0, 0, 0))
      : new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
  }

  if (value === "7d" || value === "30d") {
    const days = value === "7d" ? 7 : 30;
    return new Date(now.getTime() - days * 86_400_000);
  }

  const dayMatch = ISO_DAY_REGEX.exec(value);
  if (dayMatch) {
    const year = Number.parseInt(dayMatch[1], 10);
    const month = Number.parseInt(dayMatch[2], 10) - 1;
    const day = Number.parseInt(dayMatch[3], 10);
    if (
      month < 0 ||
      month > 11 ||
      day < 1 ||
      day > daysInUtcMonth(year, month)
    ) {
      return null;
    }
    return bound === "after"
      ? new Date(Date.UTC(year, month, day, 0, 0, 0, 0))
      : new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
  }

  const monthMatch = ISO_MONTH_REGEX.exec(value);
  if (monthMatch) {
    const year = Number.parseInt(monthMatch[1], 10);
    const month = Number.parseInt(monthMatch[2], 10) - 1;
    if (month < 0 || month > 11) {
      return null;
    }
    const lastDay = daysInUtcMonth(year, month);
    return bound === "after"
      ? new Date(Date.UTC(year, month, 1, 0, 0, 0, 0))
      : new Date(Date.UTC(year, month, lastDay, 23, 59, 59, 999));
  }

  const yearMatch = ISO_YEAR_REGEX.exec(value);
  if (yearMatch) {
    const year = Number.parseInt(yearMatch[1], 10);
    if (year < 1970 || year > 2100) {
      return null;
    }
    return bound === "after"
      ? new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0))
      : new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
  }

  return null;
}

export type TokenValidationResult =
  | { ok: true; value: string }
  | { ok: false; error: string };

export function validateSearchToken(
  key: SearchFilterKey,
  rawValue: string,
): TokenValidationResult {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { ok: false, error: `Enter a value after ${key}:.` };
  }

  if (key === "from") {
    if (trimmed.length > MAX_AUTHOR_FILTER_LENGTH) {
      return {
        ok: false,
        error: `Author filter must be at most ${MAX_AUTHOR_FILTER_LENGTH} characters.`,
      };
    }
    return { ok: true, value: trimmed.toLowerCase() === "me" ? "me" : trimmed };
  }

  if (key === "tag") {
    const normalized = trimmed.toLowerCase();
    if (normalized.length > MAX_TAG_LENGTH) {
      return {
        ok: false,
        error: `Tag filter must be at most ${MAX_TAG_LENGTH} characters.`,
      };
    }
    return { ok: true, value: normalized };
  }

  if (key === "has") {
    const mapped = HAS_VALUE_ALIASES[trimmed.toLowerCase()];
    if (!mapped) {
      return {
        ok: false,
        error: `Unsupported has: value "${trimmed}". Try file, link, pdf, image, doc, ppt, sheet, code, archive, or text.`,
      };
    }
    return { ok: true, value: mapped };
  }

  if (key === "ext") {
    const cleaned = trimmed.replace(/^\.+/, "").toLowerCase();
    if (!EXTENSION_REGEX.test(cleaned)) {
      return {
        ok: false,
        error: `Invalid extension "${trimmed}".`,
      };
    }
    return { ok: true, value: cleaned };
  }

  if (key === "before" || key === "after") {
    const parsed = parseDateFilterBoundary(trimmed, key);
    if (!parsed) {
      return {
        ok: false,
        error: `Invalid ${key}: date "${trimmed}". Use YYYY-MM-DD, YYYY-MM, YYYY, today, 7d, or 30d.`,
      };
    }
    return { ok: true, value: trimmed.toLowerCase() };
  }

  const mappedIs = IS_VALUE_ALIASES[trimmed.toLowerCase()];
  if (!mappedIs) {
    return {
      ok: false,
      error: `Unsupported is: value "${trimmed}". Use saved or mine.`,
    };
  }
  return { ok: true, value: mappedIs };
}

export type SearchToken = {
  key: SearchFilterKey;
  value: string;
  rawKey?: string;
};

export type InvalidSearchToken = {
  key: SearchFilterKey;
  rawValue: string;
  error: string;
};

export type ActiveTokenDraft = {
  key: SearchFilterKey;
  valueQuery: string;
  quoted: boolean;
  start: number;
  end: number;
};

export type ActiveKeyDraft = {
  prefix: string;
  start: number;
  end: number;
};

export type ParsedSearchInput = {
  tokens: SearchToken[];
  invalidTokens: InvalidSearchToken[];
  freeText: string;
  textTerms: string[];
  activeToken: ActiveTokenDraft | null;
  activeKeyDraft: ActiveKeyDraft | null;
};

type RawSegment = {
  start: number;
  end: number;
  raw: string;
  unquotedText: string;
  quotedWhole: boolean;
  hasUnclosedQuote: boolean;
  filterKey: SearchFilterKey | null;
  rawFilterKey: string | null;
  filterValue: string;
  valueWasQuoted: boolean;
};

function scanSegments(input: string): RawSegment[] {
  const segments: RawSegment[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    while (i < len && /\s/.test(input[i])) {
      i += 1;
    }
    if (i >= len) break;

    const start = i;
    const firstChar = input[i];

    // Standalone quoted free-text phrase: "graph theory"
    if (firstChar === '"' || firstChar === "'") {
      const quoteChar = firstChar;
      i += 1;
      let text = "";
      let closed = false;
      while (i < len) {
        const ch = input[i];
        if (ch === "\\" && i + 1 < len) {
          text += input[i + 1];
          i += 2;
          continue;
        }
        if (ch === quoteChar) {
          closed = true;
          i += 1;
          break;
        }
        text += ch;
        i += 1;
      }
      // Consume any stray non-whitespace attached immediately after closing quote.
      while (i < len && !/\s/.test(input[i])) {
        text += input[i];
        i += 1;
      }
      segments.push({
        start,
        end: i,
        raw: input.slice(start, i),
        unquotedText: text,
        quotedWhole: true,
        hasUnclosedQuote: !closed,
        filterKey: null,
        rawFilterKey: null,
        filterValue: "",
        valueWasQuoted: false,
      });
      continue;
    }

    // Read up to colon or whitespace to test if this begins with a known filter key.
    let colonPos = -1;
    let scanPos = i;
    while (scanPos < len && !/\s/.test(input[scanPos])) {
      if (input[scanPos] === ":") {
        colonPos = scanPos;
        break;
      }
      if (input[scanPos] === '"' || input[scanPos] === "'") {
        break;
      }
      scanPos += 1;
    }

    if (colonPos > start) {
      const candidateKey = input.slice(start, colonPos);
      const resolvedKey = resolveFilterKey(candidateKey);
      const nextAfterColon = input[colonPos + 1];

      // Avoid misparsing schemes like "http://..." even if a prefix ever matched.
      if (resolvedKey && nextAfterColon !== "/") {
        i = colonPos + 1;
        let value = "";
        let valueWasQuoted = false;
        let hasUnclosedQuote = false;

        if (i < len && (input[i] === '"' || input[i] === "'")) {
          valueWasQuoted = true;
          const quoteChar = input[i];
          i += 1;
          let closed = false;
          while (i < len) {
            const ch = input[i];
            if (ch === "\\" && i + 1 < len) {
              value += input[i + 1];
              i += 2;
              continue;
            }
            if (ch === quoteChar) {
              closed = true;
              i += 1;
              break;
            }
            value += ch;
            i += 1;
          }
          hasUnclosedQuote = !closed;
        } else {
          while (i < len && !/\s/.test(input[i])) {
            value += input[i];
            i += 1;
          }
        }

        const raw = input.slice(start, i);
        segments.push({
          start,
          end: i,
          raw,
          unquotedText: raw,
          quotedWhole: false,
          hasUnclosedQuote,
          filterKey: resolvedKey,
          rawFilterKey: candidateKey,
          filterValue: value,
          valueWasQuoted,
        });
        continue;
      }
    }

    // Plain unquoted token (may contain colons like `10:30` or `https://example.com`).
    let text = "";
    while (i < len && !/\s/.test(input[i])) {
      text += input[i];
      i += 1;
    }
    const raw = input.slice(start, i);
    segments.push({
      start,
      end: i,
      raw,
      unquotedText: text,
      quotedWhole: false,
      hasUnclosedQuote: false,
      filterKey: null,
      rawFilterKey: null,
      filterValue: "",
      valueWasQuoted: false,
    });
  }

  return segments;
}

export function dedupeAndNormalizeTokens(
  rawTokens: SearchToken[],
): SearchToken[] {
  const result: SearchToken[] = [];
  const seen = new Set<string>();

  for (const token of rawTokens) {
    const validated = validateSearchToken(token.key, token.value);
    if (!validated.ok) continue;

    if (token.key === "before" || token.key === "after") {
      const existingIndex = result.findIndex((item) => item.key === token.key);
      const nextToken: SearchToken = {
        key: token.key,
        value: validated.value,
        rawKey: token.rawKey,
      };
      if (existingIndex >= 0) {
        result[existingIndex] = nextToken;
      } else {
        result.push(nextToken);
      }
      continue;
    }

    const dedupeKey = `${token.key}:${validated.value.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    result.push({
      key: token.key,
      value: validated.value,
      rawKey: token.rawKey,
    });
  }

  return result;
}

export type ParseSearchInputOptions = {
  /** Cursor offset within `input` (defaults to `input.length`). */
  cursorIndex?: number;
  /** When true, commits trailing `key:value` drafts directly into `tokens` (e.g. on Submit / SSR). */
  commitTrailingTokens?: boolean;
};

export function parseSearchInput(
  input: string,
  options: ParseSearchInputOptions = {},
): ParsedSearchInput {
  const clampedInput = input.slice(0, MAX_SEARCH_QUERY_LENGTH * 2);
  const cursorIndex = Math.max(
    0,
    Math.min(options.cursorIndex ?? clampedInput.length, clampedInput.length),
  );
  const commitTrailingTokens = options.commitTrailingTokens ?? false;

  const segments = scanSegments(clampedInput);
  const rawTokens: SearchToken[] = [];
  const invalidTokens: InvalidSearchToken[] = [];
  const freeRawSegments: string[] = [];
  const textTerms: string[] = [];

  let activeToken: ActiveTokenDraft | null = null;
  let activeKeyDraft: ActiveKeyDraft | null = null;

  for (let idx = 0; idx < segments.length; idx += 1) {
    const seg = segments[idx];
    const isAtCursor = cursorIndex >= seg.start && cursorIndex <= seg.end;
    const isLastWithoutTrailingSpace =
      idx === segments.length - 1 &&
      seg.end === clampedInput.length &&
      cursorIndex === clampedInput.length;

    const keepAsLiveTokenDraft =
      !commitTrailingTokens &&
      seg.filterKey !== null &&
      (seg.hasUnclosedQuote || isAtCursor || isLastWithoutTrailingSpace);

    if (seg.filterKey !== null) {
      if (keepAsLiveTokenDraft) {
        activeToken = {
          key: seg.filterKey,
          valueQuery: seg.filterValue,
          quoted: seg.valueWasQuoted,
          start: seg.start,
          end: seg.end,
        };
        continue;
      }

      if (!seg.filterValue.trim()) {
        // Ignore empty abandoned prefixes such as `tag: ` once committed.
        continue;
      }

      const validated = validateSearchToken(seg.filterKey, seg.filterValue);
      if (validated.ok) {
        rawTokens.push({
          key: seg.filterKey,
          value: validated.value,
          rawKey: seg.rawFilterKey ?? undefined,
        });
      } else {
        invalidTokens.push({
          key: seg.filterKey,
          rawValue: seg.filterValue,
          error: validated.error,
        });
      }
      continue;
    }

    // Check if an unquoted non-filter segment under the cursor matches a partial filter key prefix.
    if (
      !commitTrailingTokens &&
      !seg.quotedWhole &&
      isAtCursor &&
      /^[a-zA-Z]+$/.test(seg.raw)
    ) {
      const lower = seg.raw.toLowerCase();
      const matchesKey = SEARCH_FILTER_DEFINITIONS.some(
        (def) =>
          def.key.startsWith(lower) ||
          def.aliases.some((alias) => alias.startsWith(lower)),
      );
      if (matchesKey) {
        activeKeyDraft = {
          prefix: lower,
          start: seg.start,
          end: seg.end,
        };
      }
    }

    freeRawSegments.push(seg.raw);
    const trimmedTerm = seg.unquotedText.trim();
    if (trimmedTerm) {
      textTerms.push(trimmedTerm);
    }
  }

  return {
    tokens: dedupeAndNormalizeTokens(rawTokens),
    invalidTokens,
    freeText: freeRawSegments.join(" "),
    textTerms,
    activeToken,
    activeKeyDraft,
  };
}

export function formatTokenValue(value: string): string {
  const needsQuotes = value.length === 0 || /[\s"'\\]/.test(value);
  if (!needsQuotes) {
    return value;
  }
  const escaped = value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${escaped}"`;
}

export function serializeSearchToken(token: SearchToken): string {
  return `${token.key}:${formatTokenValue(token.value)}`;
}

export function serializeSearchQuery(
  tokens: SearchToken[],
  freeText = "",
): string {
  const parts = dedupeAndNormalizeTokens(tokens).map(serializeSearchToken);
  const trimmedFreeText = freeText.trim();
  if (trimmedFreeText) {
    parts.push(trimmedFreeText);
  }
  return parts.join(" ");
}

export type StructuredSearchFilters = {
  q: string;
  textTerms: string[];
  from: string[];
  tags: string[];
  has: HasFilterValue[];
  ext: string[];
  before?: string;
  after?: string;
  is: IsFilterValue[];
  sort?: SearchSortOption;
};

export function createEmptySearchFilters(): StructuredSearchFilters {
  return {
    q: "",
    textTerms: [],
    from: [],
    tags: [],
    has: [],
    ext: [],
    is: [],
  };
}

export function tokensToStructuredFilters(
  tokens: SearchToken[],
  freeText = "",
  sort?: SearchSortOption,
): StructuredSearchFilters {
  const parsedFreeText = parseSearchInput(freeText, {
    commitTrailingTokens: true,
  });
  const combinedTokens = dedupeAndNormalizeTokens([
    ...tokens,
    ...parsedFreeText.tokens,
  ]);

  const filters = createEmptySearchFilters();
  filters.q = parsedFreeText.freeText;
  filters.textTerms = parsedFreeText.textTerms;
  if (sort) {
    filters.sort = sort;
  }

  for (const token of combinedTokens) {
    switch (token.key) {
      case "from":
        if (filters.from.length < MAX_FILTERS_PER_KIND) {
          filters.from.push(token.value);
        }
        break;
      case "tag":
        if (filters.tags.length < MAX_FILTERS_PER_KIND) {
          filters.tags.push(token.value);
        }
        break;
      case "has":
        if (filters.has.length < MAX_FILTERS_PER_KIND) {
          filters.has.push(token.value as HasFilterValue);
        }
        break;
      case "ext":
        if (filters.ext.length < MAX_FILTERS_PER_KIND) {
          filters.ext.push(token.value);
        }
        break;
      case "before":
        filters.before = token.value;
        break;
      case "after":
        filters.after = token.value;
        break;
      case "is":
        if (filters.is.length < MAX_FILTERS_PER_KIND) {
          filters.is.push(token.value as IsFilterValue);
        }
        break;
    }
  }

  return filters;
}

export function structuredFiltersToTokens(filters: StructuredSearchFilters): {
  tokens: SearchToken[];
  freeText: string;
} {
  const rawTokens: SearchToken[] = [];

  for (const value of filters.from) {
    rawTokens.push({ key: "from", value });
  }
  for (const value of filters.tags) {
    rawTokens.push({ key: "tag", value });
  }
  for (const value of filters.has) {
    rawTokens.push({ key: "has", value });
  }
  for (const value of filters.ext) {
    rawTokens.push({ key: "ext", value });
  }
  if (filters.after) {
    rawTokens.push({ key: "after", value: filters.after });
  }
  if (filters.before) {
    rawTokens.push({ key: "before", value: filters.before });
  }
  for (const value of filters.is) {
    rawTokens.push({ key: "is", value });
  }

  return {
    tokens: dedupeAndNormalizeTokens(rawTokens),
    freeText: filters.q.trim(),
  };
}

export function searchFiltersToUrlParams(
  filters: StructuredSearchFilters,
): URLSearchParams {
  const params = new URLSearchParams();
  const trimmedQ = filters.q.trim();
  if (trimmedQ) {
    params.set("q", trimmedQ);
  }
  for (const value of filters.from) {
    params.append("from", value);
  }
  for (const value of filters.tags) {
    params.append("tag", value);
  }
  for (const value of filters.has) {
    params.append("has", value);
  }
  for (const value of filters.ext) {
    params.append("ext", value);
  }
  if (filters.after) {
    params.set("after", filters.after);
  }
  if (filters.before) {
    params.set("before", filters.before);
  }
  for (const value of filters.is) {
    params.append("is", value);
  }
  if (filters.sort && filters.sort !== "newest") {
    params.set("sort", filters.sort);
  }
  return params;
}

export type RawSearchParamsInput =
  | URLSearchParams
  | Record<string, string | string[] | undefined>;

function readParamValues(input: RawSearchParamsInput, key: string): string[] {
  if (input instanceof URLSearchParams) {
    return input.getAll(key);
  }
  const value = input[key];
  if (Array.isArray(value)) return value;
  return typeof value === "string" ? [value] : [];
}

export function urlParamsToSearchFilters(
  input: RawSearchParamsInput,
): StructuredSearchFilters {
  const qValues = readParamValues(input, "q");
  const rawQ = (qValues[0] ?? "").trim().slice(0, MAX_SEARCH_QUERY_LENGTH);

  const tokens: SearchToken[] = [];

  for (const raw of [
    ...readParamValues(input, "from"),
    ...readParamValues(input, "author"),
  ]) {
    tokens.push({ key: "from", value: raw });
  }

  for (const raw of [
    ...readParamValues(input, "tag"),
    ...readParamValues(input, "tags"),
  ]) {
    tokens.push({ key: "tag", value: raw });
  }

  for (const raw of readParamValues(input, "has")) {
    tokens.push({ key: "has", value: raw });
  }

  for (const raw of [
    ...readParamValues(input, "ext"),
    ...readParamValues(input, "type"),
  ]) {
    tokens.push({ key: "ext", value: raw });
  }

  for (const raw of readParamValues(input, "after")) {
    tokens.push({ key: "after", value: raw });
  }

  for (const raw of readParamValues(input, "before")) {
    tokens.push({ key: "before", value: raw });
  }

  for (const raw of [
    ...readParamValues(input, "is"),
    ...readParamValues(input, "in"),
  ]) {
    tokens.push({ key: "is", value: raw });
  }

  const rawSort = readParamValues(input, "sort")[0]?.trim().toLowerCase();
  const sort = SEARCH_SORT_OPTIONS.includes(rawSort as SearchSortOption)
    ? (rawSort as SearchSortOption)
    : undefined;

  return tokensToStructuredFilters(tokens, rawQ, sort);
}

export function buildBrowseSearchFilters(
  tokens: SearchToken[],
  rawInput: string,
  sort: SearchSortOption,
  commitTrailingTokens: boolean,
): StructuredSearchFilters {
  if (commitTrailingTokens) {
    return tokensToStructuredFilters(tokens, rawInput, sort);
  }
  const liveParsed = parseSearchInput(rawInput, {
    commitTrailingTokens: false,
  });
  return tokensToStructuredFilters(
    [...tokens, ...liveParsed.tokens],
    liveParsed.freeText,
    sort,
  );
}
