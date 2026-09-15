// Central config for the API client layer. Mock vs real is decided here ONLY.
export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";

// MediaAsset.url from the real backend is relative (e.g. "/uploads/…"), served by
// the API origin — NOT the web app. Prefix relative paths with API_BASE so <img>
// resolves correctly; pass absolute (http/https/data/blob) URLs through untouched.
export function mediaSrc(url: string | undefined | null): string {
  if (!url) return "";
  // Curated, app-owned showcase assets live on the web origin, not API storage.
  if (/^\/showcase\/[a-z0-9-]+\.webp$/.test(url)) return url;
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  return `${API_BASE}${url.startsWith("/") ? "" : "/"}${url}`;
}

// srcset 里是一串「url 宽度w」;url 与 MediaAsset.url 同源(可能是 /uploads/… 相对路径),
// 逐个过 mediaSrc() 补上 API 源,否则 web(:3200)会按自己的域名去取而破图。
// 传空/undefined 返回 undefined —— 直接交给 <img srcSet> 即可(属性被省略)。
export function mediaSrcSet(srcset?: string | null): string | undefined {
  if (!srcset) return undefined;
  const parts = srcset
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [url, width] = part.split(/\s+/);
      if (!url) return "";
      return width ? `${mediaSrc(url)} ${width}` : mediaSrc(url);
    })
    .filter(Boolean);
  return parts.length ? parts.join(", ") : undefined;
}

// Real backend is the DEFAULT. Set NEXT_PUBLIC_USE_MOCK=1 ONLY for offline demo
// (in-memory mock client). Anything else (unset / "0") hits the real API.
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "1";

// Where the JWT + active tenant slug live in the browser.
export const TOKEN_KEY = "sb.token";
export const TENANT_SLUG_KEY = "sb.tenant";
export const USER_KEY = "sb.user";
// "platform" -> super-admin session (no tenant slug); "tenant" -> normal user.
export const SESSION_KIND_KEY = "sb.kind";
// Platform role for a platform session (SUPER_ADMIN / SALES / ...); nav gating.
export const PLATFORM_ROLE_KEY = "sb.prole";
// Tenant membership role of the active slug (OWNER/ADMIN/EDITOR/VIEWER); persisted
// so a page reload restores the REAL role instead of defaulting to OWNER (RoleGate).
export const TENANT_ROLE_KEY = "sb.trole";
export const RESELLER_SLUG_KEY = "sb.reseller";
export const RESELLER_ROLE_KEY = "sb.rrole";

// 第三身份: 买家门户会话 (/site/portal/**). 与租户/平台 token 完全分开,
// 互不串。买家门户请求带 Authorization: Bearer <这里的 token> + X-Tenant-Slug。
export const CUSTOMER_TOKEN_KEY = "sb.customer.token";
export const CUSTOMER_KEY = "sb.customer";
