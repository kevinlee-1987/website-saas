import { headers } from 'next/headers';
import { getMarketingAppBase, getMarketingTenantHost } from './blog-tenant';

// 营销站的对外基址与 canonical。原来只有 blog/[slug] 里有一份,其余营销页一律没有
// canonical —— /pricing 有四条 `?plan=` 带参链接、/showcase 有 `?style=`、`?device=`,
// 没有 canonical 就是每个参数版本各自被收录。抽出来给所有营销页共用。

/** canonical 基址(无尾斜杠):显式配置的根域优先;没有就按当前请求的协议 + host 拼。 */
export async function canonicalBase(): Promise<string> {
  const explicit = getMarketingAppBase();
  if (explicit) return explicit;
  const requestHeaders = await headers();
  const host = requestHeaders.get('host') ?? 'localhost:3200';
  const proto = requestHeaders.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const protocol = proto === 'http' || proto === 'https' ? proto : local ? 'http' : 'https';
  return `${protocol}://${host}`;
}

/**
 * 同步版基址,只读环境变量,**不碰 headers()**。
 *
 * JSON-LD 要写在页面正文里,如果为它去 await headers(),整个页面组件就得变成
 * async server component —— 那样同步渲染的单元测试会直接崩。结构化数据里的 URL
 * 用配置好的根域就够了(生产一定配);没配时返回 null,调用方省掉 url 字段。
 */
export function marketingBaseSync(): string | null {
  return getMarketingAppBase();
}

/** 给定站内路径,返回绝对 canonical URL。`path` 以 / 开头。 */
export async function canonicalFor(path: string): Promise<string> {
  const base = await canonicalBase();
  return path === '/' ? base : `${base}${path}`;
}

/**
 * 当前请求是否落在营销根域上。
 *
 * robots.txt / sitemap.xml 必须过这一关:生产反代若把租户自定义域不改写地打到同一个
 * Next 实例根路径,`tenant.com/sitemap.xml` 会吐出营销站的 sitemap —— 那正是当初
 * 「营销根域不做 sitemap」这个决策想躲开的事。租户自己的 sitemap/robots 在 API 侧
 * (`/site/sitemap.xml`,按 Host 解析租户),与这里互不相干。
 *
 * 没有配置营销根域时(本机开发)一律放行,否则本地永远拿不到 robots.txt。
 */
export async function isMarketingRootRequest(): Promise<boolean> {
  const requestHeaders = await headers();
  const host = (requestHeaders.get('host') ?? '').split(':')[0].toLowerCase();
  if (!host) return false;
  if (/^(localhost|127\.0\.0\.1)$/.test(host)) return true;

  const base = getMarketingAppBase();
  if (base) {
    try {
      return new URL(base).hostname.toLowerCase() === host;
    } catch {
      return false;
    }
  }
  // 没配根域时,至少别把租户站(MARKETING_TENANT_HOST)当成营销根域。
  const tenantHost = getMarketingTenantHost();
  if (tenantHost && tenantHost === host) return false;
  return true;
}
