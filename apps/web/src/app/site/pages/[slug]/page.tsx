import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { api, NotFoundError, resolvePublicTenantSlug } from "@/lib/api";
import type { PageDto } from "@/lib/api";
import { Markdown } from "@/components/site/Markdown";
import { BlockRenderer } from "@/components/site/blocks/BlockRenderer";
import { resolveLayout } from "@/lib/theme/layout";
import { langParam, siteCanonical, type LangSearchParams } from "@/lib/site/list-meta";

// 通用页面对外渲染(server component)。仅 PUBLISHED;否则 404。
// lang 来自 ?lang= 查询串(前台切换器同步),命中译文时后端覆盖标题/正文。
async function fetchPage(slug: string, lang?: string): Promise<PageDto | null> {
  const host = (await headers()).get("host");
  const tenantSlug = resolvePublicTenantSlug(host);
  try {
    return await api.getPublicPage(slug, tenantSlug, lang);
  } catch (e) {
    if (e instanceof NotFoundError) return null;
    throw e;
  }
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<LangSearchParams>;
}): Promise<Metadata> {
  const { slug } = await params;
  const resolvedSearchParams = await searchParams;
  const page = await fetchPage(slug, langParam(resolvedSearchParams));
  if (!page) return { title: "页面未找到" };
  return {
    title: page.title,
    openGraph: { title: page.title },
    alternates: { canonical: await siteCanonical(`/site/pages/${slug}`) },
  };
}

export default async function SitePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<LangSearchParams>;
}) {
  const { slug } = await params;
  const resolvedSearchParams = await searchParams;
  const lang = langParam(resolvedSearchParams);
  const page = await fetchPage(slug, lang);
  if (!page) notFound();

  // custom 模式:整页自定义 HTML/CSS(已服务端消毒)。整页接管 —— 平台注入受控 style 隐藏
  // SiteShell 头/尾 + 重置 main 容器,客户自带版面;再注入消毒后的 customCss 与 body HTML。
  if (page.renderMode === "custom" && page.customHtml) {
    const takeover =
      "[data-site-header],[data-site-footer]{display:none!important}" +
      "[data-site-main]{max-width:none!important;padding:0!important;margin:0!important}";
    return (
      <>
        {/* 平台受控 takeover CSS(可信);page.customCss 已服务端消毒 */}
        <style dangerouslySetInnerHTML={{ __html: takeover + (page.customCss ?? "") }} />
        {/* page.customHtml 已服务端消毒(禁脚本/事件属性/危险协议与标签,见 custom-html.sanitizer) */}
        <div data-sb-custom dangerouslySetInnerHTML={{ __html: page.customHtml }} />
      </>
    );
  }

  // 有 blocks 时优先渲染区块(全宽,各区块自带容器);否则回退 markdown content。
  const hasBlocks = Array.isArray(page.blocks) && page.blocks.length > 0;
  if (hasBlocks) {
    const tenantSlug = resolvePublicTenantSlug((await headers()).get("host"));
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
