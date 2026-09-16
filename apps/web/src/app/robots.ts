import type { MetadataRoute } from 'next';
import { notFound } from 'next/navigation';
import { canonicalBase, isMarketingRootRequest } from '@/lib/marketing/site-url';

// 营销根域的 robots.txt。此前站点**没有** robots.txt(/robots.txt 返回 404 的 HTML 页),
// 于是 /admin /platform /reseller /login 四个后台入口全部可被抓取,
// 而且 /partners 里还有指向它们的公开链接,等于给爬虫指路。
//
// 按 Host 网关:租户自定义域有自己的 robots(API 侧 /site/robots.txt,按 Host 解析租户),
// 这份只能在营销根域上出现,否则会盖掉租户的。
export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (!(await isMarketingRootRequest())) notFound();
  const base = await canonicalBase();
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // 后台与登录:没有对外内容,收录了只会把空壳和登录页放进搜索结果。
        disallow: ['/admin', '/platform', '/reseller', '/login', '/api/'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
