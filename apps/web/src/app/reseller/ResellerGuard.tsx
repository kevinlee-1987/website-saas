"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/AuthProvider";

export function ResellerGuard({ children }: { children: React.ReactNode }) {
  const { user, isPlatform, isReseller, ready } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (!isReseller) router.replace(isPlatform ? "/platform" : "/admin");
  }, [ready, user, isPlatform, isReseller, pathname, router]);

  if (!ready || !user || !isReseller) {
    return <div className="grid min-h-screen place-items-center bg-canvas"><div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-brand" /></div>;
  }
  return <>{children}</>;
}
