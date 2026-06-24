import Link from "next/link";

// Pill button-in-button: label + a trailing arrow nested in its own circular
// chip pinned to the right inner edge. Magnetic hover (micro scale + arrow
// nudge), premium easing, active press. Works as internal Link or external <a>.
// Server-safe (no client hooks) — hover/press are pure CSS.
type Tone = "brand" | "ghost";

const toneClass: Record<Tone, string> = {
  brand: "bg-brand text-brand-fg",
  ghost:
    "bg-[rgb(var(--surface))] text-text outline outline-1 -outline-offset-1 outline-[var(--site-ring)]",
};

const chipClass: Record<Tone, string> = {
  brand: "bg-[rgb(var(--brand-fg)/0.16)]",
  ghost: "bg-[rgb(var(--brand)/0.12)] text-brand",
};

function Inner({ label, tone }: { label: string; tone: Tone }) {
  return (
    <>
      <span className="transition-transform duration-300 [transition-timing-function:var(--site-ease)] group-hover:translate-x-0.5">
        {label}
      </span>
      <span
        className={`grid h-8 w-8 place-items-center rounded-full transition-transform duration-300 [transition-timing-function:var(--site-ease)] group-hover:translate-x-0.5 group-hover:scale-105 ${chipClass[tone]}`}
        aria-hidden
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </span>
    </>
  );
}

export function SiteCTA({
  href,
  label,
  tone = "brand",
  className = "",
}: {
  href: string;
  label: string;
  tone?: Tone;
  className?: string;
}) {
  const base =
    "group inline-flex items-center gap-3 rounded-full py-2 pl-6 pr-2 text-sm font-semibold transition-[transform,box-shadow,filter] duration-300 [transition-timing-function:var(--site-ease)] hover:scale-[1.015] active:scale-[0.98]";
  const shadow =
    tone === "brand" ? "shadow-[var(--site-shadow)] hover:shadow-[var(--site-shadow-lg)] hover:brightness-[1.06]" : "shadow-[var(--site-shadow)]";
  const cls = `${base} ${toneClass[tone]} ${shadow} ${className}`;
  const isExternal = /^https?:\/\//i.test(href);

  if (isExternal) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        <Inner label={label} tone={tone} />
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      <Inner label={label} tone={tone} />
    </Link>
  );
}
