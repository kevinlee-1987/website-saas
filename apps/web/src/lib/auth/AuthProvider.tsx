"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AuthResult, TenantRole, PlatformRole } from "@/lib/api";
import {
  getToken,
  getUser,
  getTenantSlug,
  getSessionKind,
  getPlatformRole,
  getTenantRole,
  setSession,
  clearSession,
} from "@/lib/api/session";

interface AuthState {
  user: AuthResult["user"] | null;
  memberships: AuthResult["memberships"];
  tenantSlug: string | null;
  role: TenantRole | null;
  isPlatform: boolean; // platform session (carries platformRole)
  platformRole: PlatformRole | null; // SUPER_ADMIN / SALES / ... for nav gating
  ready: boolean; // hydration done
}

interface Ctx extends AuthState {
  // Resolves to "platform" | "tenant" so the caller can route accordingly.
  login(email: string, password: string): Promise<"platform" | "tenant">;
  logout(): void;
}

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    memberships: [],
    tenantSlug: null,
    role: null,
    isPlatform: false,
    platformRole: null,
    ready: false,
  });

  // Rehydrate from localStorage on mount.
  useEffect(() => {
    const token = getToken();
    const user = getUser();
    const slug = getTenantSlug();
    const kind = getSessionKind();
    const platformRole = getPlatformRole();
    const tenantRole = getTenantRole();
    if (token && user) {
      const platform = kind === "platform";
      setState({
        user,
        memberships:
          platform || !slug
            ? []
            : [{ tenantId: "", slug, role: tenantRole ?? "VIEWER" }],
        tenantSlug: platform ? null : slug,
        role: platform ? null : tenantRole,
        isPlatform: platform,
        platformRole: platform ? platformRole : null,
        ready: true,
      });
    } else {
      setState((s) => ({ ...s, ready: true }));
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const auth = await api.login({ email, password });
    // platformRole present -> platform session (no tenant scope). Otherwise a
    // tenant user: default to the first membership's scope (local has no subdomain).
    const platform = !!auth.platformRole;
    const primary = auth.memberships[0];
    const slug = platform ? null : (primary?.slug ?? null);
    setSession(auth, slug, platform ? "platform" : "tenant");
    setState({
      user: auth.user,
      memberships: auth.memberships,
      tenantSlug: slug,
      role: platform ? null : (primary?.role ?? null),
      isPlatform: platform,
      platformRole: auth.platformRole ?? null,
      ready: true,
    });
    return platform ? "platform" : "tenant";
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setState({
      user: null,
      memberships: [],
      tenantSlug: null,
      role: null,
      isPlatform: false,
      platformRole: null,
      ready: true,
    });
  }, []);

  return (
    <AuthCtx.Provider value={{ ...state, login, logout }}>{children}</AuthCtx.Provider>
  );
}

export function useAuth(): Ctx {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
