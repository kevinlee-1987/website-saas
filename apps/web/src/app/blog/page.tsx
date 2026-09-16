import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';
import type { PublicList, PublicPostListItem } from '@/lib/api';
import { MarketingShell } from '@/components/marketing/MarketingShell';
import { canonicalFor } from '@/lib/marketing/site-url';
import { getMarketingTenantSlug } from '@/lib/marketing/blog-tenant';
import { MarketingPostCard } from './MarketingPostCard';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: '建站与获客笔记',
    description:
      '写给外贸工厂老板的建站与获客笔记：为什么要有自己的网站、AI 建站到底做什么、网站上线后怎么持续带来询盘。',
    alternates: { canonical: await canonicalFor('/blog') },
  };
}

const PAGE_SIZE = 12;

function parsePage(raw: string | string[] | undefined): number {
  const v = Array.isArray(raw) ? raw[0] : raw;
  const n = Number.parseInt(v ?? '1', 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

// 营销博客复用平台自有租户的已发布文章;租户 slug 只来自 env(见 blog-tenant.ts)。
// env 未配置、租户不存在或接口报错 → 空态,绝不 500。
async function fetchPosts(page: number): Promise<PublicList<PublicPostListItem> | null> {
  const tenantSlug = getMarketingTenantSlug();
  if (!tenantSlug) return null;
  try {
    return await api.getPublicPosts({ tenantSlug, page, pageSize: PAGE_SIZE });
  } catch (e) {
    console.warn('[marketing-blog] 取文章列表失败，渲染空态', e);
    return null;
  }
}

function EmptyState({ beyondLastPage }: { beyondLastPage: boolean }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-surface-2 px-6 py-16 text-center">
      <h2 className="text-xl font-semibold text-text">
        {beyondLastPage ? '这一页没有文章' : '博客即将上线'}
      </h2>
      <p className="mt-3 text-sm leading-7 text-text-soft">
        {beyondLastPage
          ? '你翻到的页码超出了文章数量。'
          : '我们正在整理第一批写给外贸工厂老板的建站与获客笔记，先看看行业案例吧。'}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {beyondLastPage ? (
          <Link href="/blog" className="public-button-secondary">回到第一页</Link>
        ) : (
          <Link href="/showcase" className="public-button-secondary">看行业案例 ↗</Link>
        )}
      </div>
    </div>
  );
}

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const page = parsePage((await searchParams).page);
  const list = await fetchPosts(page);
  const items = list?.items ?? [];
  const total = list?.total ?? 0;
  const pageSize = list?.pageSize || PAGE_SIZE;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const hasPrev = page > 1;
  const hasNext = page < lastPage;

  return (
    <MarketingShell>
      <section className="mx-auto max-w-7xl px-6 py-12 sm:py-16">
        <p className="text-sm text-text-soft">博客</p>
        <h1 className="mt-3 text-3xl font-semibold leading-snug sm:text-4xl">
          写给外贸工厂老板的建站与获客笔记
        </h1>
        <p className="mt-4 max-w-2xl leading-7 text-text-soft">
          不讲概念，只讲一个工厂网站从做出来到持续带来询盘，中间每一步具体要做什么。
        </p>

        <div className="mt-10">
          {items.length === 0 ? (
            <EmptyState beyondLastPage={total > 0 && page > lastPage} />
          ) : (
            <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((post) => (
                <MarketingPostCard key={post.id} post={post} />
              ))}
            </div>
          )}
        </div>

        {total > pageSize ? (
          <nav aria-label="分页" className="mt-10 flex items-center justify-between text-sm">
            {hasPrev ? (
              <Link href={page - 1 === 1 ? '/blog' : `/blog?page=${page - 1}`} className="public-button-secondary">
                上一页
              </Link>
            ) : (
              <span />
            )}
            <span className="text-text-soft">
              第 {page} / {lastPage} 页
            </span>
            {hasNext ? (
              <Link href={`/blog?page=${page + 1}`} className="public-button-secondary">
                下一页
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </section>
    </MarketingShell>
  );
}
