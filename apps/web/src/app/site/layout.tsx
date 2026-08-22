import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { api, resolvePublicTenantSlug } from "@/lib/api";
import { SiteShell } from "@/components/site/SiteShell";
import { SiteLangProvider } from "@/components/site/SiteLangProvider";

// Search Console 站点所有权验证。
//
// 平台托管着客户的站点与 DNS，所以所有权验证可以完全由平台程序化完成——
// 老板不需要注册 Google 账号、不需要自己贴验证码。这里把后端下发的令牌
// 渲染成 <meta name="google-site-verification">，Google 抓到它即认可所有权。
//
// 放在 layout 而不是 SiteShell：SiteShell 是 client component，无法可靠地写入 <head>。
// 取不到 runtime-config 时静默跳过——验证标签缺失只是暂时无法验证，
// 绝不能让它把整个前台 layout 拖挂。
export async function generateMetadata(): Promise<Metadata> {
  try {
    const host = (await headers()).get("host");
    const cfg = await api.getRuntimeConfig(resolvePublicTenantSlug(host));
    const token = cfg?.siteVerification;
    return token ? { verification: { google: token } } : {};
  } catch {
    return {};
  }
}

// All /site/** pages render inside the themed storefront chrome.
// The 7 theme-console fonts are loaded once at the ROOT layout (their CSS
// variables are available app-wide), so no font wiring is needed here.
// SiteLangProvider 提供前台语言上下文(读 runtime-config.locales + ?lang/localStorage)。
// useSearchParams 需要 Suspense 边界。
// 在服务端预取一次 runtime-config 并注入 provider。
// 不预取的话,SSR 那一遍 cfg 为 null,外壳语言兜底成英文 —— 中文站被爬到的
// 就是一份英文导航/页脚的 HTML。详见 SiteLangProvider 的注释。
// 取不到就传 null,provider 会退回原来的客户端拉取路径,不影响页面可用。
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const host = (await headers()).get("host");
  const cfg = await api.getRuntimeConfig(resolvePublicTenantSlug(host)).catch(() => null);
  return (
    <Suspense fallback={null}>
      <SiteLangProvider initialCfg={cfg}>
        <SiteShell>{children}</SiteShell>
      </SiteLangProvider>
    </Suspense>
  );
}
