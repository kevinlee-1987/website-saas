import type { ElementType, ReactNode } from "react";

// Progressive-enhancement reveal: server HTML is visible by default and CSS
// supplies the optional entrance motion. No hydration/IntersectionObserver is
// required, so a blocked script can never leave content permanently transparent.
export function Reveal({
  children,
  as: Tag = "div",
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  as?: ElementType;
  delay?: number;
  className?: string;
}) {
  return (
    <Tag
      className={`site-reveal ${className}`}
      style={delay ? { animationDelay: `${delay}ms` } : undefined}
    >
      {children}
    </Tag>
  );
}
