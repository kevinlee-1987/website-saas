"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getCustomerToken, getCustomer, setCustomerSession, clearCustomerSession } from "@/lib/api";
import type { CustomerSessionDto } from "@/lib/api";

type Customer = CustomerSessionDto["customer"];

interface PortalAuthState {
  customer: Customer | null;
  ready: boolean; // hydration done
}

interface Ctx extends PortalAuthState {
  login(email: string, password: string): Promise<void>;
  logout(): void;
}

const PortalAuthCtx = createContext<Ctx | null>(null);

// 第三身份会话: 买家门户独立于租户/平台会话。读写 sb.customer.token,
// 与 AuthProvider(sb.token)完全隔离 —— 买家 token 不会进 /admin。
export function PortalAuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PortalAuthState>({ customer: null, ready: false });

  useEffect(() => {
    const token = getCustomerToken();
    const stored = getCustomer();
    if (token && stored) {
      // 后台校验一次会话(过期/停用 -> 清 token)。失败不阻塞首屏,用本地缓存兜底。
      api
        .customerMe()
        .then((c) => setState({ customer: c, ready: true }))
        .catch(() => {
          clearCustomerSession();
          setState({ customer: null, ready: true });
        });
    } else {
      setState({ customer: null, ready: true });
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const session = await api.customerLogin({ email: email.trim(), password });
    setCustomerSession(session);
    setState({ customer: session.customer, ready: true });
  }, []);

  const logout = useCallback(() => {
    clearCustomerSession();
    setState({ customer: null, ready: true });
  }, []);

  return <PortalAuthCtx.Provider value={{ ...state, login, logout }}>{children}</PortalAuthCtx.Provider>;
}

export function usePortalAuth(): Ctx {
  const ctx = useContext(PortalAuthCtx);
  if (!ctx) throw new Error("usePortalAuth must be used within PortalAuthProvider");
  return ctx;
}
