"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthProvider";

// Platform route guard. Only a platform super-admin session (memberships empty
// -> isPlatform) may stay here. A tenant user that wanders in is bounced to
// /admin; an anonymous visitor is sent to /login. Runs after hydration so there
// is no flash / premature redirect.
export function PlatformGuard({ children }: { children: React.ReactNode }) {
  const { user, isPlatform, isReseller, ready } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    } else if (!isPlatform) {
      router.replace(isReseller ? "/reseller" : "/admin");
    }
  }, [ready, user, isPlatform, isReseller, router, pathname]);

  if (!ready || !user || !isPlatform) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-brand" />
      </div>
    );
  }

  return <>{children}</>;
}
