// 服务端工具:为 storefront 首页/列表页(client 组件)提供 generateMetadata 所需的
// 站点名 + 外壳语言。只在 server component 的 generateMetadata 里调用(用了 headers())。
import { headers } from "next/headers";
import { api, resolvePublicTenantSlug } from "@/lib/api";

export function langParam(searchParams?: { lang?: string | string[] }): string | undefined {
  const v = searchParams?.lang;
  return Array.isArray(v) ? v[0] : v;
}

// 取当前租户站点名 + 生效语言(?lang= > 站点默认语言 > en)。
export async function siteMetaContext(
  searchParams?: { lang?: string | string[] },
): Promise<{ lang: string; name: string }> {
  const slug = resolvePublicTenantSlug(headers().get("host"));
  const cfg = await api.getRuntimeConfig(slug).catch(() => null);
  const lang = langParam(searchParams) ?? cfg?.site.defaultLocale ?? "en";
  const name = cfg?.site.name ?? "Site";
  return { lang, name };
}
