"use client";

import { usePathname } from "next/navigation";
import { AdminGuard } from "./AdminGuard";
import { OnboardingGate } from "./OnboardingGate";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { NAV } from "./nav";

function titleFor(pathname: string): string {
  // longest matching nav href wins
  const match = [...NAV]
    .filter((n) => (n.href === "/admin" ? pathname === "/admin" : pathname.startsWith(n.href)))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return match?.label ?? "后台";
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <AdminGuard>
      <OnboardingGate>
        <div className="flex min-h-screen bg-canvas">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <Topbar title={titleFor(pathname)} />
            <main className="flex-1 overflow-y-auto bg-[radial-gradient(circle_at_top_right,rgb(var(--brand)/0.06),transparent_34%),rgb(var(--canvas))] p-6">
              {children}
            </main>
          </div>
        </div>
      </OnboardingGate>
    </AdminGuard>
  );
}
