import {
  DATE_FILTER_SUGGESTIONS,
  dedupeAndNormalizeTokens,
  EXT_FILTER_SUGGESTIONS,
  type FilterValueSuggestion,
  formatTokenValue,
  HAS_FILTER_SUGGESTIONS,
  type InvalidSearchToken,
  IS_FILTER_SUGGESTIONS,
  parseSearchInput,
  SEARCH_FILTER_DEFINITIONS,
  type SearchFilterDefinition,
  type SearchFilterKey,
  type SearchToken,
  serializeSearchQuery,
} from "@/lib/searchParser";

export const DEFAULT_RECENT_SEARCHES_KEY = "codingclub-recent-searches-v1";
export const MAX_RECENT_SEARCHES = 5;

export type PopoverMode = "key-select" | "value-autocomplete";

export type PopoverOption =
  | {
      kind: "search-action";
      id: string;
      label: string;
      queryText: string;
    }
  | {
      kind: "filter-key";
      id: string;
      definition: SearchFilterDefinition;
    }
  | {
      kind: "filter-value";
      id: string;
      filterKey: SearchFilterKey;
      suggestion: FilterValueSuggestion;
    }
  | {
      kind: "recent-search";
      id: string;
      rawQuery: string;
    };

export type PopoverViewModel = {
  mode: PopoverMode;
  activeKey: SearchFilterKey | null;
  sectionTitle: string;
  helperText?: string;
  options: PopoverOption[];
  defaultHighlightedIndex: number;
};

export function extractCommittedTokensOnInputChange(
  rawInput: string,
  cursorIndex: number,
  existingTokens: SearchToken[],
): {
  nextTokens: SearchToken[];
  nextInputText: string;
  tokensAdded: boolean;
  invalidTokens: InvalidSearchToken[];
} {
  const parsed = parseSearchInput(rawInput, {
    cursorIndex,
    commitTrailingTokens: false,
  });

  if (parsed.tokens.length === 0) {
    return {
      nextTokens: existingTokens,
      nextInputText: rawInput,
      tokensAdded: false,
      invalidTokens: parsed.invalidTokens,
    };
  }

  const nextTokens = dedupeAndNormalizeTokens([
    ...existingTokens,
    ...parsed.tokens,
  ]);
  const hasTrailingSpace = /\s$/.test(rawInput);

  const pieces: string[] = [];
  if (parsed.freeText) {
    pieces.push(parsed.freeText);
  }
  if (parsed.activeToken) {
    const rawDraft = rawInput.slice(
      parsed.activeToken.start,
      parsed.activeToken.end,
    );
    if (rawDraft) {
      pieces.push(rawDraft);
    }
  }
  for (const invalid of parsed.invalidTokens) {
    pieces.push(`${invalid.key}:${formatTokenValue(invalid.rawValue)}`);
  }

  let nextInputText = pieces.join(" ");
  if (hasTrailingSpace && nextInputText && !parsed.activeToken) {
    nextInputText += " ";
  }

  return {
    nextTokens,
    nextInputText,
    tokensAdded: true,
    invalidTokens: parsed.invalidTokens,
  };
}

export function applySelectedKeyToInput(
  rawInput: string,
  key: SearchFilterKey,
  activeKeyDraft: { start: number; end: number } | null,
): { nextText: string; cursorPosition: number } {
  const prefixToken = `${key}:`;
  if (!activeKeyDraft) {
    const trimmed = rawInput.trimEnd();
    const nextText = trimmed ? `${trimmed} ${prefixToken}` : prefixToken;
    return { nextText, cursorPosition: nextText.length };
  }

  const before = rawInput.slice(0, activeKeyDraft.start);
  const after = rawInput.slice(activeKeyDraft.end);
  const cleanAfter = after.startsWith(" ") ? after : after ? ` ${after}` : "";
  const nextText = `${before}${prefixToken}${cleanAfter}`;
  return {
    nextText,
    cursorPosition: before.length + prefixToken.length,
  };
}

