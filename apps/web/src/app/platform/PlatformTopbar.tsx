"use client";

import { useAuth } from "@/lib/auth/AuthProvider";
import { useRouter } from "next/navigation";
import { ModeToggle } from "@/components/ModeToggle";
import { Button } from "@site-builder/ui";
import { ChangePasswordButton } from "@/components/account/ChangePasswordButton";

export function PlatformTopbar({ title }: { title: string }) {
  const { user, logout, platformRole } = useAuth();
  const router = useRouter();

  return (
    <header className="flex h-16 items-center justify-between border-b border-border bg-surface/80 px-6 backdrop-blur">
      <div>
        <h1 className="text-base font-semibold tracking-tight text-text">{title}</h1>
        <p className="text-xs text-text-soft">
          平台总控 <span className="ml-1 rounded-md bg-brand/12 px-1.5 py-0.5 text-[10px] font-medium text-brand">{platformRole ?? "—"}</span>
        </p>
      </div>

      <div className="flex items-center gap-3">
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
