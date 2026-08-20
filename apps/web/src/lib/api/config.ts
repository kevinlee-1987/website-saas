// Central config for the API client layer. Mock vs real is decided here ONLY.
export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";

// MediaAsset.url from the real backend is relative (e.g. "/uploads/…"), served by
// the API origin — NOT the web app. Prefix relative paths with API_BASE so <img>
// resolves correctly; pass absolute (http/https/data/blob) URLs through untouched.
export function mediaSrc(url: string | undefined | null): string {
  if (!url) return "";
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  return `${API_BASE}${url.startsWith("/") ? "" : "/"}${url}`;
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
