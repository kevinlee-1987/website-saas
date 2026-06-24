"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Button } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { PlatformAiReportDto } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import { aiFeatureLabel } from "@/lib/ai-credits";

const PROVIDER_LABEL: Record<string, string> = {
  claude: "Claude",
  openai: "OpenAI",
  gemini: "Gemini",
};

function usd(microUsd: number): string {
  return (microUsd / 1e6).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });
}

function num(n: number): string {
  return n.toLocaleString("en-US");
}

// Pure-CSS horizontal bar list (no chart lib). Each row: label + bar + value.
function BarList({
  rows,
}: {
  rows: { key: string; label: string; value: number; sub: string }[];
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.key} className="space-y-1">
          <div className="flex items-center justify-between text-sm">
            <span className="text-text">{r.label}</span>
            <span className="text-text-soft">
              <span className="font-mono text-text">{num(r.value)}</span>
              <span className="mx-1.5 text-border">·</span>
              {r.sub}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-brand"
              style={{ width: `${Math.round((r.value / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "good" | "bad";
}) {
  const valueColor =
    tone === "good"
      ? "text-emerald-500 dark:text-emerald-400"
      : tone === "bad"
        ? "text-red-500 dark:text-red-400"
        : "text-text";
  return (
    <Card inset className="space-y-1">
      <p className="text-xs text-text-soft">{label}</p>
      <p className={`font-mono text-2xl font-semibold ${valueColor}`}>{value}</p>
      {hint && <p className="text-[11px] text-text-soft">{hint}</p>}
    </Card>
  );
}

export default function PlatformAiReportPage() {
  const { platformRole, ready } = useAuth();
  const router = useRouter();

  // Page-level guard: SUPER_ADMIN 或 BILLING 才可看报表, 其余平台角色弹回 /platform。
  const allowed = platformRole === "SUPER_ADMIN" || platformRole === "BILLING";
  useEffect(() => {
    if (!ready) return;
    if (!allowed) router.replace("/platform");
  }, [ready, allowed, router]);

  const [report, setReport] = useState<PlatformAiReportDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setError(null);
    try {
      setReport(await api.getPlatformAiReport());
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载报表失败");
    }
  }

  useEffect(() => {
    if (!allowed) return;
    load().finally(() => setLoading(false));
  }, [allowed]);

  if (!ready || !allowed) return <Spinner />;

  // 毛利代理 = 发放 - 成本 (简单算; 发放为收入代理, 成本为估算供应商成本)。
  const grossMarginUsd =
    report != null
      ? report.totalCreditsGranted - report.totalCostMicroUsd / 1e6
      : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="用量报表"
        subtitle="平台 AI 用量与收入概览。发放额度作为收入代理，估算成本来自供应商计费，毛利为二者之差（粗算）。"
        actions={
          <Button size="sm" variant="secondary" onClick={() => load()} disabled={loading}>
            刷新
          </Button>
        }
      />

      {loading ? (
        <Spinner />
      ) : error ? (
        <Card inset className="space-y-3 text-center">
          <p className="text-sm text-red-400">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => load()}>
            重试
          </Button>
        </Card>
      ) : report ? (
        <div className="space-y-6">
          {/* 概览卡片 */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="总消耗 credits" value={num(report.totalCreditsConsumed)} />
            <StatCard
              label="累计发放 credits"
              value={num(report.totalCreditsGranted)}
              hint="收入代理"
            />
            <StatCard
              label="估算成本"
              value={usd(report.totalCostMicroUsd)}
              hint="供应商计费估算"
            />
            <StatCard
              label="毛利代理"
              value={`${grossMarginUsd.toLocaleString("en-US", {
                maximumFractionDigits: 0,
              })}`}
              hint="发放 − 成本（粗算）"
              tone={grossMarginUsd >= 0 ? "good" : "bad"}
            />
          </div>

          {/* byFeature / byProvider 条形 */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card inset className="space-y-3">
              <h3 className="text-sm font-semibold text-text">按功能消耗</h3>
              {report.byFeature.length === 0 ? (
                <p className="py-4 text-center text-xs text-text-soft">暂无数据。</p>
              ) : (
                <BarList
                  rows={report.byFeature.map((f) => ({
                    key: f.feature,
                    label: aiFeatureLabel(f.feature),
                    value: f.credits,
                    sub: `${num(f.calls)} 次`,
                  }))}
                />
              )}
            </Card>

            <Card inset className="space-y-3">
              <h3 className="text-sm font-semibold text-text">按供应商消耗</h3>
              {report.byProvider.length === 0 ? (
                <p className="py-4 text-center text-xs text-text-soft">暂无数据。</p>
              ) : (
                <BarList
                  rows={report.byProvider.map((p) => ({
                    key: p.provider,
                    label: PROVIDER_LABEL[p.provider] ?? p.provider,
                    value: p.credits,
                    sub: `${num(p.calls)} 次`,
                  }))}
                />
              )}
            </Card>
          </div>

          {/* topTenants 表格 */}
          <Card inset className="space-y-3">
            <h3 className="text-sm font-semibold text-text">消耗 Top 用户</h3>
            {report.topTenants.length === 0 ? (
              <p className="py-4 text-center text-xs text-text-soft">暂无用户用量。</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-text-soft">
                      <th className="px-3 py-2 font-medium">用户</th>
                      <th className="px-3 py-2 font-medium">slug</th>
                      <th className="px-3 py-2 text-right font-medium">累计消耗</th>
                      <th className="px-3 py-2 text-right font-medium">当前余额</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.topTenants.map((t) => (
                      <tr key={t.tenantId} className="border-b border-border/60 last:border-0">
                        <td className="px-3 py-2 text-text">{t.name}</td>
                        <td className="px-3 py-2 font-mono text-xs text-text-soft">{t.slug}</td>
                        <td className="px-3 py-2 text-right font-mono text-text">{num(t.consumed)}</td>
                        <td className="px-3 py-2 text-right font-mono text-text-soft">{num(t.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
