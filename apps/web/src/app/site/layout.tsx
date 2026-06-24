import { Suspense } from "react";
import { SiteShell } from "@/components/site/SiteShell";
import { SiteLangProvider } from "@/components/site/SiteLangProvider";

// All /site/** pages render inside the themed storefront chrome.
// The 7 theme-console fonts are loaded once at the ROOT layout (their CSS
// variables are available app-wide), so no font wiring is needed here.
// SiteLangProvider 提供前台语言上下文(读 runtime-config.locales + ?lang/localStorage)。
// useSearchParams 需要 Suspense 边界。
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <SiteLangProvider>
        <SiteShell>{children}</SiteShell>
      </SiteLangProvider>
    </Suspense>
  );
}
