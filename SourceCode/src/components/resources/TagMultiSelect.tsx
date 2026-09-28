"use client";

import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import styles from "./TagMultiSelect.module.css";

type TagMultiSelectProps = {
  /** Every tag the user can pick from. */
  tags: string[];
  /** Currently selected tags. Empty array means "all tags". */
  selected: string[];
  onChange: (selected: string[]) => void;
};

function getTriggerLabel(selected: string[]) {
  if (selected.length === 0) return "All tags";
  if (selected.length <= 2) return selected.join(", ");
  return `${selected.length} tags selected`;
}

export function TagMultiSelect({
  tags,
  selected,
  onChange,
}: TagMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  // Close on outside click or Escape while the panel is open.
  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function toggleTag(tag: string) {
    onChange(
      selected.includes(tag)
        ? selected.filter((current) => current !== tag)
        : [...selected, tag],
    );
  }

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        aria-controls={panelId}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Filter by tags. ${getTriggerLabel(selected)}`}
        className={cn(styles.trigger, selected.length > 0 && styles.triggerActive)}
        onClick={() => setOpen((current) => !current)}
        ref={triggerRef}
        type="button"
      >
        <span className={styles.triggerLabel}>{getTriggerLabel(selected)}</span>
        <svg
          aria-hidden="true"
          className={cn(styles.chevron, open && styles.chevronOpen)}
          fill="none"
          height="12"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="12"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          aria-label="Filter by tags"
          className={styles.panel}
          id={panelId}
          role="group"
        >
          {tags.length === 0 ? (
            <p className={styles.empty}>No tags available</p>
          ) : (
            <>
              <ul className={styles.list}>
                {tags.map((tag) => (
                  <li key={tag}>
                    <label className={styles.option}>
                      <input
                        checked={selected.includes(tag)}
                        className={styles.checkbox}
                        onChange={() => toggleTag(tag)}
                        type="checkbox"
                      />
                      <span className={styles.optionLabel}>{tag}</span>
                    </label>
                  </li>
                ))}
              </ul>
              {selected.length > 0 && (
                <button
                  className={styles.clear}
                  onClick={() => onChange([])}
                  type="button"
                >
                  Clear tags
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
