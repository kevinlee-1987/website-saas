"use client";
import { useEffect, useRef } from "react";
import { useLocalEditorDraft, type RecoveryOptions } from './useLocalEditorDraft';

/** Protect modal close, browser unload, and ordinary in-app links. */
export function useUnsavedEditor<T>(open: boolean, value: T, onClose: () => void, options?: RecoveryOptions<T>) {
  const recovery = useLocalEditorDraft(open, value, options);
  const baseline = useRef("");
  const wasOpen = useRef(false);
  const serialized = JSON.stringify(value);
  // Capture the initial draft in the same render that opens the editor.
  if (open && !wasOpen.current) baseline.current = serialized;
  wasOpen.current = open;
  const dirty = open && baseline.current !== serialized;
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const navigate = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.("a[href]");
      if (link && !link.getAttribute("target") && !window.confirm("有未保存的修改，确定离开吗？修改尚未保存到网站。")) {
        event.preventDefault(); event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", navigate, true);
    return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", navigate, true); };
  }, [dirty]);
  const close = () => {
    if ((dirty || recovery.hasCandidate) && !window.confirm("有未保存的修改或本机副本，确定丢弃吗？")) return false;
    recovery.clear(); onClose(); return true;
  };
  return Object.assign(close, { clear: recovery.clear, notice: recovery.notice });
}
