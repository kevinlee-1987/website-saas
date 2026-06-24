"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Field } from "@site-builder/ui";
import { USE_MOCK } from "@/lib/api";
import { usePortalAuth } from "@/components/portal/PortalAuthProvider";

export default function PortalLoginPage() {
  const router = useRouter();
  const { login, customer, ready } = usePortalAuth();
  const [email, setEmail] = useState(USE_MOCK ? "buyer@acme.com" : "");
  const [password, setPassword] = useState(USE_MOCK ? "buyer1234" : "");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // 已登录 -> 直接进门户。
  useEffect(() => {
    if (ready && customer) router.replace("/site/portal");
  }, [ready, customer, router]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      router.replace("/site/portal");
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm py-8">
      <Card inset className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold tracking-tight text-text">采购门户登录</h1>
          <p className="text-sm text-text-soft">使用供应商提供的买家账号登录，查看专属报价与订单。</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="邮箱" htmlFor="portal-email">
            <Input
              id="portal-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="buyer@acme.com"
              required
            />
          </Field>
          <Field label="密码" htmlFor="portal-password">
            <Input
              id="portal-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </Field>

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" loading={loading}>
            登录
          </Button>
        </form>

        {USE_MOCK && (
          <p className="text-center text-xs text-text-soft">
            Mock 模式 · 演示买家已预填（buyer@acme.com / buyer1234）
          </p>
        )}
      </Card>
    </div>
  );
}
