"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navForRole, PLATFORM_ICONS } from "./nav";
import { useAuth } from "@/lib/auth/AuthProvider";
import { cn } from "@site-builder/ui";

function Icon({ name }: { name: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={PLATFORM_ICONS[name]} />
    </svg>
  );
}

export function PlatformSidebar() {
  const pathname = usePathname();
  const { platformRole } = useAuth();
  const nav = navForRole(platformRole);

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-surface text-text shadow-[1px_0_0_rgb(255_255_255/0.05)_inset]">
      <div className="flex h-16 items-center gap-3 border-b border-border px-5">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-sm font-bold text-brand-fg shadow-[0_0_28px_rgb(56_189_248/0.28)]">
          P
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight text-white">Platform</p>
          <p className="text-[11px] text-text-soft">总控后台</p>
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 px-3 py-2">
        {nav.map((item) => {
          const active =
            item.href === "/platform"
              ? pathname === "/platform"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-brand/10 text-brand font-medium ring-1 ring-brand/30"
                  : "text-text-soft hover:bg-surface-2 hover:text-text",
              )}
            >
              <span className={cn(active && "text-brand")}>
                <Icon name={item.icon} />
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