export function acceptValueSuggestionIntoState(
  rawInput: string,
  tokens: SearchToken[],
  filterKey: SearchFilterKey,
  value: string,
  activeToken: { start: number; end: number } | null,
): { nextTokens: SearchToken[]; nextInputText: string } {
  const nextTokens = dedupeAndNormalizeTokens([
    ...tokens,
    { key: filterKey, value },
  ]);

  if (!activeToken) {
    return { nextTokens, nextInputText: rawInput };
  }

  const before = rawInput.slice(0, activeToken.start).trimEnd();
  const after = rawInput.slice(activeToken.end).trimStart();
  const combined = [before, after].filter(Boolean).join(" ");
  return {
    nextTokens,
    nextInputText: combined ? `${combined} ` : "",
  };
}

export function handleEmptyBackspaceOnPills(
  tokens: SearchToken[],
  armedPillIndex: number | null,
): {
  nextTokens: SearchToken[];
  nextArmedPillIndex: number | null;
  removed: boolean;
} {
  if (tokens.length === 0) {
    return { nextTokens: tokens, nextArmedPillIndex: null, removed: false };
  }

  if (
    armedPillIndex === null ||
    armedPillIndex < 0 ||
    armedPillIndex >= tokens.length
  ) {
    return {
      nextTokens: tokens,
      nextArmedPillIndex: tokens.length - 1,
      removed: false,
    };
  }

  return {
    nextTokens: tokens.filter((_, idx) => idx !== armedPillIndex),
    nextArmedPillIndex: null,
    removed: true,
  };
}

export function moveHighlightIndex(
  currentIndex: number,
  totalItems: number,
  direction: "up" | "down",
): number {
  if (totalItems <= 0) return -1;
  if (direction === "down") {
    return currentIndex < 0 ? 0 : (currentIndex + 1) % totalItems;
  }
  return currentIndex <= 0 ? totalItems - 1 : currentIndex - 1;
}

export function getFilterDefinition(
  key: SearchFilterKey,
): SearchFilterDefinition | undefined {
  return SEARCH_FILTER_DEFINITIONS.find((def) => def.key === key);
}

export function buildStaticValueSuggestions(
  key: SearchFilterKey,
  valueQuery: string,
  remoteValues: string[],
  existingTokens: SearchToken[],
): FilterValueSuggestion[] {
  const lowerQuery = valueQuery.trim().toLowerCase();
  const existingSet = new Set(
    existingTokens
      .filter((token) => token.key === key)
      .map((token) => token.value.toLowerCase()),
  );

  const filterAndRank = (
    items: readonly FilterValueSuggestion[],
    limit = 10,
  ) => {
    const available = items.filter(
      (item) =>
        !existingSet.has(item.value.toLowerCase()) &&
        (!lowerQuery ||
          item.value.toLowerCase().includes(lowerQuery) ||
          item.label.toLowerCase().includes(lowerQuery) ||
          item.description.toLowerCase().includes(lowerQuery)),
    );
    const prefix = available.filter((item) =>
      item.value.toLowerCase().startsWith(lowerQuery),
    );
    const rest = available.filter(
      (item) => !item.value.toLowerCase().startsWith(lowerQuery),
    );
    return [...prefix, ...rest].slice(0, limit);
  };

  if (key === "has") {
    return filterAndRank(HAS_FILTER_SUGGESTIONS, 10);
  }
  if (key === "ext") {
    return filterAndRank(EXT_FILTER_SUGGESTIONS, 12);
  }
  if (key === "is") {
    return filterAndRank(IS_FILTER_SUGGESTIONS, 4);
  }
  if (key === "before" || key === "after") {
    return filterAndRank(DATE_FILTER_SUGGESTIONS, 5);
  }

  if (key === "from") {
    const items: FilterValueSuggestion[] = [
      { value: "me", label: "me", description: "Resources uploaded by you" },
      ...remoteValues.map((name) => ({
        value: name,
        label: name,
        description: "Author",
      })),
    ];
    const deduped: FilterValueSuggestion[] = [];
    const seen = new Set<string>();
    for (const item of items) {
      const lower = item.value.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      deduped.push(item);
    }
    return filterAndRank(deduped, 10);
  }

  // `tag`
  return filterAndRank(
    remoteValues.map((name) => ({
      value: name,
      label: name,
      description: "Tag",
    })),
    12,
  );
}

