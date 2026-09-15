import type { Metadata } from "next";
import { headers } from "next/headers";
import { siteMetaContext } from "@/lib/site/list-meta";
import { getMarketingAppBase, isMarketingTenantRequest } from "@/lib/marketing/blog-tenant";
import { st } from "@/lib/site/i18n";
import { BlogClient } from "./BlogClient";

// Server component:博客列表首屏注入本地化 <title>/<meta description>(SEO),
// 文章数据由 BlogClient(client)按 ?lang=/分页 取数渲染。
export async function generateMetadata({
  searchParams,
}: {
  searchParams?: Promise<{ lang?: string | string[] }>;
}): Promise<Metadata> {
  const { lang, name, canonicalBase } = await siteMetaContext(searchParams);
  const meta: Metadata = {
    title: `${st(lang, "blog.title")} · ${name}`,
    description: st(lang, "blog.subtitle"),
    alternates: { canonical: `${canonicalBase}/site/blog` },
  };
  // 营销博客复用本租户的文章:租户站这份是重复内容,noindex 并把 canonical 指向根域 /blog。
  // MARKETING_TENANT_SLUG 未配置时 isMarketingTenantRequest 恒 false,下面不生效。
  if (isMarketingTenantRequest((await headers()).get("host"))) {
    meta.robots = { index: false, follow: true };
    const base = getMarketingAppBase();
    if (base) meta.alternates = { canonical: `${base}/blog` };
  }
  return meta;
}

export default function BlogPage() {
  return <BlogClient />;
}
