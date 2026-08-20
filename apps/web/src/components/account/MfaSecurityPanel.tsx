"use client";

import { useEffect, useState } from "react";
import { Button, Card, Field, Input } from "@site-builder/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";

interface SetupState { secret: string; otpauthUri: string; }

export function MfaSecurityPanel() {
  const { logout } = useAuth();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<SetupState | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getMfaStatus()
      .then((result) => setEnabled(result.enabled))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "加载失败"));
  }, []);

  async function beginSetup() {
    setBusy(true); setError(null);
    try { setSetup(await api.setupMfa(password)); setCode(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "设置失败"); }
    finally { setBusy(false); }
  }

  async function enable() {
    setBusy(true); setError(null);
    try {
      const result = await api.enableMfa(code.trim());
      setRecoveryCodes(result.recoveryCodes);
      setEnabled(true);
      setSetup(null);
      setPassword(""); setCode("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "启用失败"); }
    finally { setBusy(false); }
  }

  async function disable() {
    setBusy(true); setError(null);
    try {
      await api.disableMfa(password, code.trim());
      logout();
      window.location.assign("/login");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "停用失败"); }
    finally { setBusy(false); }
  }

  if (enabled == null && !error) return <p className="text-sm text-text-soft">正在加载安全设置…</p>;

  return <div className="mx-auto max-w-3xl space-y-6">
    <div><h1 className="text-2xl font-semibold text-text">账号安全</h1><p className="mt-1 text-sm text-text-soft">为平台、Workspace 与 Reseller 账号启用基于验证器的双重验证。</p></div>
    {error && <Card inset><p className="text-sm text-red-400">{error}</p></Card>}
    {recoveryCodes.length > 0 ? <Card inset className="space-y-4">
      <div><h2 className="font-semibold text-text">保存恢复码</h2><p className="text-sm text-text-soft">这些恢复码只显示一次。请保存到密码管理器，每枚只能使用一次。</p></div>
      <div className="grid gap-2 rounded-xl bg-surface-2 p-4 font-mono text-sm sm:grid-cols-2">
        {recoveryCodes.map((item) => <span key={item}>{item}</span>)}
      </div>
      <div className="flex gap-3">
        <Button variant="secondary" onClick={() => navigator.clipboard.writeText(recoveryCodes.join("\n"))}>复制恢复码</Button>
        <Button onClick={() => { logout(); window.location.assign("/login"); }}>已保存，重新登录</Button>
      </div>
    </Card> : <Card inset className="space-y-5">
      <div><h2 className="font-semibold text-text">双重验证</h2><p className="text-sm text-text-soft">当前状态：{enabled ? "已启用" : "未启用"}</p></div>
      {!enabled && !setup && <>
        <Field label="当前密码" htmlFor="mfa-password"><Input id="mfa-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
        <Button loading={busy} disabled={!password} onClick={beginSetup}>开始设置</Button>
      </>}
      {!enabled && setup && <>
        <div className="space-y-2 rounded-xl border border-border bg-surface-2 p-4">
          <p className="text-sm text-text-soft">在 Google Authenticator、1Password 或其他 TOTP 验证器中添加以下密钥：</p>
          <p className="break-all font-mono text-sm text-text">{setup.secret}</p>
          <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(setup.otpauthUri)}>复制验证器链接</Button>
        </div>
        <Field label="验证器中的 6 位验证码" htmlFor="mfa-enable-code"><Input id="mfa-enable-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} /></Field>
        <Button loading={busy} disabled={!code} onClick={enable}>确认启用</Button>
      </>}
      {enabled && <>
        <p className="text-sm text-text-soft">停用需要同时验证当前密码和验证器验证码（也可使用未用过的恢复码）。</p>
        <Field label="当前密码" htmlFor="mfa-disable-password"><Input id="mfa-disable-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
        <Field label="验证码或恢复码" htmlFor="mfa-disable-code"><Input id="mfa-disable-code" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} /></Field>
        <Button variant="secondary" loading={busy} disabled={!password || !code} onClick={disable}>停用双重验证</Button>
      </>}
    </Card>}
  </div>;
}
