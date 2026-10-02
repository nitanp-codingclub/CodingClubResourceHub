"use client";

import type { MouseEvent } from "react";
import { toggleTheme } from "../lib/theme";

type ThemeToggleProps = {
    className?: string;
};

const iconBase = "absolute size-[18px] transition-[transform,opacity] duration-50 ease-standard";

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
            <svg
                className={`${iconBase} rotate-90 scale-0 opacity-0 [.light-theme_&]:rotate-0 [.light-theme_&]:scale-100 [.light-theme_&]:opacity-100`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                aria-hidden="true"
            >
                <circle cx="12" cy="12" r="4.5" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
            <svg
                className={`${iconBase} rotate-0 scale-100 opacity-100 [.light-theme_&]:-rotate-90 [.light-theme_&]:scale-0 [.light-theme_&]:opacity-0`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z" />
            </svg>
        </button>
    );
}
