"use client";

import { useEffect, useState } from "react";
import { Modal } from "@site-builder/ui";
import { usePathname } from "next/navigation";
import { AdminGuard } from "./AdminGuard";
import { OnboardingGate } from "./OnboardingGate";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { NAV } from "./nav";

function titleFor(pathname: string): string {
  if (pathname === '/admin/getting-started') return '建站清单';
  // longest matching nav href wins
  const match = [...NAV]
    .filter((n) => (n.href === "/admin" ? pathname === "/admin" : pathname.startsWith(n.href)))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return match?.label ?? "后台";
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [navigationOpen, setNavigationOpen] = useState(false);
  useEffect(() => setNavigationOpen(false), [pathname]);
  return (
    <div className="product-ui min-h-screen"><AdminGuard>
      <OnboardingGate>
        <div className="flex min-h-screen bg-canvas">
          <div className="hidden md:flex"><Sidebar /></div>
          <Modal open={navigationOpen} onClose={() => setNavigationOpen(false)} title="后台导航" size="md" className="!fixed !inset-y-0 !left-0 !max-h-none !w-[min(20rem,90vw)] !rounded-none"><Sidebar /></Modal>
          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar title={titleFor(pathname)} onOpenNavigation={() => setNavigationOpen(true)} />
            <main className="flex-1 overflow-y-auto bg-[radial-gradient(circle_at_top_right,rgb(var(--brand)/0.06),transparent_34%),rgb(var(--canvas))] p-3 sm:p-6">
              {children}
            </main>
          </div>
        </div>
      </OnboardingGate>
    </AdminGuard></div>
  );
}
