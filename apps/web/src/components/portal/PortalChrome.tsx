"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Badge, Button, cn } from "@site-builder/ui";
import { usePortalAuth } from "./PortalAuthProvider";

const NAV = [
  { href: "/site/portal", label: "仪表盘", exact: true },
  { href: "/site/portal/products", label: "产品报价", exact: false },
  { href: "/site/portal/quotes", label: "我的报价/订单", exact: false },
];

// 门户内页 chrome + 路由守卫。登录页(/site/portal/login)不套 chrome、不守卫。
// 未登录访问内页 -> 跳登录;会话过期由 PortalAuthProvider 清 token,这里同样兜住。
export function PortalChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { customer, ready, logout } = usePortalAuth();

  const isLogin = pathname === "/site/portal/login";

  useEffect(() => {
    if (ready && !customer && !isLogin) {
      router.replace("/site/portal/login");
    }
  }, [ready, customer, isLogin, router]);

  if (isLogin) return <>{children}</>;

  if (!ready || !customer) {
    return (
      <div className="grid min-h-[40vh] place-items-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-brand" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-text">采购门户</p>
          <p className="mt-0.5 flex items-center gap-2 text-xs text-text-soft">
            {customer.name || customer.email}
            {customer.groupName ? (
              <Badge tone="brand">{customer.groupName}</Badge>
            ) : (
              <Badge tone="neutral">未分组（基础价）</Badge>
            )}
          </p>
        </div>
        <nav className="flex flex-wrap items-center gap-1">
          {NAV.map((n) => {
            const active = n.exact ? pathname === n.href : pathname.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm transition-colors",
                  active ? "bg-brand/12 font-medium text-text" : "text-text-soft hover:bg-surface-2 hover:text-text",
                )}
              >
                {n.label}
              </Link>
            );
          })}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              logout();
              router.replace("/site/portal/login");
            }}
          >
            退出
          </Button>
        </nav>
      </div>
      {children}
    </div>
  );
}
