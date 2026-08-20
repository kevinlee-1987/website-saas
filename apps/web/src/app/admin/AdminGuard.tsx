"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthProvider";

// Client-side route guard. Token lives in localStorage (MVP), so the gate runs
// after hydration; until `ready`, we render a quiet skeleton (no flash, no
// premature redirect).
export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { user, isPlatform, isReseller, ready } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ready && !user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    } else if (ready && isPlatform) {
      router.replace("/platform");
    } else if (ready && isReseller) {
      router.replace("/reseller");
    }
  }, [ready, user, isPlatform, isReseller, router, pathname]);

  if (!ready || !user || isPlatform || isReseller) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-brand" />
      </div>
    );
  }

  return <>{children}</>;
}
