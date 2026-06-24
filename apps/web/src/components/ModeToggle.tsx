"use client";

import { useColorMode } from "@/lib/theme/ColorModeProvider";

// light/dark toggle — independent of tenant brand color.
export function ModeToggle({ className }: { className?: string }) {
  const { mode, toggle } = useColorMode();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={mode === "dark" ? "切到亮色" : "切到暗色"}
      title={mode === "dark" ? "切到亮色" : "切到暗色"}
      className={
        "inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface-2 text-text-soft transition-colors hover:text-text " +
        (className ?? "")
      }
    >
      {mode === "dark" ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}
