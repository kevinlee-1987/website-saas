"use client";

// Search Console 账号池(平台侧,SUPER_ADMIN)。
//
// 为什么需要"池":Google 对**每个账号**的 property 数有 1000 个硬上限。
// 客户站点全部托管在平台,property 都挂在平台的 Google 账号下,所以租户数一旦上千
// 就必须分片到多个账号。这一页就是管这些账号的容量——不是给某个租户用的。
//
// refresh token 属于凭据:提交后服务端加密存储,任何接口都不回读。
// 这里跟着做的两件事:输入框用 password 类型,列表永远不显示令牌本身。

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Button, Input, Field, Badge, EmptyState } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { GscAccountDto, GscAccountStatus } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

const STATUS_LABEL: Record<GscAccountStatus, string> = {
  ACTIVE: "可用",
  EXHAUSTED: "已满",
  DISABLED: "已停用",
};

const STATUS_TONE: Record<GscAccountStatus, BadgeTone> = {
  ACTIVE: "success",
  EXHAUSTED: "warning",
  DISABLED: "neutral",
};

export default function PlatformGscAccountsPage() {
  const { platformRole, ready } = useAuth();
  const router = useRouter();
  const { toast, flash } = useToast();

  const [accounts, setAccounts] = useState<GscAccountDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [refreshToken, setRefreshToken] = useState("");
  const [maxProperties, setMaxProperties] = useState("950");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // 页面级兜底:非超管即使直接敲 URL 也弹回去(后端另有守卫,这里只是不让页面白闪)。
  useEffect(() => {
    if (!ready) return;
    if (platformRole !== "SUPER_ADMIN") router.replace("/platform");
  }, [ready, platformRole, router]);

  const load = useCallback(async () => {
    try {
      setAccounts(await api.listGscAccounts());
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setLoading(false);
    }
  }, [flash]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !refreshToken.trim()) {
      flash("邮箱和 refresh token 都要填", "err");
      return;
    }
    setSaving(true);
    try {
      await api.createGscAccount({
        email: email.trim(),
        refreshToken: refreshToken.trim(),
        maxProperties: Number(maxProperties) || undefined,
      });
      setEmail("");
      setRefreshToken("");
      flash("账号已加入池中", "ok");
      await load();
    } catch (err) {
      flash((err as Error).message, "err");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(acc: GscAccountDto) {
    setBusyId(acc.id);
    try {
      await api.deleteGscAccount(acc.id);
      flash("已移出池", "ok");
      await load();
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusyId(null);
    }
  }

  const totalCapacity = accounts.reduce((n, a) => n + a.maxProperties, 0);
  const totalUsed = accounts.reduce((n, a) => n + a.propertyCount, 0);
  const free = Math.max(0, totalCapacity - totalUsed);

  if (!ready || platformRole !== "SUPER_ADMIN") return <Spinner />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Toast toast={toast} />
      <PageHeader
        title="Search Console 账号池"
        subtitle="客户站点的搜索数据都挂在平台的 Google 账号下。单账号上限 1000 个站点，接近上限前要提前加账号。"
      />

      {loading ? (
        <Spinner />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card inset className="space-y-1">
              <div className="text-xs text-text-soft">总容量</div>
              <div className="text-2xl font-semibold tabular-nums text-text">{totalCapacity}</div>
            </Card>
            <Card inset className="space-y-1">
              <div className="text-xs text-text-soft">已占用</div>
              <div className="text-2xl font-semibold tabular-nums text-text">{totalUsed}</div>
            </Card>
            <Card inset className="space-y-1">
              <div className="text-xs text-text-soft">剩余可接入站点</div>
              <div
                className={`text-2xl font-semibold tabular-nums ${
                  free < 50 ? "text-amber-400" : "text-text"
                }`}
              >
                {free}
              </div>
              {free < 50 && (
                <p className="text-xs text-amber-400">余量不足，尽快补充账号</p>
              )}
            </Card>
          </div>

          <Card inset className="space-y-4">
            <h3 className="text-base font-semibold text-text">添加账号</h3>
            <p className="text-sm text-text-soft">
              先用该 Google 账号完成一次 OAuth 授权，拿到 refresh token 后填在这里。
              令牌提交后加密存储，之后无法再读出——需要更换时删掉重加。
            </p>
            <form onSubmit={handleAdd} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Google 账号邮箱">
                  <Input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="search-pool-02@yourdomain.com"
                    autoComplete="off"
                  />
                </Field>
                <Field
                  label="容量上限"
                  hint="Google 硬上限是 1000，留点余量避免踩线失败"
                >
                  <Input
                    type="number"
                    min={1}
                    max={1000}
                    value={maxProperties}
                    onChange={(e) => setMaxProperties(e.target.value)}
                  />
                </Field>
              </div>
              <Field label="Refresh token">
                <Input
                  type="password"
                  value={refreshToken}
                  onChange={(e) => setRefreshToken(e.target.value)}
                  placeholder="1//0e..."
                  autoComplete="off"
                />
              </Field>
              <Button type="submit" disabled={saving}>
                {saving ? "保存中…" : "加入池中"}
              </Button>
            </form>
          </Card>

          {accounts.length === 0 ? (
            <EmptyState
              title="池里还没有账号"
              hint="至少加一个，否则客户端点「接入搜索数据」会直接失败。"
            />
          ) : (
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-text-soft">
                      <th className="px-4 py-3 font-medium">账号</th>
                      <th className="px-4 py-3 font-medium">状态</th>
                      <th className="px-4 py-3 text-right font-medium">占用 / 上限</th>
                      <th className="px-4 py-3 text-right font-medium">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((a) => {
                      const ratio = a.maxProperties ? a.propertyCount / a.maxProperties : 0;
                      return (
                        <tr key={a.id} className="border-b border-border/60 align-top last:border-0">
                          <td className="px-4 py-3">
                            <div className="font-medium text-text">{a.email}</div>
                            {a.lastError && (
                              <div className="mt-0.5 text-[11px] text-red-400">
                                最近错误：{a.lastError}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div
                              className={`tabular-nums ${
                                ratio >= 0.9 ? "text-amber-400" : "text-text-soft"
                              }`}
                            >
                              {a.propertyCount} / {a.maxProperties}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end">
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={busyId === a.id}
                                onClick={() => handleDelete(a)}
                              >
                                {busyId === a.id ? "处理中…" : "移出池"}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
