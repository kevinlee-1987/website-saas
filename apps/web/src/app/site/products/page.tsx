import type { Metadata } from "next";
import { siteMetaContext } from "@/lib/site/list-meta";
import { st } from "@/lib/site/i18n";
import { ProductsClient } from "./ProductsClient";

// Server component:列表页首屏注入本地化 <title>/<meta description>(SEO),
// 商品数据由 ProductsClient(client)按 ?lang=/分类/分页 取数渲染。
export async function generateMetadata({
  searchParams,
}: {
  searchParams?: Promise<{ lang?: string | string[] }>;
}): Promise<Metadata> {
  const { lang, name, canonicalBase } = await siteMetaContext(searchParams);
  return {
    title: `${st(lang, "products.title")} · ${name}`,
    description: st(lang, "products.subtitle"),
    alternates: { canonical: `${canonicalBase}/site/products` },
  };
}

export default function ProductsPage() {
  return <ProductsClient />;
}
