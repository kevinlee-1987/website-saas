"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { PlatformSubscriptionDto, SubscriptionStatus, TenantPlan } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { EmptyState, PageHeader, Spinner } from "@/components/admin/PageHeader";
import { ManualBillingPanel } from "@/components/admin/ManualBillingPanel";

const STATUSES: SubscriptionStatus[] = ["TRIALING", "ACTIVE", "PAST_DUE", "SUSPENDED", "CANCELED", "EXPIRED"];
const PLANS: TenantPlan[] = ["free", "starter", "pro", "enterprise"];

function mutationKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `ui-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function PlatformSubscriptionsPage() {
  const { platformRole } = useAuth();
  const canManage = platformRole === "SUPER_ADMIN" || platformRole === "BILLING" || platformRole === "SALES";
  const [items, setItems] = useState<PlatformSubscriptionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    api.listPlatformSubscriptions().then(setItems).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "订阅加载失败")).finally(() => setLoading(false));
  }, []);

  async function update(item: PlatformSubscriptionDto, patch: { planKey?: TenantPlan; status?: SubscriptionStatus }) {
    setBusyId(item.id);
    setError(null);
    try {
      const result = await api.updatePlatformSubscription(item.tenantId, { ...patch, idempotencyKey: mutationKey() });
      setItems((current) => current.map((row) => row.id === item.id ? { ...row, ...result } : row));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "订阅更新失败");
    } finally { setBusyId(null); }
  }

  return <div className="mx-auto max-w-6xl space-y-6">
    <PageHeader title="订阅与权益" subtitle="套餐变更会生成幂等事件；停用和恢复在下一次写请求立即生效。" />
    {error && <Card inset><p className="text-sm text-red-400">{error}</p></Card>}
    {loading ? <Spinner /> : items.length === 0 ? <EmptyState title="暂无订阅" hint="Workspace 创建后会自动生成试用订阅。" /> : <Card className="overflow-hidden p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr className="border-b border-border text-left text-xs text-text-soft"><th className="px-4 py-3">Workspace</th><th className="px-4 py-3">套餐</th><th className="px-4 py-3">状态</th><th className="px-4 py-3">超额项</th><th className="px-4 py-3 text-right">操作</th></tr></thead>
      <tbody>{items.map((item) => <tr key={item.id} className="border-b border-border/60 last:border-0">
        <td className="px-4 py-3"><div className="font-medium text-text">{item.tenant.name}</div><div className="font-mono text-xs text-text-soft">{item.tenant.slug}</div></td>
        <td className="px-4 py-3">{canManage ? <select className="rounded-lg border border-border bg-surface px-2 py-1 text-text" value={item.planKey} disabled={busyId === item.id} onChange={(event) => update(item, { planKey: event.target.value as TenantPlan })}>{PLANS.map((plan) => <option key={plan}>{plan}</option>)}</select> : item.planKey}</td>
        <td className="px-4 py-3">{canManage ? <select className="rounded-lg border border-border bg-surface px-2 py-1 text-text" value={item.status} disabled={busyId === item.id} onChange={(event) => update(item, { status: event.target.value as SubscriptionStatus })}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select> : <Badge tone={item.status === "ACTIVE" || item.status === "TRIALING" ? "success" : "danger"}>{item.status}</Badge>}</td>
        <td className="px-4 py-3 text-text-soft">{item.overLimit.length ? item.overLimit.join(", ") : "—"}</td>
        <td className="px-4 py-3 text-right">{canManage && <Button size="sm" variant="secondary" disabled={busyId === item.id} onClick={() => setSelectedId(item.id)}>收款 / 续费 / 退款</Button>}</td>
      </tr>)}</tbody>
    </table></div></Card>}
    {canManage && items.filter(item => item.id === selectedId).map(item => <ManualBillingPanel key={item.id} subscription={item} onUpdated={result => setItems(current => current.map(row => row.id === item.id ? { ...row, ...result } : row))} />)}
  </div>;
}
