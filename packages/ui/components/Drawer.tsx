"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/cn";

// 右侧抽屉:编辑面板、详情侧栏、AI 助手(Phase 3)等的标准容器。
// 结构与 Modal 对齐(头/尾固定、正文滚动、遮罩点击与 Esc 关闭),
// 面板悬浮于右缘(inset-y-3 right-3 圆角卡片),与后台产品 chrome 一致。

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "md" | "lg";
  className?: string;
}

const sizes = {
  md: "max-w-md",
  lg: "max-w-2xl",
};

export function Drawer({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  className,
}: DrawerProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // portal 到 body:挂载点若在 backdrop-filter/transform 祖先里(如毛玻璃 Topbar),
  // fixed 会被其劫持为包含块,全屏遮罩只剩祖先那么大 —— 从容器层面根治。
  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "absolute inset-y-3 right-3 z-10 flex w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card",
          sizes[size],
          className,
        )}
      >
        {(title || description) && (
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-6 py-4">
            <div>
              {title && <h3 className="text-base font-semibold text-text">{title}</h3>}
              {description && <p className="mt-0.5 text-sm text-text-soft">{description}</p>}
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1 text-text-soft transition-colors hover:bg-surface-2 hover:text-text"
              aria-label="关闭"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="flex shrink-0 justify-end gap-3 border-t border-border px-6 py-4">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}
