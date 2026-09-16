import Link from 'next/link';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import type { Metadata } from 'next';
import { api, NotFoundError, mediaSrc } from '@/lib/api';
import type { PublicPostDetail } from '@/lib/api';
import { formatDate } from '@/lib/site/format';
import { JsonLd } from '@/components/site/JsonLd';
import { Markdown } from '@/components/site/Markdown';
import { BlockRenderer } from '@/components/site/blocks/BlockRenderer';
import { resolveLayout } from '@/lib/theme/layout';
import { MarketingShell } from '@/components/marketing/MarketingShell';
import { getMarketingAppBase, getMarketingTenantSlug } from '@/lib/marketing/blog-tenant';

const SITE_NAME = 'Site Builder Studio';

// 租户 slug 只来自 env。未配置 → 404;404 → null;其它错误也降级为 404(绝不 500),
// 但留一条 warn 方便排查。
async function fetchPost(slug: string): Promise<PublicPostDetail | null> {
  const tenantSlug = getMarketingTenantSlug();
  if (!tenantSlug) return null;
  try {
    return await api.getPublicPost(slug, tenantSlug);
  } catch (e) {
    if (!(e instanceof NotFoundError)) console.warn('[marketing-blog] 取文章详情失败，按 404 处理', e);
    return null;
  }
}

// canonical 基址:显式配置的根域优先;没有就按当前请求的协议 + host 拼(营销站跑在根域上)。
async function canonicalBase(): Promise<string> {
  const explicit = getMarketingAppBase();
  if (explicit) return explicit;
  const requestHeaders = await headers();
  const host = requestHeaders.get('host') ?? 'localhost:3200';
  const proto = requestHeaders.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const protocol = proto === 'http' || proto === 'https' ? proto : local ? 'http' : 'https';
  return `${protocol}://${host}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await fetchPost(slug);
  if (!post) return { title: `文章未找到 | ${SITE_NAME}` };
  const canonical = `${await canonicalBase()}/blog/${post.slug}`;
  const title = post.seo?.metaTitle?.trim() || post.title;
  const description = post.seo?.metaDesc?.trim() || post.excerpt;
  const image = post.seo?.ogImage || post.coverImage;
  return {
    title: `${title} | ${SITE_NAME}`,
    description,
    alternates: { canonical },
    openGraph: {
      type: 'article',
      title,
      description,
      url: canonical,
      siteName: SITE_NAME,
      publishedTime: post.publishedAt,
      images: image ? [{ url: mediaSrc(image), alt: post.title }] : undefined,
    },
    ...(post.seo?.noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function MarketingBlogDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await fetchPost(slug);
  if (!post) notFound();

  const base = await canonicalBase();
  const canonical = `${base}/blog/${post.slug}`;
  const jsonLd =
    (post.seo?.jsonLd as Record<string, unknown> | undefined) ?? {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: post.title,
      description: post.excerpt,
      ...(post.coverImage ? { image: mediaSrc(post.coverImage) } : {}),
      datePublished: post.publishedAt,
      // dateModified 是新鲜度信号,但公开文章接口(PublicPostDetail)没有 updatedAt,
      // 要加得先改 contracts 再改 API 的公开投影 —— 改契约要单独评估,先留空。
      mainEntityOfPage: canonical,
      inLanguage: 'zh-CN',
      ...(post.author ? { author: { '@type': 'Organization', name: post.author } } : {}),
      publisher: { '@type': 'Organization', name: SITE_NAME },
    };

  // 页面上本来就有「博客 / 标题」的面包屑,补上对应的结构化数据。
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '博客', item: `${base}/blog` },
      { '@type': 'ListItem', position: 2, name: post.title, item: canonical },
    ],
  };

  // 与租户站详情页同一套选择逻辑:有 blocks 优先区块渲染,否则回退 markdown。
  const hasBlocks = Array.isArray(post.blocks) && post.blocks.length > 0;
  const tenantSlug = getMarketingTenantSlug() ?? undefined;
  const cfg = hasBlocks ? await api.getRuntimeConfig(tenantSlug).catch(() => null) : null;
  const layout = resolveLayout(cfg?.theme.tokens);

  return (
    <MarketingShell>
      <article className="mx-auto max-w-3xl px-6 py-12 sm:py-16">
        <JsonLd data={jsonLd} />
        <JsonLd data={breadcrumbJsonLd} />

        <nav className="text-sm text-text-soft">
          <Link href="/blog" className="hover:text-text">博客</Link>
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
                .join(' · ')}
            </p>
          )}
          {post.excerpt && <p className="text-text-soft">{post.excerpt}</p>}
        </header>

        {hasBlocks ? (
          <div className="pb-12">
            <BlockRenderer blocks={post.blocks!} tenantSlug={tenantSlug} layout={layout} />
          </div>
        ) : (
          <div className="pb-12">
            <Markdown content={post.content} />
          </div>
        )}

        <footer className="border-t border-border pt-6">
          <Link href="/blog" className="public-button-secondary">← 返回博客</Link>
        </footer>
      </article>
    </MarketingShell>
  );
}
