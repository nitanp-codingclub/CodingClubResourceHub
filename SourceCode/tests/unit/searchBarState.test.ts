import { describe, expect, it } from "vitest";
import {
  acceptValueSuggestionIntoState,
  applySelectedKeyToInput,
  buildSearchPopoverModel,
  clearStoredRecentSearches,
  extractCommittedTokensOnInputChange,
  handleEmptyBackspaceOnPills,
  moveHighlightIndex,
  readRecentSearches,
  recordRecentSearch,
  type StorageLike,
} from "@/lib/searchBarState";
import type { SearchToken } from "@/lib/searchParser";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe("Phase 3: searchBarState keyboard, pill, and popover logic", () => {
  it("extracts completed inline tokens into pills while preserving remaining text and trailing spaces", () => {
    const stillTyping = extractCommittedTokensOnInputChange("tag:dsa", 7, []);
    expect(stillTyping.tokensAdded).toBe(false);
    expect(stillTyping.nextTokens).toEqual([]);
    expect(stillTyping.nextInputText).toBe("tag:dsa");

    const completedWithSpace = extractCommittedTokensOnInputChange(
      "graph tag:dsa ",
      14,
      [],
    );
    expect(completedWithSpace.tokensAdded).toBe(true);
    expect(completedWithSpace.nextTokens).toEqual([
      { key: "tag", value: "dsa", rawKey: "tag" },
    ]);
    expect(completedWithSpace.nextInputText).toBe("graph ");

    const pastedQuoted = extractCommittedTokensOnInputChange(
      'from:"John Doe" tag:"operating systems" paging',
      46,
      [],
    );
    expect(pastedQuoted.tokensAdded).toBe(true);
    expect(pastedQuoted.nextTokens).toEqual([
      { key: "from", value: "John Doe", rawKey: "from" },
      { key: "tag", value: "operating systems", rawKey: "tag" },
    ]);
    expect(pastedQuoted.nextInputText).toBe("paging");
  });

  it("handles two-step Backspace pill arming and deletion on empty text", () => {
    const initialTokens: SearchToken[] = [
      { key: "from", value: "Alice" },
      { key: "tag", value: "dsa" },
    ];

    const firstPress = handleEmptyBackspaceOnPills(initialTokens, null);
    expect(firstPress.removed).toBe(false);
    expect(firstPress.nextArmedPillIndex).toBe(1);
    expect(firstPress.nextTokens).toEqual(initialTokens);

    const secondPress = handleEmptyBackspaceOnPills(
      firstPress.nextTokens,
      firstPress.nextArmedPillIndex,
    );
    expect(secondPress.removed).toBe(true);
    expect(secondPress.nextArmedPillIndex).toBeNull();
    expect(secondPress.nextTokens).toEqual([{ key: "from", value: "Alice" }]);

    const emptyAttempt = handleEmptyBackspaceOnPills([], null);
    expect(emptyAttempt.removed).toBe(false);
    expect(emptyAttempt.nextArmedPillIndex).toBeNull();
  });

  it("inserts selected filter keys and accepts autocomplete suggestions without losing text", () => {
    const afterKey = applySelectedKeyToInput("trees ta", "tag", {
      start: 6,
      end: 8,
    });
    expect(afterKey).toEqual({
      nextText: "trees tag:",
      cursorPosition: 10,
    });

    const middleKey = applySelectedKeyToInput("ta graphs", "tag", {
      start: 0,
      end: 2,
    });
    expect(middleKey).toEqual({
      nextText: "tag: graphs",
      cursorPosition: 4,
    });

    const accepted = acceptValueSuggestionIntoState(
      "trees tag:alg",
      [{ key: "has", value: "pdf" }],
      "tag",
      "algorithms",
      { start: 6, end: 13 },
    );
    expect(accepted.nextTokens).toEqual([
      { key: "has", value: "pdf" },
      { key: "tag", value: "algorithms" },
    ]);
    expect(accepted.nextInputText).toBe("trees ");
  });

  it("switches popover modes cleanly between key-select, free-text action, and value-autocomplete", () => {
    const idleModel = buildSearchPopoverModel({
      rawInput: "",
      cursorIndex: 0,
      tokens: [],
      remoteValues: [],
      recentSearches: ["tag:dsa bfs"],
    });
    expect(idleModel.mode).toBe("key-select");
    expect(idleModel.defaultHighlightedIndex).toBe(-1);
    expect(idleModel.options.some((opt) => opt.kind === "filter-key")).toBe(
      true,
    );
    expect(idleModel.options.some((opt) => opt.kind === "recent-search")).toBe(
      true,
    );

    const freeTextModel = buildSearchPopoverModel({
      rawInput: "dijkstra",
      cursorIndex: 8,
      tokens: [],
      remoteValues: [],
      recentSearches: ["tag:dsa bfs"],
    });
    expect(freeTextModel.options[0]).toMatchObject({
      kind: "search-action",
      queryText: "dijkstra",
    });
    // Recent searches are hidden once free text is entered.
    expect(
      freeTextModel.options.some((opt) => opt.kind === "recent-search"),
    ).toBe(false);

    const hasValueModel = buildSearchPopoverModel({
      rawInput: "has:pd",
      cursorIndex: 6,
      tokens: [],
      remoteValues: [],
      recentSearches: [],
    });
    expect(hasValueModel.mode).toBe("value-autocomplete");
    expect(hasValueModel.activeKey).toBe("has");
    expect(hasValueModel.defaultHighlightedIndex).toBe(0);
    expect(hasValueModel.options[0]).toMatchObject({
      kind: "filter-value",
      filterKey: "has",
      suggestion: { value: "pdf" },
    });

    const fromModel = buildSearchPopoverModel({
      rawInput: "from:al",
      cursorIndex: 7,
      tokens: [],
      remoteValues: ["Alice Chen", "Bob Patel"],
      recentSearches: [],
    });
    expect(
      fromModel.options.map((o) =>
        o.kind === "filter-value" ? o.suggestion.value : "",
      ),
    ).toEqual(["Alice Chen"]);
  });

  it("cycles keyboard highlight indices cleanly and manages recent search persistence", () => {
    expect(moveHighlightIndex(-1, 4, "down")).toBe(0);
    expect(moveHighlightIndex(3, 4, "down")).toBe(0);
    expect(moveHighlightIndex(-1, 4, "up")).toBe(3);
    expect(moveHighlightIndex(0, 4, "up")).toBe(3);
    expect(moveHighlightIndex(0, 0, "down")).toBe(-1);

    const storage = createMemoryStorage();
    recordRecentSearch(storage, [{ key: "tag", value: "dsa" }], "trees");
    recordRecentSearch(storage, [{ key: "is", value: "saved" }], "");
    recordRecentSearch(storage, [{ key: "tag", value: "dsa" }], "trees");

    expect(readRecentSearches(storage)).toEqual(["tag:dsa trees", "is:saved"]);
    expect(clearStoredRecentSearches(storage)).toEqual([]);
    expect(readRecentSearches(storage)).toEqual([]);
  });
});
