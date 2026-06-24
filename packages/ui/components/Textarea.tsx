import * as React from "react";
import { cn } from "../lib/cn";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      className={cn(
        "w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm text-text",
        "placeholder:text-text-soft/70 outline-none transition-shadow",
        "focus:border-brand focus:ring-2 focus:ring-brand/40",
        className,
      )}
      {...rest}
    />
  );
});
