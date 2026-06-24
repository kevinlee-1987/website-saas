import * as React from "react";
import { cn } from "../lib/cn";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, ...rest },
  ref,
) {
  return (
    <input
      ref={ref}
      className={cn(
        "h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm text-text",
        "placeholder:text-text-soft/70 outline-none transition-shadow",
        "focus:border-brand focus:ring-2 focus:ring-brand/40",
        className,
      )}
      {...rest}
    />
  );
});
