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

  // 未正式上线的部署(测试机、预发布)必须整站禁收录:
  // 它跑在正式域名上,内容却是半成品 —— 法律页还是草稿、Demo 链接是占位、
  // AI 走 stub。这时被收录,等真上线要处理重复内容和留在索引里的草稿条款。
  // 正式上线时把 SITE_INDEXABLE 设为 1,只改一行配置。
  if (process.env.SITE_INDEXABLE?.trim() !== '1') {
    return { rules: [{ userAgent: '*', disallow: '/' }] };
  }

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
