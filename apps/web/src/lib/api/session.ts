"use client";

import {
  TOKEN_KEY,
  TENANT_SLUG_KEY,
  USER_KEY,
  SESSION_KIND_KEY,
  PLATFORM_ROLE_KEY,
  TENANT_ROLE_KEY,
  RESELLER_SLUG_KEY,
  RESELLER_ROLE_KEY,
  CUSTOMER_TOKEN_KEY,
  CUSTOMER_KEY,
} from "./config";
import type {
  AuthResult,
  PlatformRole,
  TenantRole,
  ResellerRole,
  CustomerSessionDto,
} from "./types";

type StoredCustomer = CustomerSessionDto["customer"];

// Browser-side session store. Tokens live in localStorage for the MVP; the active
// tenant slug is the multi-tenant scope sent as X-Tenant-Slug on every request.
// A platform super-admin session has NO tenant slug (kind="platform").
type StoredUser = AuthResult["user"];
export type SessionKind = "tenant" | "platform" | "reseller";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getTenantSlug(): string | null {
  if (typeof window === "undefined") return null;
  const slug = window.localStorage.getItem(TENANT_SLUG_KEY);
  return slug || null; // never return "" — platform requests must omit the header
}

export function getSessionKind(): SessionKind {
  if (typeof window === "undefined") return "tenant";
  const kind = window.localStorage.getItem(SESSION_KIND_KEY);
  return kind === "platform" || kind === "reseller" ? kind : "tenant";
}

export function getResellerSlug(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(RESELLER_SLUG_KEY) || null;
}

export function getResellerRole(): ResellerRole | null {
  if (typeof window === "undefined") return null;
  return (window.localStorage.getItem(RESELLER_ROLE_KEY) as ResellerRole | null) || null;
}

export function getUser(): StoredUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(USER_KEY);
  return raw ? (JSON.parse(raw) as StoredUser) : null;
}

// Platform role of the active platform session (null for tenant sessions).
export function getPlatformRole(): PlatformRole | null {
  if (typeof window === "undefined") return null;
  return (window.localStorage.getItem(PLATFORM_ROLE_KEY) as PlatformRole | null) || null;
}

// Tenant role of the active slug (null for platform sessions / not stored).
export function getTenantRole(): TenantRole | null {
  if (typeof window === "undefined") return null;
  return (window.localStorage.getItem(TENANT_ROLE_KEY) as TenantRole | null) || null;
}

export function setSession(auth: AuthResult, tenantSlug: string | null, kind: SessionKind) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, auth.token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(auth.user));
  window.localStorage.setItem(SESSION_KIND_KEY, kind);
  if (kind === "tenant" && tenantSlug) window.localStorage.setItem(TENANT_SLUG_KEY, tenantSlug);
  else window.localStorage.removeItem(TENANT_SLUG_KEY);
  if (kind === "reseller" && tenantSlug) {
    window.localStorage.setItem(RESELLER_SLUG_KEY, tenantSlug);
    const role = auth.resellerMemberships?.find((m) => m.slug === tenantSlug)?.role;
    if (role) window.localStorage.setItem(RESELLER_ROLE_KEY, role);
  } else {
    window.localStorage.removeItem(RESELLER_SLUG_KEY);
    window.localStorage.removeItem(RESELLER_ROLE_KEY);
  }
  if (auth.platformRole) window.localStorage.setItem(PLATFORM_ROLE_KEY, auth.platformRole);
  else window.localStorage.removeItem(PLATFORM_ROLE_KEY);
  // Persist the REAL tenant role of the active slug so reload doesn't default to OWNER.
  const tenantRole =
    kind !== "tenant"
      ? null
      : (auth.memberships.find((m) => m.slug === tenantSlug)?.role ??
        auth.memberships[0]?.role ??
        null);
  if (tenantRole) window.localStorage.setItem(TENANT_ROLE_KEY, tenantRole);
  else window.localStorage.removeItem(TENANT_ROLE_KEY);
}

export function clearSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
  window.localStorage.removeItem(TENANT_SLUG_KEY);
  window.localStorage.removeItem(SESSION_KIND_KEY);
  window.localStorage.removeItem(PLATFORM_ROLE_KEY);
  window.localStorage.removeItem(TENANT_ROLE_KEY);
  window.localStorage.removeItem(RESELLER_SLUG_KEY);
  window.localStorage.removeItem(RESELLER_ROLE_KEY);
}

// ---- 第三身份: 买家门户会话 (独立 storage; 与上面租户/平台 token 互不影响) ----
// 买家 token 单独存,门户页只读这个;后台 /admin 永远用 getToken() (租户 token),
// 所以买家 token 进不了后台,三身份会话隔离。

export function getCustomerToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(CUSTOMER_TOKEN_KEY);
}

export function getCustomer(): StoredCustomer | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(CUSTOMER_KEY);
  return raw ? (JSON.parse(raw) as StoredCustomer) : null;
}

export function setCustomerSession(session: CustomerSessionDto) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CUSTOMER_TOKEN_KEY, session.token);
  window.localStorage.setItem(CUSTOMER_KEY, JSON.stringify(session.customer));
}

export function clearCustomerSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(CUSTOMER_TOKEN_KEY);
  window.localStorage.removeItem(CUSTOMER_KEY);
}
