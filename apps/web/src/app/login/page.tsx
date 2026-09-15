"use client";

import { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Card, Input, Field } from "@site-builder/ui";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useColorMode } from "@/lib/theme/ColorModeProvider";
import { ModeToggle } from "@/components/ModeToggle";
import { USE_MOCK } from "@/lib/api";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { login, verifyMfa, user, isPlatform, isReseller, ready } = useAuth();
  const { mode } = useColorMode();

  const [email, setEmail] = useState(USE_MOCK ? "owner@demo.com" : "");
  const [password, setPassword] = useState(USE_MOCK ? "demo1234" : "");
  const [mfaCode, setMfaCode] = useState("");
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const nextParam = params.get("next");

  // Already authenticated -> skip the form. Route by session kind: platform
  // super-admin -> /platform, tenant user -> /admin (honour ?next when sane).
  useEffect(() => {
    if (!ready || !user) return;
    if (isPlatform) {
      router.replace(nextParam?.startsWith("/platform") ? nextParam : "/platform");
    } else if (isReseller) {
      router.replace(nextParam?.startsWith("/reseller") ? nextParam : "/reseller");
    } else {
      router.replace(nextParam && !nextParam.startsWith("/platform") ? nextParam : "/admin");
    }
  }, [ready, user, isPlatform, isReseller, nextParam, router]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const preferredKind = nextParam?.startsWith("/reseller") ? "reseller" : undefined;
      const outcome = challengeToken
        ? { kind: await verifyMfa(challengeToken, mfaCode.trim(), preferredKind) }
        : await login(email.trim(), password, preferredKind);
      if (outcome.kind === "mfa") {
        setChallengeToken(outcome.challengeToken);
        return;
      }
      const kind = outcome.kind;
      if (kind === "platform") {
        router.replace(nextParam?.startsWith("/platform") ? nextParam : "/platform");
      } else if (kind === "reseller") {
        router.replace(nextParam?.startsWith("/reseller") ? nextParam : "/reseller");
      } else {
        router.replace(
          nextParam && !nextParam.startsWith("/platform") && !nextParam.startsWith("/reseller")
            ? nextParam
            : "/admin",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="product-ui relative min-h-screen overflow-hidden">
      {/* ambient brand glow — gives the dark slate canvas depth */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60rem 40rem at 15% -10%, rgb(var(--brand) / 0.18), transparent 60%), radial-gradient(50rem 35rem at 110% 110%, rgb(var(--brand) / 0.10), transparent 55%)",
        }}
      />
      <div className="absolute right-5 top-5 z-10">
        <ModeToggle />
      </div>

      <div className="relative z-10 flex min-h-screen items-center justify-center px-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-brand-fg font-bold">
              S
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-text">Site Builder Studio</p>
              <p className="text-xs text-text-soft">租户后台 · {mode === "dark" ? "Dark" : "Light"}</p>
            </div>
          </div>

          <Card inset className="space-y-5">
            <div className="space-y-1">
              <h1 className="text-lg font-semibold tracking-tight text-text">
                {challengeToken ? "双重验证" : "登录"}
              </h1>
              <p className="text-sm text-text-soft">
                {challengeToken ? "输入验证器中的 6 位验证码，或使用一枚恢复码。" : "使用你的账号进入后台。"}
              </p>
            </div>

            <form onSubmit={onSubmit} className="space-y-4">
              {!challengeToken && <Field label="邮箱" htmlFor="email">
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@demo.com"
                  required
                />
              </Field>}
              {!challengeToken && <Field label="密码" htmlFor="password">
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </Field>}
              {challengeToken && <Field label="验证码或恢复码" htmlFor="mfa-code">
                <Input
                  id="mfa-code"
                  autoComplete="one-time-code"
                  value={mfaCode}
                  onChange={(event) => setMfaCode(event.target.value)}
                  placeholder="123456"
                  required
                  autoFocus
                />
              </Field>}

              {error && (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
                  {error}
                </p>
              )}

              <Button type="submit" className="w-full" loading={loading}>
                {challengeToken ? "验证并登录" : "登录"}
              </Button>
              {challengeToken && (
                <Button type="button" variant="secondary" className="w-full" onClick={() => {
                  setChallengeToken(null);
                  setMfaCode("");
                  setError(null);
                }}>
                  返回账号密码
                </Button>
              )}
            </form>

            {USE_MOCK && (
              <p className="text-center text-xs text-text-soft">
                Mock 模式 · 演示账号已预填（owner@demo.com / demo1234）
              </p>
            )}

            <p className="text-center text-xs text-text-soft">
              登录即表示同意
              <a href="/legal/terms" className="mx-1 underline underline-offset-2 hover:text-text">服务条款</a>
              与
              <a href="/legal/privacy" className="mx-1 underline underline-offset-2 hover:text-text">隐私政策</a>
            </p>
            <p className="text-center text-sm"><a className="text-brand underline" href="/signup">还没有账号？免费申请开通</a><span className="mx-2 text-text-soft">·</span><a className="text-brand underline" href="/help">忘记密码 / 联系支持</a></p>
          </Card>
        </div>
      </div>
    </main>
  );
}
