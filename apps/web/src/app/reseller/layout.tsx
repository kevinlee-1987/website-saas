"use client";

import Link from "next/link";
import { Button } from "@site-builder/ui";
import { useAuth } from "@/lib/auth/AuthProvider";
import { ResellerGuard } from "./ResellerGuard";

export default function ResellerLayout({ children }: { children: React.ReactNode }) {
  const { user, resellerSlug, logout } = useAuth();
  return (
    <ResellerGuard>
      <div className="product-ui min-h-screen bg-canvas">
        <header className="border-b border-border bg-surface/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
            <div className="flex items-center gap-6">
              <Link href="/reseller" className="font-semibold text-text">渠道工作台</Link>
              <Link href="/reseller/security" className="text-sm text-text-soft hover:text-text">账号安全</Link>
              <Link href="/reseller/audit" className="text-sm text-text-soft hover:text-text">审计日志</Link>
              <span className="rounded-md border border-border px-2 py-1 font-mono text-xs text-text-soft">{resellerSlug}</span>
            </div>
            <div className="flex items-center gap-3 text-sm text-text-soft">
              <span>{user?.email}</span>
              <Button size="sm" variant="secondary" onClick={logout}>退出</Button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl p-6">{children}</main>
      </div>
    </ResellerGuard>
  );
}
