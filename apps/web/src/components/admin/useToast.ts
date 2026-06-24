"use client";

import { useCallback, useState } from "react";

export interface ToastState {
  msg: string;
  tone: "ok" | "err";
}

// Tiny toast: success or error. Error tone is used for caught API messages
// (real client throws Error with the backend message).
export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);

  const flash = useCallback((msg: string, tone: "ok" | "err" = "ok") => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 2400);
  }, []);

  return { toast, flash };
}
