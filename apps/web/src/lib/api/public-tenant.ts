// Public storefront routing key.
//
// Local development has no tenant hostname, so it uses an explicit tenant slug.
// Every non-local request preserves the complete browser hostname. The API then
// distinguishes platform subdomains from verified custom domains. Treating the
// first label of an arbitrary hostname as a slug would misroute shop.acme.com to
// tenant "shop" and makes www.acme.com fall back to the demo tenant.

const DEFAULT_SLUG = 'demo';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '']);

function normalizeHost(host: string | null | undefined): string | null {
  if (!host) return null;
  const first = host.split(',')[0]?.trim().toLowerCase() ?? '';
  if (!/^[a-z0-9.-]+(?::\d{1,5})?$/.test(first)) return null;
  return first.split(':')[0].replace(/\.$/, '');
}

/**
 * Backward-compatible name: the value is now a public routing key. It is a
 * slug only on local/dev hosts; in production it is the complete hostname.
 */
export function resolvePublicTenantSlug(host?: string | null): string {
  const hostname = normalizeHost(host);
  if (hostname && !LOCAL_HOSTS.has(hostname)) return hostname;
  return process.env.NEXT_PUBLIC_SITE_TENANT_SLUG ?? DEFAULT_SLUG;
}

export function getPublicTenantSlug(): string {
  const host = typeof window !== 'undefined' ? window.location.host : null;
  return resolvePublicTenantSlug(host);
}

/** Build the only supported tenant-scope headers for anonymous storefront IO. */
export function publicTenantHeaders(
  routingKey?: string,
): Record<string, string> {
  const key = routingKey ?? getPublicTenantSlug();
  // Tenant slugs are DNS labels and cannot contain dots. A dotted key is the
  // preserved hostname and must be resolved against ACTIVE Domain rows by API.
  return key.includes('.')
    ? { 'X-Site-Host': key }
    : { 'X-Tenant-Slug': key };
}
