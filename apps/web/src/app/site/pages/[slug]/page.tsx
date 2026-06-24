import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { api, NotFoundError, resolvePublicTenantSlug } from "@/lib/api";
import type { PageDto } from "@/lib/api";
import { Markdown } from "@/components/site/Markdown";
import { BlockRenderer } from "@/components/site/blocks/BlockRenderer";
import { resolveLayout } from "@/lib/theme/layout";

// 通用页面对外渲染(server component)。仅 PUBLISHED;否则 404。
// lang 来自 ?lang= 查询串(前台切换器同步),命中译文时后端覆盖标题/正文。
async function fetchPage(slug: string, lang?: string): Promise<PageDto | null> {
  const host = headers().get("host");
  const tenantSlug = resolvePublicTenantSlug(host);
  try {
    return await api.getPublicPage(slug, tenantSlug, lang);
  } catch (e) {
    if (e instanceof NotFoundError) return null;
    throw e;
  }
}

function langOf(searchParams?: { lang?: string | string[] }): string | undefined {
  const v = searchParams?.lang;
  return Array.isArray(v) ? v[0] : v;
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams?: { lang?: string | string[] };
}): Promise<Metadata> {
  const page = await fetchPage(params.slug, langOf(searchParams));
  if (!page) return { title: "页面未找到" };
  return { title: page.title, openGraph: { title: page.title } };
}

export default async function SitePage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams?: { lang?: string | string[] };
}) {
  const lang = langOf(searchParams);
  const page = await fetchPage(params.slug, lang);
  if (!page) notFound();

  // 有 blocks 时优先渲染区块(全宽,各区块自带容器);否则回退 markdown content。
  const hasBlocks = Array.isArray(page.blocks) && page.blocks.length > 0;
  if (hasBlocks) {
    const tenantSlug = resolvePublicTenantSlug(headers().get("host"));
    // 拉 runtime-config 取站点结构变体(hero/card),传给 BlockRenderer。
    // 失败/缺失时 resolveLayout 回退 DEFAULT_LAYOUT,渲染不受影响。
    const cfg = await api.getRuntimeConfig(tenantSlug).catch(() => null);
    const layout = resolveLayout(cfg?.theme.tokens);
    return (
      <div className="-my-8">
        <BlockRenderer blocks={page.blocks!} tenantSlug={tenantSlug} lang={lang} layout={layout} />
      </div>
    );
  }

  return (
    <article className="mx-auto max-w-3xl">
      <header className="space-y-2 border-b border-border pb-6">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-text">{page.title}</h1>
      </header>
      <div className="pb-12">
        <Markdown content={page.content} />
      </div>
    </article>
  );
}
