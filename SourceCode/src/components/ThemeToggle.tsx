"use client";

import { Moon, Sun } from "lucide-react";
import type { MouseEvent } from "react";
import { toggleTheme } from "../lib/theme";

type ThemeToggleProps = {
  className?: string;
};

const iconBase =
  "absolute size-[18px] transition-[transform,opacity] duration-50 ease-standard";

export function ThemeToggle({ className = "" }: ThemeToggleProps) {
  const onClick = (event: MouseEvent<HTMLButtonElement>): void => {
    toggleTheme({ clientX: event.clientX, clientY: event.clientY });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Switch between the light and dark theme"
      title="Switch theme"
      className={`theme-toggle-button relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface text-fg-muted shadow-xs transition-colors hover:border-line-strong hover:text-fg ${className}`}
    >
      <Sun
        className={`${iconBase} rotate-90 scale-0 opacity-0 [.light-theme_&]:rotate-0 [.light-theme_&]:scale-100 [.light-theme_&]:opacity-100`}
        size={18}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <Moon
        className={`${iconBase} rotate-0 scale-100 opacity-100 [.light-theme_&]:-rotate-90 [.light-theme_&]:scale-0 [.light-theme_&]:opacity-0`}
        size={18}
        strokeWidth={1.75}
        aria-hidden="true"
      ></Moon>
    </button>
  );
}
