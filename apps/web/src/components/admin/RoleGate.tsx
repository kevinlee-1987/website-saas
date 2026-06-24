"use client";

import { useAuth } from "@/lib/auth/AuthProvider";
import type { TenantRole } from "@/lib/api";

// Page-level UX guard. Hard isolation lives in the backend guards; this only
// avoids showing a page the current membership role can't use.
export function RoleGate({
  minRoles,
  children,
}: {
  minRoles: TenantRole[];
  children: React.ReactNode;
}) {
  const { role, ready } = useAuth();

  if (!ready) {
    return (
      <div className="grid h-64 place-items-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-brand" />
      </div>
    );
  }

  // 兜底用最小权限(VIEWER),绝不放大到 OWNER:角色缺失时宁可挡掉也不误放。
  const effective = role ?? "VIEWER";
  if (!minRoles.includes(effective)) {
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <p className="text-base font-semibold text-text">无权访问</p>
        <p className="mt-1 text-sm text-text-soft">
          当前角色 {effective} 无权使用此页面，请联系管理员。
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
