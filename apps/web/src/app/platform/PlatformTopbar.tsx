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
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/10 bg-[#0b1220] px-6 text-slate-100 shadow-[0_1px_0_rgb(255_255_255/0.06)_inset]">
      <div>
        <h1 className="text-base font-semibold tracking-tight text-white">{title}</h1>
        <p className="text-xs text-slate-400">
          平台总控 <span className="ml-1 rounded-md border border-cyan-300/20 bg-cyan-300/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan-200">{platformRole ?? "—"}</span>
        </p>
      </div>

      <div className="flex items-center gap-3">
        <ModeToggle />
        <div className="hidden text-right sm:block">
          <p className="text-sm text-white">{user?.name ?? user?.email}</p>
          <p className="text-xs text-slate-400">{user?.email}</p>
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
