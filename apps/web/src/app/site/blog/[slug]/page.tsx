import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { api, NotFoundError, resolvePublicTenantSlug, mediaSrc } from "@/lib/api";
import type { PublicPostDetail } from "@/lib/api";
import { formatDate } from "@/lib/site/format";
import { metadataFromSeo } from "@/lib/site/seo";
import { JsonLd } from "@/components/site/JsonLd";
import { Markdown } from "@/components/site/Markdown";
import { BlockRenderer } from "@/components/site/blocks/BlockRenderer";
import { resolveLayout } from "@/lib/theme/layout";
import { st } from "@/lib/site/i18n";
import { langParam, siteCanonical, type LangSearchParams } from "@/lib/site/list-meta";
import { getMarketingAppBase, isMarketingTenantRequest } from "@/lib/marketing/blog-tenant";

// lang 来自 ?lang= 查询串(前台切换器同步过来),命中译文时后端覆盖标题/摘要/正文。
async function fetchPost(slug: string, lang?: string): Promise<PublicPostDetail | null> {
  const host = (await headers()).get("host");
  const tenantSlug = resolvePublicTenantSlug(host);
  try {
    return await api.getPublicPost(slug, tenantSlug, lang);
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
  const post = await fetchPost(slug, langParam(resolvedSearchParams));
  if (!post) return { title: "文章未找到" };
  const meta = metadataFromSeo(post.seo, {
    title: post.title,
    description: post.excerpt,
    canonicalUrl: await siteCanonical(`/site/blog/${slug}`),
  });
  // 营销博客复用本租户的文章:租户站这份是重复内容,noindex 并把 canonical 指向根域 /blog/<slug>。
  // MARKETING_TENANT_SLUG 未配置时 isMarketingTenantRequest 恒 false,下面不生效。
  if (isMarketingTenantRequest((await headers()).get("host"))) {
    meta.robots = { index: false, follow: true };
    const base = getMarketingAppBase();
    if (base) meta.alternates = { ...meta.alternates, canonical: `${base}/blog/${slug}` };
  }
  return meta;
}

export default async function BlogDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<LangSearchParams>;
}) {
  const { slug } = await params;
  const resolvedSearchParams = await searchParams;
  const lang = langParam(resolvedSearchParams);
  const post = await fetchPost(slug, lang);
  if (!post) notFound();

  const jsonLd =
    (post.seo?.jsonLd as Record<string, unknown> | undefined) ?? {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description: post.excerpt,
      ...(post.coverImage ? { image: mediaSrc(post.coverImage) } : {}),
      datePublished: post.publishedAt,
    };

  // 有 blocks 时优先用区块渲染正文;否则回退 markdown。
  const hasBlocks = Array.isArray(post.blocks) && post.blocks.length > 0;
  const tenantSlug = resolvePublicTenantSlug((await headers()).get("host"));
  // 始终取一次 runtime-config:供区块布局 + 解析外壳语言(?lang= > 站点默认语言)。
  const cfg = await api.getRuntimeConfig(tenantSlug).catch(() => null);
  // 外壳语言:?lang= 优先,否则站点默认语言(用于面包屑等框架文案)。
  const shellLang = lang ?? cfg?.site.defaultLocale ?? "zh";
  const layout = resolveLayout(cfg?.theme.tokens);

  return (
    <article className="mx-auto max-w-3xl">
      <JsonLd data={jsonLd} />

      <nav className="text-sm text-text-soft">
        <Link href="/site/blog" className="hover:text-text">{st(shellLang, "blog.title")}</Link>
        <span className="mx-1.5">/</span>
        <span className="text-text">{post.title}</span>
      </nav>

      {post.coverImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mediaSrc(post.coverImage)}
          alt={post.title}
          className="mt-6 aspect-[16/9] w-full rounded-2xl border border-border object-cover"
        />
      )}

      <header className="mt-6 space-y-2 border-b border-border pb-6">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-text">{post.title}</h1>
        {(post.author || post.publishedAt) && (
          <p className="text-sm text-text-soft">
            {[post.author, post.publishedAt ? formatDate(post.publishedAt) : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        {post.excerpt && <p className="text-text-soft">{post.excerpt}</p>}
      </header>

      {hasBlocks ? (
        // 区块各自带容器/留白;用负 margin 抵消 article 的 max-w 约束以全宽呈现。
        <div className="pb-12">
          <BlockRenderer blocks={post.blocks!} tenantSlug={tenantSlug} lang={lang} layout={layout} />
        </div>
      ) : (
        <div className="pb-12">
          <Markdown content={post.content} />
        </div>
      )}
    </article>
  );
}
