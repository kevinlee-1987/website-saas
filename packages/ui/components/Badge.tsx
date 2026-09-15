import * as React from "react";
import { cn } from "../lib/cn";

// Semantic tones for status chips. Centralised so colours stay consistent
// across product/post publish states and quote/order lifecycle.
export type BadgeTone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

const tones: Record<BadgeTone, string> = {
  neutral: "border-border bg-surface-2 text-text-soft",
  brand: "border-brand/30 bg-brand/15 text-brand",
  success: "border-emerald-500/30 bg-emerald-500/15 text-emerald-400",
  warning: "border-amber-500/30 bg-amber-500/15 text-amber-400",
  danger: "border-red-500/30 bg-red-500/15 text-red-400",
  info: "border-sky-500/30 bg-sky-500/15 text-sky-400",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export function Badge({ tone = "neutral", className, children, ...rest }: BadgeProps) {
  return (
    <span
      data-ui="badge"
      data-tone={tone}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium",
        tones[tone],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}
