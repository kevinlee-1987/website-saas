// Public storefront tenant resolution.
//
// The public site (/site/**) is consumed by anonymous visitors (no login, no
// localStorage token). In production each tenant is reached on its own subdomain
// (acme.example.com -> slug "acme"); the host header carries the scope. Locally
// there are no subdomains, so we fall back to a fixed slug from env (default
// "demo"), mirroring how the admin runtime-config preview resolves its tenant.
//
// Works on both server (generateMetadata / RSC fetch) and client. Subdomain
// parsing is wired here so production only needs the env removed + a real host.

const DEFAULT_SLUG = "demo";

// Hosts that are NOT a tenant subdomain (apex / dev). Extend in prod as needed.
const BARE_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", ""]);

function slugFromHost(host: string | null | undefined): string | null {
  if (!host) return null;
  const name = host.split(":")[0].toLowerCase(); // strip port
  if (BARE_HOSTS.has(name)) return null;
  const parts = name.split(".");
  // need at least sub.domain.tld to treat the first label as a tenant slug
  if (parts.length < 3) return null;
  const [first] = parts;
  if (!first || first === "www") return null;
  return first;
}

// Server-side: pass the request Host header (from next/headers) to resolve the
// tenant; falls back to the env / default when there is no usable subdomain.
export function resolvePublicTenantSlug(host?: string | null): string {
  return (
    slugFromHost(host) ??
    process.env.NEXT_PUBLIC_SITE_TENANT_SLUG ??
    DEFAULT_SLUG
  );
}

// Client-side convenience: read the current browser host (no header access).
export function getPublicTenantSlug(): string {
  const host = typeof window !== "undefined" ? window.location.host : null;
  return resolvePublicTenantSlug(host);
}
