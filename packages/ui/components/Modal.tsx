"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/cn";
import { useDialogAccessibility } from "./useDialogAccessibility";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  size?: "md" | "lg" | "xl" | "full";
}

const sizes = {
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
  size = "lg",
}: ModalProps) {
  const { dialogRef, titleId, descriptionId } = useDialogAccessibility(open, onClose);

  if (!open || typeof document === "undefined") return null;
  const isFull = size === "full";

  return createPortal(
    <div data-ui-overlay className={cn("fixed inset-0 z-50", isFull ? "" : "grid place-items-center p-4")}>
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        aria-label={title ? undefined : "对话框"}
        tabIndex={-1}
        className={cn(
          "z-10 flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card outline-none focus-visible:ring-2 focus-visible:ring-brand",
          isFull
            ? "fixed inset-y-3 left-3 right-3 lg:left-[15.5rem]"
            : cn("relative max-h-[90vh] w-full", sizes[size as "md" | "lg" | "xl"]),
          className,
        )}
      >
        {(title || description) && (
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-6 py-4">
            <div>
              {title && <h3 id={titleId} className="text-base font-semibold text-text">{title}</h3>}
              {description && <p id={descriptionId} className="mt-0.5 text-sm text-text-soft">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid min-h-11 min-w-11 place-items-center rounded-lg text-text-soft transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              aria-label="关闭"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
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
