"use client";

import type { ToastState } from "./useToast";

export function Toast({ toast }: { toast: ToastState | null }) {
  if (!toast) return null;
  const ok = toast.tone === "ok";
  return (
    <div
      data-tone={ok ? 'success' : 'danger'}
      className={
        "fixed right-4 top-20 z-[60] max-w-[min(24rem,calc(100vw-2rem))] rounded-lg border px-4 py-3 text-sm leading-7 shadow-card " +
        (ok
          ? "border-brand/30 bg-brand/15 text-text"
          : "border-red-500/40 bg-red-500/15 text-red-300")
      }
      role={ok ? 'status' : 'alert'}
    >
      {toast.msg}
    </div>
  );
}
