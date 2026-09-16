import type { MetadataRoute } from 'next';
import { notFound } from 'next/navigation';
import { api } from '@/lib/api';
import { getMarketingTenantSlug } from '@/lib/marketing/blog-tenant';
import { canonicalBase, isMarketingRootRequest } from '@/lib/marketing/site-url';

// 营销根域的 sitemap。
//
// 此前是**有意不做**的,理由是「会与租户按 Host 的 sitemap 打架」。2026-09-16 复核后
// 推翻:租户的 sitemap/robots 根本不在 Next 上,而是 API 的 `SiteSeoController`
// (`/site/sitemap.xml`、`/site/robots.txt`,按 Host / X-Tenant-Slug 解析租户),
// web 侧既没有 middleware 也没有 rewrites,根路径 /sitemap.xml 是空着的。
//
// 原决策担心的情况只有一种会成立:生产反代把租户自定义域**不改写地**打到同一个 Next
// 实例根路径上。那个风险是真的,所以这里保留它的初衷 —— 用 Host 网关兜住,
// 非营销根域直接 404,而不是让整个营销站没有 sitemap。
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const STATIC_PATHS: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'] }[] = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/pricing', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/signup', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/partners', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/showcase', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/blog', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/help', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/legal/terms', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/legal/privacy', priority: 0.3, changeFrequency: 'yearly' },
];

// 行业示范站是 noindex 的(见 showcase/[industry] 的 generateMetadata),不进 sitemap。

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!(await isMarketingRootRequest())) notFound();
  const base = await canonicalBase();
  const now = new Date();

  const entries: MetadataRoute.Sitemap = STATIC_PATHS.map((e) => ({
    url: e.path === '/' ? base : `${base}${e.path}`,
    lastModified: now,
    changeFrequency: e.changeFrequency,
    priority: e.priority,
  }));

  // 博客文章:取不到就只发静态页,不要让整个 sitemap 挂掉。
  const tenantSlug = getMarketingTenantSlug();
  if (tenantSlug) {
    try {
      const posts = await api.getPublicPosts({ tenantSlug, page: 1, pageSize: 200 });
      for (const post of posts.items ?? []) {
        entries.push({
          url: `${base}/blog/${post.slug}`,
          lastModified: post.publishedAt ? new Date(post.publishedAt) : now,
          changeFrequency: 'monthly',
          priority: 0.6,
        });
      }
    } catch {
      /* 文章取不到时静默降级为静态页清单 */
    }
  }

  return entries;
}
