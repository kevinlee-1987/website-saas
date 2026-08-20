"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AuthResult, TenantRole, PlatformRole, ResellerRole } from "@/lib/api";
import {
  getToken,
  getUser,
  getTenantSlug,
  getSessionKind,
  getPlatformRole,
  getTenantRole,
  getResellerSlug,
  getResellerRole,
  setSession,
  clearSession,
} from "@/lib/api/session";

interface AuthState {
  user: AuthResult["user"] | null;
  memberships: AuthResult["memberships"];
  tenantSlug: string | null;
  role: TenantRole | null;
  isPlatform: boolean; // platform session (carries platformRole)
  isReseller: boolean;
  resellerSlug: string | null;
  resellerRole: ResellerRole | null;
  platformRole: PlatformRole | null; // SUPER_ADMIN / SALES / ... for nav gating
  ready: boolean; // hydration done
}

interface Ctx extends AuthState {
  // `preferredKind` lets an account that belongs to both a workspace and a
  // reseller enter the intended portal without conflating the two scopes.
  login(
    email: string,
    password: string,
    preferredKind?: "tenant" | "reseller",
  ): Promise<LoginOutcome>;
  verifyMfa(
    challengeToken: string,
    code: string,
    preferredKind?: "tenant" | "reseller",
  ): Promise<"platform" | "tenant" | "reseller">;
  logout(): void;
}

export type LoginOutcome =
  | { kind: "platform" | "tenant" | "reseller" }
  | { kind: "mfa"; challengeToken: string };

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    memberships: [],
    tenantSlug: null,
    role: null,
    isPlatform: false,
    isReseller: false,
    resellerSlug: null,
    resellerRole: null,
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
    const resellerSlug = getResellerSlug();
    const resellerRole = getResellerRole();
    if (token && user) {
      const platform = kind === "platform";
      const reseller = kind === "reseller";
      setState({
        user,
        memberships:
          platform || reseller || !slug
            ? []
            : [{ tenantId: "", slug, role: tenantRole ?? "VIEWER" }],
        tenantSlug: platform || reseller ? null : slug,
        role: platform || reseller ? null : tenantRole,
        isPlatform: platform,
        isReseller: reseller,
        resellerSlug: reseller ? resellerSlug : null,
        resellerRole: reseller ? resellerRole : null,
        platformRole: platform ? platformRole : null,
        ready: true,
      });
    } else {
      setState((s) => ({ ...s, ready: true }));
    }
  }, []);

  const acceptAuth = useCallback((
    auth: AuthResult,
    preferredKind?: "tenant" | "reseller",
  ): "platform" | "tenant" | "reseller" => {
    // platformRole present -> platform session (no tenant scope). Otherwise a
    // tenant user: default to the first membership's scope (local has no subdomain).
    const platform = !!auth.platformRole;
    const primary = auth.memberships[0];
    const primaryReseller = auth.resellerMemberships?.[0];
    const reseller =
      !platform && !!primaryReseller && (preferredKind === "reseller" || !primary);
    const slug = platform
      ? null
      : reseller
        ? (primaryReseller?.slug ?? null)
        : (primary?.slug ?? null);
    const kind = platform ? "platform" : reseller ? "reseller" : "tenant";
    setSession(auth, slug, kind);
    setState({
      user: auth.user,
      memberships: auth.memberships,
      tenantSlug: platform || reseller ? null : slug,
      role: platform || reseller ? null : (primary?.role ?? null),
      isPlatform: platform,
      isReseller: reseller,
      resellerSlug: reseller ? slug : null,
      resellerRole: reseller ? (primaryReseller?.role ?? null) : null,
      platformRole: auth.platformRole ?? null,
      ready: true,
    });
    return kind;
  }, []);

  const login = useCallback(async (
    email: string,
    password: string,
    preferredKind?: "tenant" | "reseller",
  ): Promise<LoginOutcome> => {
    const result = await api.login({ email, password });
    if ("mfaRequired" in result) {
      return { kind: "mfa", challengeToken: result.challengeToken };
    }
    return { kind: acceptAuth(result, preferredKind) };
  }, [acceptAuth]);

  const verifyMfa = useCallback(async (
    challengeToken: string,
    code: string,
    preferredKind?: "tenant" | "reseller",
  ) => acceptAuth(await api.verifyMfa(challengeToken, code), preferredKind), [acceptAuth]);

  const logout = useCallback(() => {
    clearSession();
    setState({
      user: null,
      memberships: [],
      tenantSlug: null,
      role: null,
      isPlatform: false,
      isReseller: false,
      resellerSlug: null,
      resellerRole: null,
      platformRole: null,
      ready: true,
    });
  }, []);

  return (
    <AuthCtx.Provider value={{ ...state, login, verifyMfa, logout }}>{children}</AuthCtx.Provider>
  );
}

export function useAuth(): Ctx {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
