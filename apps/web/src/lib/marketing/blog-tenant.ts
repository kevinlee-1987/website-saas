// 营销站博客复用「平台自有租户」的博客:服务端用 MARKETING_TENANT_SLUG 取该租户
// 已发布文章。slug **只来自 env**,绝不接受 query / host 覆盖 —— 公开缓存按租户头
// Vary,可控参数会变成跨租户读取入口。仅服务端使用(读 process.env,无 "use client")。

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '']);

function normalizeHost(host: string | null | undefined): string | null {
  if (!host) return null;
  const first = host.split(',')[0]?.trim().toLowerCase() ?? '';
  if (!/^[a-z0-9.-]+(?::\d{1,5})?$/.test(first)) return null;
  return first.split(':')[0].replace(/\.$/, '');
}

function envTrimmed(name: string): string | null {
  const v = process.env[name]?.trim();
  return v ? v : null;
}

export function getMarketingTenantSlug(): string | null {
  return envTrimmed('MARKETING_TENANT_SLUG');
}

export function getMarketingTenantHost(): string | null {
  return normalizeHost(envTrimmed('MARKETING_TENANT_HOST'));
}

/**
 * 当前请求是否落在营销博客所用的租户站上(用于给租户站 /site/blog 加 noindex,
 * 避免与根域 /blog 重复收录)。env 未配置时恒为 false,完全无副作用。
 */
export function isMarketingTenantRequest(host: string | null): boolean {
  const slug = getMarketingTenantSlug();
  if (!slug) return false;
  const hostname = normalizeHost(host);
  const marketingHost = getMarketingTenantHost();
  if (marketingHost && hostname === marketingHost) return true;
  // 本地没有租户主机名,前台按 NEXT_PUBLIC_SITE_TENANT_SLUG 路由(见 public-tenant.ts)。
  const local = hostname === null || LOCAL_HOSTS.has(hostname);
  return local && process.env.NEXT_PUBLIC_SITE_TENANT_SLUG === slug;
}

/**
 * 营销站根域基址(无尾斜杠),用于 canonical:NEXT_PUBLIC_APP_BASE > APP_PUBLIC_BASE >
 * MARKETING_TENANT_HOST 去掉第一个 label 的父域(https)。都没有返回 null。
 */
export function getMarketingAppBase(): string | null {
  const explicit = envTrimmed('NEXT_PUBLIC_APP_BASE') ?? envTrimmed('APP_PUBLIC_BASE');
  if (explicit && /^https?:\/\//i.test(explicit)) return explicit.replace(/\/+$/, '');
  const host = getMarketingTenantHost();
  if (!host) return null;
  const parent = host.split('.').slice(1).join('.');
  return parent.includes('.') ? `https://${parent}` : null;
}
