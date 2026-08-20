import type { Metadata } from "next";
import { siteMetaContext } from "@/lib/site/list-meta";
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
  return {
    title: `${st(lang, "blog.title")} · ${name}`,
    description: st(lang, "blog.subtitle"),
    alternates: { canonical: `${canonicalBase}/site/blog` },
  };
}

export default function BlogPage() {
  return <BlogClient />;
}
