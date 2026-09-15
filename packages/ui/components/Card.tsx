import * as React from "react";
import { cn } from "../lib/cn";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  inset?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(function Card(
  { className, inset, children, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      data-ui="card"
      data-inset={inset || undefined}
      className={cn(
        "rounded-2xl border border-border bg-surface shadow-card",
        inset ? "p-5" : "",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
});
