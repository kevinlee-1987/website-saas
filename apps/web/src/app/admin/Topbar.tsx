"use client";

import { useAuth } from "@/lib/auth/AuthProvider";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ModeToggle } from "@/components/ModeToggle";
import { Button } from "@site-builder/ui";
import { ChangePasswordButton } from "@/components/account/ChangePasswordButton";
import { CreditsPill } from "@/components/admin/CreditsPill";
import { AiAssistantLauncher } from "@/components/admin/ai/AiAssistantDrawer";

// 租户角色 → 中文显示标签。
const ROLE_LABEL: Record<string, string> = {
  OWNER: "管理",
  ADMIN: "管理员",
  EDITOR: "编辑",
  VIEWER: "查看",
};

export function Topbar({ title, onOpenNavigation }: { title: string; onOpenNavigation?: () => void }) {
  const { user, tenantSlug, role, logout } = useAuth();
  const router = useRouter();

  return (
    <header className="sticky top-0 z-30 flex min-h-16 flex-wrap items-center justify-between gap-2 py-2 border-b border-border bg-surface/90 px-3 sm:px-6 shadow-[0_1px_0_rgb(255_255_255/0.45)_inset] backdrop-blur-xl">
      <div className="flex min-w-0 items-center gap-2">
        <button type="button" className="min-h-11 rounded-lg border border-border px-3 text-sm md:hidden" aria-label="打开后台导航" onClick={onOpenNavigation}>菜单</button>
        <div><h1 className="text-base font-semibold tracking-tight text-text">{title}</h1>
        {tenantSlug && (
          <p className="text-xs text-text-soft">
            用户 <span className="font-mono text-text">{tenantSlug}</span>
            {role && <span className="ml-2 rounded-md bg-brand/10 px-1.5 py-0.5 text-[10px] font-medium text-brand">{ROLE_LABEL[role] ?? role}</span>}
          </p>
        )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tenantSlug && <Link href="/admin/getting-started" className="inline-flex min-h-11 items-center px-2 text-sm text-brand">建站清单</Link>}
        {tenantSlug && (role === "OWNER" || role === "ADMIN") && <AiAssistantLauncher />}
        {tenantSlug && <CreditsPill />}
        <ModeToggle />
        <div className="hidden text-right sm:block">
          <p className="text-sm text-text">{user?.name ?? user?.email}</p>
          <p className="text-xs text-text-soft">{user?.email}</p>
        </div>
        <ChangePasswordButton />
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            logout();
            router.replace("/login");
          }}
        >
          退出
        </Button>
      </div>
    </header>
  );
}
