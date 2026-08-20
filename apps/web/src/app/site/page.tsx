import type { Metadata } from "next";
import { headers } from "next/headers";
import { api, resolvePublicTenantSlug, NotFoundError } from "@/lib/api";
import { siteMetaContext, langParam } from "@/lib/site/list-meta";
import { st } from "@/lib/site/i18n";
import { BlockRenderer } from "@/components/site/blocks/BlockRenderer";
import { resolveLayout } from "@/lib/theme/layout";
import { HomeClient } from "./HomeClient";

// Server component:首屏注入本地化 <title>/<meta description>(SEO)。
export async function generateMetadata({
  searchParams,
}: {
  searchParams?: Promise<{ lang?: string | string[] }>;
}): Promise<Metadata> {
  const { lang, name, canonicalBase } = await siteMetaContext(searchParams);
  return {
    title: name,
    description: st(lang, "home.heroSubtitle"),
    alternates: { canonical: `${canonicalBase}/site` },
  };
}

// 首页:若存在 slug='home' 的已发布页面(可视化区块搭建)→ 用 BlockRenderer 渲染其区块,
// 让运营可用区块自由设计首页;否则回退到自动首页(HomeClient:hero + 精选产品 + 最新文章)。
export default async function SiteHomePage({
  searchParams,
}: {
  searchParams?: Promise<{ lang?: string | string[] }>;
}) {
  const tenantSlug = resolvePublicTenantSlug((await headers()).get("host"));
  const lang = langParam(await searchParams);

  let homePage = null;
  try {
    homePage = await api.getPublicPage("home", tenantSlug, lang);
  } catch (e) {
    if (!(e instanceof NotFoundError)) throw e; // 404 = 无 home 页 → 回退;真错误抛出
  }

  const blocks = homePage && Array.isArray(homePage.blocks) ? homePage.blocks : [];
  if (blocks.length > 0) {
    const cfg = await api.getRuntimeConfig(tenantSlug).catch(() => null);
    const layout = resolveLayout(cfg?.theme.tokens);
    // 不再包一层 -mx-4:各区块自身按需 bleed(hero/carousel),与 blog/pages 详情页一致;
    // 双重 -mx-4 会在移动端左右各多冒 16px 造成横向溢出。
    return <BlockRenderer blocks={blocks} tenantSlug={tenantSlug} lang={lang} layout={layout} />;
  }

  return <HomeClient />;
}
