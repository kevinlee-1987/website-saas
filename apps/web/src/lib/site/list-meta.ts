// 服务端工具:为 storefront 首页/列表页(client 组件)提供 generateMetadata 所需的
// 站点名 + 外壳语言。只在 server component 的 generateMetadata 里调用(用了 headers())。
import { headers } from "next/headers";
import { api, resolvePublicTenantSlug } from "@/lib/api";

export type LangSearchParams = { lang?: string | string[] };

export function langParam(searchParams?: LangSearchParams): string | undefined {
  const v = searchParams?.lang;
  return Array.isArray(v) ? v[0] : v;
}

// 取当前租户站点名 + 生效语言(?lang= > 站点默认语言 > en)。
// searchParams 为 Next 15+ 的异步 searchParams(Promise),调用方直接透传。
export async function siteMetaContext(
  searchParams?: Promise<LangSearchParams | undefined>,
): Promise<{ lang: string; name: string; canonicalBase: string }> {
  const requestHeaders = await headers();
  const rawHost = requestHeaders.get("host") ?? "localhost:3200";
  const slug = resolvePublicTenantSlug(rawHost);
  const cfg = await api.getRuntimeConfig(slug).catch(() => null);
  const lang = langParam(await searchParams) ?? cfg?.site.defaultLocale ?? "en";
  const name = cfg?.site.name ?? "Site";
  const primary = cfg?.site.primaryDomain?.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const protoHeader = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost);
  const protocol = protoHeader === "http" || protoHeader === "https"
    ? protoHeader
    : local
      ? "http"
      : "https";
  const canonicalBase = primary ? `https://${primary}` : `${protocol}://${rawHost}`;
  return { lang, name, canonicalBase };
}

export async function siteCanonical(path: string): Promise<string> {
  const { canonicalBase } = await siteMetaContext();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${canonicalBase}${normalizedPath}`;
}
