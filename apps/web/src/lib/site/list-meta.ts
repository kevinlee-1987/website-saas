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
): Promise<{ lang: string; name: string }> {
  const slug = resolvePublicTenantSlug((await headers()).get("host"));
  const cfg = await api.getRuntimeConfig(slug).catch(() => null);
  const lang = langParam(await searchParams) ?? cfg?.site.defaultLocale ?? "en";
  const name = cfg?.site.name ?? "Site";
  return { lang, name };
}
