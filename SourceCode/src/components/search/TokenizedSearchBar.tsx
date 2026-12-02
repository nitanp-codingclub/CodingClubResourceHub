"use client";

import {
  Calendar,
  Clock,
  CornerDownLeft,
  FileText,
  Filter,
  Search,
  Tag,
  User,
  X,
} from "lucide-react";
import {
  type ChangeEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  acceptValueSuggestionIntoState,
  applySelectedKeyToInput,
  buildSearchPopoverModel,
  clearStoredRecentSearches,
  DEFAULT_RECENT_SEARCHES_KEY,
  extractCommittedTokensOnInputChange,
  handleEmptyBackspaceOnPills,
  isEditableElement,
  moveHighlightIndex,
  type PopoverOption,
  readRecentSearches,
  recordRecentSearch,
} from "@/lib/searchBarState";
import {
  dedupeAndNormalizeTokens,
  parseSearchInput,
  type SearchFilterKey,
  type SearchToken,
} from "@/lib/searchParser";
import { cn } from "@/lib/utils";

import styles from "./TokenizedSearchBar.module.css";

export type TokenizedSearchBarProps = {
  tokens: SearchToken[];
  queryText: string;
  onChange: (nextTokens: SearchToken[], nextQueryText: string) => void;
  onSubmit?: (nextTokens: SearchToken[], nextQueryText: string) => void;
  onRequestValueSuggestions?: (
    key: "tag" | "from",
    query: string,
    signal: AbortSignal,
  ) => Promise<string[]>;
  placeholder?: string;
  registerGlobalShortcut?: boolean;
  recentStorageKey?: string;
  className?: string;
};

function iconForFilterKey(key: SearchFilterKey) {
  switch (key) {
    case "from":
      return User;
    case "tag":
      return Tag;
    case "before":
    case "after":
      return Calendar;
    case "has":
    case "ext":
      return FileText;
    default:
      return Filter;
  }
}

