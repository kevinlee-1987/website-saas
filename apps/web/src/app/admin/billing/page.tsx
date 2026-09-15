"use client";

import { useEffect, useState } from "react";
import { Badge, Card } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { PlanDefinitionDto, SubscriptionDto } from "@/lib/api";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import Link from "next/link";
import { ManualBillingRecords } from "@/components/admin/ManualBillingPanel";

const LABELS: Record<string, string> = {
  members: "成员席位",
  customDomains: "自定义域名",
  products: "产品",
  pages: "页面",
  forms: "表单",
};

function limitText(value: number): string {
  return value < 0 ? "不限" : String(value);
}

export default function BillingPage() {
  const [subscription, setSubscription] = useState<SubscriptionDto | null>(null);
  const [plans, setPlans] = useState<PlanDefinitionDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getSubscription(), api.listPlans()])
      .then(([current, catalog]) => { setSubscription(current); setPlans(catalog); })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "套餐加载失败"));
  }, []);

  if (!subscription && !error) return <Spinner />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="套餐与权益" subtitle="查看当前订阅状态、实时用量与升级后可获得的能力。" />
      <Card inset><p className="text-sm">所有费用均人工收款，不会自动扣款。开通、续费、升级、取消和退款请联系服务人员确认。</p><Link href="/help" className="mt-2 inline-block text-brand underline">联系支持 / 办理续费或退款</Link></Card>
      {error && <Card inset><p className="text-sm text-red-400">{error}</p></Card>}
      {subscription && <>
        <Card inset className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div><p className="text-xs uppercase tracking-wider text-text-soft">当前套餐</p><h2 className="mt-1 text-2xl font-semibold capitalize text-text">{subscription.planKey}</h2></div>
            <Badge tone={subscription.status === "ACTIVE" || subscription.status === "TRIALING" ? "success" : subscription.status === "PAST_DUE" ? "warning" : "danger"}>{subscription.status}</Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {Object.entries(subscription.usage).map(([key, usage]) => {
              const limit = subscription.entitlements[key as keyof typeof subscription.usage] as number;
              const over = subscription.overLimit.includes(key);
              return <div key={key} className={`rounded-xl border p-3 ${over ? "border-red-500/40 bg-red-500/5" : "border-border bg-surface-2"}`}>
                <p className="text-xs text-text-soft">{LABELS[key] ?? key}</p>
                <p className="mt-1 font-semibold text-text">{usage} / {limitText(limit)}</p>
                {over && <p className="mt-1 text-xs text-red-400">已超额，仅限制新增</p>}
              </div>;
            })}
          </div>
          <p className="text-xs text-text-soft">套餐降级不会删除已有内容；超过新上限时，系统只会阻止继续新增。</p>
          <ManualBillingRecords subscription={subscription} />
        </Card>

        <div className="grid gap-4 md:grid-cols-3">{plans.map((plan) => <Card key={plan.key} inset className={`space-y-4 ${plan.key === subscription.planKey ? "ring-1 ring-brand" : ""}`}>
          <div><h3 className="text-lg font-semibold text-text">{plan.key === "free" ? "基础试用" : plan.name}</h3><p className="text-sm text-text-soft">{plan.monthlyPriceCents == null ? "人工报价" : plan.monthlyPriceCents === 0 ? "新开通默认试用14天，非永久免费" : `$${(plan.monthlyPriceCents / 100).toFixed(0)} / 月参考价`}</p></div>
          <ul className="space-y-2 text-sm text-text-soft">
            {Object.entries(plan.entitlements).filter(([key]) => key !== "publicAi").map(([key, value]) => <li key={key} className="flex justify-between"><span>{LABELS[key] ?? key}</span><span className="text-text">{limitText(value as number)}</span></li>)}
            <li className="flex justify-between"><span>匿名 AI</span><span className="text-text">{plan.entitlements.publicAi ? "包含" : "不包含"}</span></li>
          </ul>
          {plan.key === subscription.planKey && <Badge tone="info">当前套餐</Badge>}
        </Card>)}</div>
      </>}
    </div>
  );
}
