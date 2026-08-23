import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { api, NotFoundError, resolvePublicTenantSlug } from "@/lib/api";
import type { PageDto } from "@/lib/api";
import { Markdown } from "@/components/site/Markdown";
import { BlockRenderer } from "@/components/site/blocks/BlockRenderer";
import { resolveLayout } from "@/lib/theme/layout";
import { langParam, siteCanonical, type LangSearchParams } from "@/lib/site/list-meta";
import { renderCustomSlots } from "@/lib/site/custom-slots";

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
  searchParams?: Promise<LangSearchParams & { sb_sent?: string; sb_err?: string }>;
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
    // 插槽必须在这里也渲染一遍。这条分支是 middleware 判定失败时的降级路径
    // (API 慢/抖、边缘运行时没配 NEXT_PUBLIC_API_BASE),原本只把 customHtml 原样注入 ——
    // 于是 <div data-sb-block> 全部渲染成空 div:产品网格、博客列表,**以及联系/询价表单**
    // 一个都不出现。页面看着完好,只是彻底不产生询盘了,而且没有任何报错。
    // 与 /site/render 的差别到此只剩 CSP(那条路径是独立无 JS 文档),内容不再有差别。
    const host = (await headers()).get("host");
    const body = await renderCustomSlots(page.customHtml, {
      tenantSlug: resolvePublicTenantSlug(host),
      pagePath: `/site/pages/${slug}`,
      lang,
      sent: resolvedSearchParams?.sb_sent,
      err: resolvedSearchParams?.sb_err,
    });
    return (
      <>
        {/* 平台受控 takeover CSS(可信);page.customCss 已服务端消毒 */}
        <style dangerouslySetInnerHTML={{ __html: takeover + (page.customCss ?? "") }} />
        {/* page.customHtml 已服务端消毒(禁脚本/事件属性/危险协议与标签,见 custom-html.sanitizer);
            插槽内容由 custom-slots 渲染,其中所有取自数据的文本一律 escapeHtml */}
        <div data-sb-custom dangerouslySetInnerHTML={{ __html: body }} />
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