export function TokenizedSearchBar({
  tokens,
  queryText,
  onChange,
  onSubmit,
  onRequestValueSuggestions,
  placeholder = "Search resources, or type tag:, from:, has:, ext:, is:...",
  registerGlobalShortcut = true,
  recentStorageKey = DEFAULT_RECENT_SEARCHES_KEY,
  className,
}: TokenizedSearchBarProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const listboxId = useId();
  const baseOptionId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [cursorIndex, setCursorIndex] = useState(queryText.length);
  const [manualHighlightIndex, setManualHighlightIndex] = useState<
    number | null
  >(null);
  const [armedPillIndex, setArmedPillIndex] = useState<number | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [remoteValues, setRemoteValues] = useState<string[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);

  // Keep local cursor synchronized when external resets clear queryText.
  useEffect(() => {
    setCursorIndex((prev) => Math.min(prev, queryText.length));
  }, [queryText]);

  // Load recent searches once on client mount.
  useEffect(() => {
    setRecentSearches(
      readRecentSearches(window.localStorage, recentStorageKey),
    );
  }, [recentStorageKey]);

  const parsedLive = useMemo(
    () =>
      parseSearchInput(queryText, {
        cursorIndex,
        commitTrailingTokens: false,
      }),
    [queryText, cursorIndex],
  );

  const activeRemoteKey =
    isOpen &&
    parsedLive.activeToken &&
    (parsedLive.activeToken.key === "tag" ||
      parsedLive.activeToken.key === "from")
      ? parsedLive.activeToken.key
      : null;
  const activeRemoteQuery = parsedLive.activeToken?.valueQuery ?? "";

  // Fetch debounced database suggestions when `tag:` or `from:` is active.
  useEffect(() => {
    if (!activeRemoteKey || !onRequestValueSuggestions) {
      setRemoteValues([]);
      setIsLoadingSuggestions(false);
      return;
    }

    const controller = new AbortController();
    setIsLoadingSuggestions(true);

    const timer = setTimeout(() => {
      onRequestValueSuggestions(
        activeRemoteKey,
        activeRemoteQuery,
        controller.signal,
      )
        .then((values) => {
          if (!controller.signal.aborted) {
            setRemoteValues(values);
            setIsLoadingSuggestions(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setRemoteValues([]);
            setIsLoadingSuggestions(false);
          }
        });
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeRemoteKey, activeRemoteQuery, onRequestValueSuggestions]);

  const popoverModel = useMemo(
    () =>
      buildSearchPopoverModel({
        rawInput: queryText,
        cursorIndex,
        tokens,
        remoteValues,
        recentSearches,
      }),
    [queryText, cursorIndex, tokens, remoteValues, recentSearches],
  );

  const highlightedIndex =
    manualHighlightIndex !== null &&
    manualHighlightIndex >= 0 &&
    manualHighlightIndex < popoverModel.options.length
      ? manualHighlightIndex
      : popoverModel.defaultHighlightedIndex;

  // Close popover and disarm pill highlight when clicking outside.
  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setArmedPillIndex(null);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  // Optional global Cmd/Ctrl + K or `/` focus shortcut.
  useEffect(() => {
    if (!registerGlobalShortcut) return;

    function handleGlobalKeyDown(event: globalThis.KeyboardEvent) {
      const isCmdOrCtrlK =
        (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      const isSlashShortcut =
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableElement(event.target);

      if (isCmdOrCtrlK || isSlashShortcut) {
        event.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
    }

    document.addEventListener("keydown", handleGlobalKeyDown);
    return () => document.removeEventListener("keydown", handleGlobalKeyDown);
  }, [registerGlobalShortcut]);

  const executeSearch = useCallback(
    (nextTokens: SearchToken[], rawText: string) => {
      const committed = parseSearchInput(rawText, {
        commitTrailingTokens: true,
      });
      if (committed.invalidTokens.length > 0) {
        setValidationError(committed.invalidTokens[0].error);
        return;
      }

      const finalTokens = dedupeAndNormalizeTokens([
        ...nextTokens,
        ...committed.tokens,
      ]);
      const finalFreeText = committed.freeText.trim();

      setValidationError(null);
      setArmedPillIndex(null);
      setIsOpen(false);

      const updatedRecent = recordRecentSearch(
        window.localStorage,
        finalTokens,
        finalFreeText,
        recentStorageKey,
      );
      setRecentSearches(updatedRecent);

      onChange(finalTokens, finalFreeText);
      onSubmit?.(finalTokens, finalFreeText);
    },
    [onChange, onSubmit, recentStorageKey],
  );

  function acceptPopoverOption(option: PopoverOption) {
    setArmedPillIndex(null);
    setManualHighlightIndex(null);
    setValidationError(null);

    if (option.kind === "search-action") {
      executeSearch(tokens, queryText);
      return;
    }

    if (option.kind === "filter-key") {
      const { nextText, cursorPosition } = applySelectedKeyToInput(
        queryText,
        option.definition.key,
        parsedLive.activeKeyDraft,
      );
      onChange(tokens, nextText);
      setCursorIndex(cursorPosition);
      setIsOpen(true);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.setSelectionRange(cursorPosition, cursorPosition);
      });
      return;
    }

    if (option.kind === "filter-value") {
      const { nextTokens, nextInputText } = acceptValueSuggestionIntoState(
        queryText,
        tokens,
        option.filterKey,
        option.suggestion.value,
        parsedLive.activeToken,
      );
      onChange(nextTokens, nextInputText);
      setCursorIndex(nextInputText.length);
      setIsOpen(true);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.setSelectionRange(
          nextInputText.length,
          nextInputText.length,
        );
      });
      return;
    }

    // Recent search replay
    const parsedRecent = parseSearchInput(option.rawQuery, {
      commitTrailingTokens: true,
    });
    const nextTokens = parsedRecent.tokens;
    const nextText = parsedRecent.freeText;
    onChange(nextTokens, nextText);
    setCursorIndex(nextText.length);
    setIsOpen(false);
    onSubmit?.(nextTokens, nextText);
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const nextRaw = event.target.value;
    const nextCursor = event.target.selectionStart ?? nextRaw.length;
    setArmedPillIndex(null);
    setManualHighlightIndex(null);
    setIsOpen(true);

    const extracted = extractCommittedTokensOnInputChange(
      nextRaw,
      nextCursor,
      tokens,
    );
    if (extracted.invalidTokens.length > 0) {
      setValidationError(extracted.invalidTokens[0].error);
    } else {
      setValidationError(null);
    }

    onChange(extracted.nextTokens, extracted.nextInputText);
    setCursorIndex(
      extracted.tokensAdded ? extracted.nextInputText.length : nextCursor,
    );
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      const selStart = event.currentTarget.selectionStart ?? 0;
      const selEnd = event.currentTarget.selectionEnd ?? 0;
      if (queryText.length === 0 && selStart === 0 && selEnd === 0) {
        const result = handleEmptyBackspaceOnPills(tokens, armedPillIndex);
        setArmedPillIndex(result.nextArmedPillIndex);
        if (result.removed) {
          event.preventDefault();
          onChange(result.nextTokens, "");
        } else if (result.nextArmedPillIndex !== null) {
          event.preventDefault();
        }
        return;
      }
      setArmedPillIndex(null);
      return;
    }

    setArmedPillIndex(null);

    if (event.key === "Escape") {
      if (isOpen) {
        event.preventDefault();
        setIsOpen(false);
        setManualHighlightIndex(null);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      setManualHighlightIndex((prev) =>
        moveHighlightIndex(
          prev ?? popoverModel.defaultHighlightedIndex,
          popoverModel.options.length,
          "down",
        ),
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      setManualHighlightIndex((prev) =>
        moveHighlightIndex(
          prev ?? popoverModel.defaultHighlightedIndex,
          popoverModel.options.length,
          "up",
        ),
      );
      return;
    }

    if (event.key === "Tab") {
      if (isOpen && highlightedIndex >= 0) {
        const selected = popoverModel.options[highlightedIndex];
        if (selected) {
          event.preventDefault();
          acceptPopoverOption(selected);
        }
        return;
      }
      if (isOpen && parsedLive.activeKeyDraft) {
        const firstKeyOption = popoverModel.options.find(
          (option) => option.kind === "filter-key",
        );
        if (firstKeyOption) {
          event.preventDefault();
          acceptPopoverOption(firstKeyOption);
        }
      }
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      if (isOpen && highlightedIndex >= 0) {
        const selected = popoverModel.options[highlightedIndex];
        if (selected) {
          acceptPopoverOption(selected);
          return;
        }
      }
      executeSearch(tokens, queryText);
    }
  }

  function removePill(indexToRemove: number) {
    const nextTokens = tokens.filter((_, index) => index !== indexToRemove);
    setArmedPillIndex(null);
    setManualHighlightIndex(null);
    setValidationError(null);
    onChange(nextTokens, queryText);
    inputRef.current?.focus();
  }

  function clearAll() {
    setArmedPillIndex(null);
    setManualHighlightIndex(null);
    setValidationError(null);
    onChange([], "");
    onSubmit?.([], "");
    inputRef.current?.focus();
  }

  function handleClearRecentSearches() {
    setRecentSearches(
      clearStoredRecentSearches(window.localStorage, recentStorageKey),
    );
  }

  const hasContent = tokens.length > 0 || queryText.length > 0;
  const activeDescendantId =
    isOpen && highlightedIndex >= 0 && popoverModel.options[highlightedIndex]
      ? `${baseOptionId}-${highlightedIndex}`
      : undefined;

  const keyOptionsStart = popoverModel.options.findIndex(
    (opt) => opt.kind === "filter-key",
  );
  const recentOptionsStart = popoverModel.options.findIndex(
    (opt) => opt.kind === "recent-search",
  );

  return (
    <div className={cn(styles.root, className)} ref={rootRef}>
      <div className={cn(styles.control, isOpen && styles.controlOpen)}>
        <label
          aria-label="Focus resource search"
          className={styles.searchIconLabel}
          htmlFor={inputId}
        >
          <Search aria-hidden="true" className={styles.searchIcon} size={16} />
        </label>

        <div className={styles.tokenInputRow}>
          {tokens.map((token, index) => {
            const isArmed = armedPillIndex === index;
            return (
              <span
                className={cn(styles.pill, isArmed && styles.pillArmed)}
                data-armed={isArmed ? "true" : undefined}
                key={`${token.key}-${token.value}-${index}`}
              >
                <span className={styles.pillKey}>{token.key}:</span>
                <span className={styles.pillValue} title={token.value}>
                  {token.value}
                </span>
                <button
                  aria-label={`Remove ${token.key}: ${token.value} filter`}
                  className={styles.pillRemove}
                  onClick={() => removePill(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  type="button"
                >
                  <X aria-hidden="true" size={12} strokeWidth={2.2} />
                </button>
              </span>
            );
          })}

          <input
            aria-activedescendant={activeDescendantId}
            aria-autocomplete="list"
            aria-controls={isOpen ? listboxId : undefined}
            aria-expanded={isOpen}
            aria-label="Search resources with filters"
            className={styles.input}
            id={inputId}
            onChange={handleInputChange}
            onClick={(event) => {
              setCursorIndex(
                event.currentTarget.selectionStart ?? queryText.length,
              );
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={handleInputKeyDown}
            onKeyUp={(event) => {
              setCursorIndex(
                event.currentTarget.selectionStart ?? queryText.length,
              );
            }}
            placeholder={
              tokens.length === 0 ? placeholder : "Add filter or keywords..."
            }
            ref={inputRef}
            role="combobox"
            spellCheck={false}
            type="text"
            value={queryText}
          />
        </div>

        <div className={styles.actions}>
          {!hasContent && registerGlobalShortcut && (
            <kbd
              className={styles.shortcutBadge}
              title="Press / or Ctrl+K to focus"
            >
              /
            </kbd>
          )}
          {hasContent && (
            <button
              aria-label="Clear search filters and query"
              className={styles.clearButton}
              onClick={clearAll}
              onMouseDown={(event) => event.preventDefault()}
              title="Clear search"
              type="button"
            >
              <X aria-hidden="true" size={15} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {validationError && (
        <p className={styles.validationHint} role="alert">
          {validationError}
        </p>
      )}

      {isOpen && (
        <div
          aria-label="Search filter suggestions"
          className={styles.popover}
          id={listboxId}
          role="listbox"
        >
          <div className={styles.popoverHeader}>
            <span className={styles.popoverTitle}>
              {popoverModel.sectionTitle}
            </span>
            {popoverModel.helperText && (
              <span className={styles.popoverHelper}>
                {popoverModel.helperText}
              </span>
            )}
          </div>

          {isLoadingSuggestions &&
          popoverModel.mode === "value-autocomplete" &&
          popoverModel.options.length === 0 ? (
            <p className={styles.emptySuggestions}>Loading suggestions...</p>
          ) : popoverModel.options.length === 0 ? (
            <p className={styles.emptySuggestions}>
              No matching suggestions. Press Enter to apply your filter.
            </p>
          ) : (
            <ul className={styles.optionList}>
              {popoverModel.options.map((option, index) => {
                const optionId = `${baseOptionId}-${index}`;
                const isHighlighted = highlightedIndex === index;
                const showRecentHeader =
                  recentOptionsStart >= 0 && index === recentOptionsStart;
                const showFilterKeyHeader =
                  keyOptionsStart > 0 && index === keyOptionsStart;

                return (
                  <li key={option.id}>
                    {showFilterKeyHeader && (
                      <div className={styles.sectionDivider}>
                        <span className={styles.popoverTitle}>
                          Filter Options
                        </span>
                      </div>
                    )}
                    {showRecentHeader && (
                      <div className={styles.sectionDivider}>
                        <span className={styles.popoverTitle}>
                          Recent Searches
                        </span>
                        <button
                          className={styles.clearRecentButton}
                          onClick={handleClearRecentSearches}
                          onMouseDown={(event) => event.preventDefault()}
                          type="button"
                        >
                          Clear history
                        </button>
                      </div>
                    )}

                    {option.kind === "search-action" && (
                      <button
                        aria-selected={isHighlighted}
                        className={cn(
                          styles.optionButton,
                          isHighlighted && styles.optionActive,
                        )}
                        id={optionId}
                        onClick={() => acceptPopoverOption(option)}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setManualHighlightIndex(index)}
                        role="option"
                        type="button"
                      >
                        <span className={styles.optionLeft}>
                          <Search
                            aria-hidden="true"
                            className={styles.optionIcon}
                            size={14}
                          />
                          <span className={styles.optionPrimary}>
                            Search for &ldquo;{option.queryText}&rdquo;
                          </span>
                        </span>
                        <span className={styles.optionSyntax}>Enter</span>
                      </button>
                    )}

                    {option.kind === "filter-key" &&
                      (() => {
                        const Icon = iconForFilterKey(option.definition.key);
                        return (
                          <button
                            aria-selected={isHighlighted}
                            className={cn(
                              styles.optionButton,
                              isHighlighted && styles.optionActive,
                            )}
                            id={optionId}
                            onClick={() => acceptPopoverOption(option)}
                            onMouseDown={(event) => event.preventDefault()}
                            onMouseEnter={() => setManualHighlightIndex(index)}
                            role="option"
                            type="button"
                          >
                            <span className={styles.optionLeft}>
                              <Icon
                                aria-hidden="true"
                                className={styles.optionIcon}
                                size={14}
                              />
                              <span className={styles.optionMain}>
                                <span className={styles.optionKeyLabel}>
                                  {option.definition.label}
                                </span>
                                <span className={styles.optionDesc}>
                                  {option.definition.description}
                                </span>
                              </span>
                            </span>
                            <span className={styles.optionSyntax}>
                              {option.definition.syntaxExample}
                            </span>
                          </button>
                        );
                      })()}

                    {option.kind === "filter-value" && (
                      <button
                        aria-selected={isHighlighted}
                        className={cn(
                          styles.optionButton,
                          isHighlighted && styles.optionActive,
                        )}
                        id={optionId}
                        onClick={() => acceptPopoverOption(option)}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setManualHighlightIndex(index)}
                        role="option"
                        type="button"
                      >
                        <span className={styles.optionLeft}>
                          <span className={styles.optionPrimary}>
                            {option.suggestion.label}
                          </span>
                        </span>
                        <span className={styles.optionDesc}>
                          {option.suggestion.description}
                        </span>
                      </button>
                    )}

                    {option.kind === "recent-search" && (
                      <button
                        aria-selected={isHighlighted}
                        className={cn(
                          styles.optionButton,
                          isHighlighted && styles.optionActive,
                        )}
                        id={optionId}
                        onClick={() => acceptPopoverOption(option)}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setManualHighlightIndex(index)}
                        role="option"
                        type="button"
                      >
                        <span className={styles.optionLeft}>
                          <Clock
                            aria-hidden="true"
                            className={styles.optionIcon}
                            size={14}
                          />
                          <span className={styles.optionPrimary}>
                            {option.rawQuery}
                          </span>
                        </span>
                        <span className={styles.optionSyntax}>Replay</span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className={styles.popoverFooter}>
            <span className={styles.footerHint}>↑↓ navigate</span>
            <span className={styles.footerHint}>Tab / Enter accept</span>
            <span className={styles.footerHint}>
              <CornerDownLeft aria-hidden="true" size={11} /> search
            </span>
            <span className={styles.footerHint}>Esc close</span>
          </div>
        </div>
      )}
    </div>
  );
}