export function buildSearchPopoverModel({
  rawInput,
  cursorIndex,
  tokens,
  remoteValues,
  recentSearches,
}: {
  rawInput: string;
  cursorIndex: number;
  tokens: SearchToken[];
  remoteValues: string[];
  recentSearches: string[];
}): PopoverViewModel {
  const parsed = parseSearchInput(rawInput, {
    cursorIndex,
    commitTrailingTokens: false,
  });

  if (parsed.activeToken) {
    const { key, valueQuery } = parsed.activeToken;
    const def = getFilterDefinition(key);
    const suggestions = buildStaticValueSuggestions(
      key,
      valueQuery,
      remoteValues,
      tokens,
    );

    const options: PopoverOption[] = suggestions.map((suggestion) => ({
      kind: "filter-value",
      id: `val-${key}-${suggestion.value}`,
      filterKey: key,
      suggestion,
    }));

    return {
      mode: "value-autocomplete",
      activeKey: key,
      sectionTitle: def ? `${def.label} ${def.description}` : `${key}:`,
      helperText:
        key === "before" || key === "after"
          ? "Type YYYY-MM-DD, YYYY-MM, today, 7d, or 30d"
          : def?.syntaxExample
            ? `Example: ${def.syntaxExample}`
            : undefined,
      options,
      defaultHighlightedIndex: options.length > 0 ? 0 : -1,
    };
  }

  const options: PopoverOption[] = [];
  const trimmedFree = parsed.freeText.trim();
  if (trimmedFree) {
    options.push({
      kind: "search-action",
      id: "search-action-free",
      label: trimmedFree,
      queryText: trimmedFree,
    });
  }

  const keyPrefix = parsed.activeKeyDraft?.prefix ?? "";
  const matchingDefs = keyPrefix
    ? SEARCH_FILTER_DEFINITIONS.filter(
        (def) =>
          def.key.startsWith(keyPrefix) ||
          def.aliases.some((alias) => alias.startsWith(keyPrefix)),
      )
    : SEARCH_FILTER_DEFINITIONS;

  for (const definition of matchingDefs) {
    options.push({
      kind: "filter-key",
      id: `key-${definition.key}`,
      definition,
    });
  }

  if (!trimmedFree && recentSearches.length > 0) {
    for (const recent of recentSearches) {
      options.push({
        kind: "recent-search",
        id: `recent-${recent}`,
        rawQuery: recent,
      });
    }
  }

  return {
    mode: "key-select",
    activeKey: null,
    sectionTitle: "Search Filters",
    options,
    defaultHighlightedIndex: -1,
  };
}

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readRecentSearches(
  storage: StorageLike | null | undefined,
  storageKey = DEFAULT_RECENT_SEARCHES_KEY,
): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is string =>
          typeof item === "string" && item.trim().length > 0,
      )
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function recordRecentSearch(
  storage: StorageLike | null | undefined,
  tokens: SearchToken[],
  freeText: string,
  storageKey = DEFAULT_RECENT_SEARCHES_KEY,
): string[] {
  const serialized = serializeSearchQuery(tokens, freeText).trim();
  if (!serialized) {
    return readRecentSearches(storage, storageKey);
  }

  const current = readRecentSearches(storage, storageKey);
  const next = [
    serialized,
    ...current.filter((item) => item !== serialized),
  ].slice(0, MAX_RECENT_SEARCHES);

  if (storage) {
    try {
      storage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore quota / private-browsing storage errors.
    }
  }
  return next;
}

export function clearStoredRecentSearches(
  storage: StorageLike | null | undefined,
  storageKey = DEFAULT_RECENT_SEARCHES_KEY,
): string[] {
  if (storage) {
    try {
      storage.removeItem(storageKey);
    } catch {
      // Ignore storage errors.
    }
  }
  return [];
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName;
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }
  return target.isContentEditable;
}
