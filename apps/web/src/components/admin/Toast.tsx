"use client";

import type { ToastState } from "./useToast";

export function Toast({ toast }: { toast: ToastState | null }) {
  if (!toast) return null;
  const ok = toast.tone === "ok";
  return (
    <div
      className={
        "fixed right-6 top-20 z-[60] max-w-sm rounded-xl border px-4 py-2.5 text-sm shadow-card " +
        (ok
          ? "border-brand/30 bg-brand/15 text-text"
          : "border-red-500/40 bg-red-500/15 text-red-300")
      }
      role="status"
    >
      {toast.msg}
    </div>
  );
}
