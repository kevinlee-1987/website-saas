"use client";

import { usePathname } from "next/navigation";
import { PlatformGuard } from "./PlatformGuard";
import { PlatformSidebar } from "./PlatformSidebar";
import { PlatformTopbar } from "./PlatformTopbar";
import { PLATFORM_NAV } from "./nav";

function titleFor(pathname: string): string {
  const match = [...PLATFORM_NAV]
    .filter((n) =>
      n.href === "/platform" ? pathname === "/platform" : pathname.startsWith(n.href),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];
  return match?.label ?? "平台总控";
}

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <PlatformGuard>
      <div className="product-ui flex min-h-screen bg-surface">
        <PlatformSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <PlatformTopbar title={titleFor(pathname)} />
          <main className="flex-1 overflow-y-auto bg-[radial-gradient(circle_at_top_right,rgb(var(--brand)/0.06),transparent_32%),rgb(var(--canvas))] p-6">
            {children}
          </main>
        </div>
      </div>
    </PlatformGuard>
  );
}
