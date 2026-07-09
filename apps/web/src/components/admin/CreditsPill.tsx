"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Modal, Button, Table, TableHead, TableBody, Th, Tr, Td, cn } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { AiUsageSummaryDto } from "@/lib/api";
import {
  onAiCreditsChanged,
  aiFeatureLabel,
  AI_LOW_CREDITS_MSG,
  AI_INSUFFICIENT_MSG,
  AI_LOW_CREDITS_THRESHOLD,
} from "@/lib/ai-credits";
import { UsageMeter } from "@/components/admin/ai/UsageMeter";

// Topbar 额度胶囊(spec 9.3)。三档状态:
//   normal — 余额充足;warn — 服务端 lowCredits(默认 <100)黄;danger — ≤前端阈值(20)/为 0 红。
// 额度是绝对余额、无配额分母,故告警按绝对阈值分档,不做百分比。
// 点开是用量看板(余额/累计 + 按功能分布 + 近期调用),任何 AI 动作后经事件总线自动刷新。
type Tier = "normal" | "warn" | "danger";

const PILL_TIER: Record<Tier, string> = {
  normal: "border-border bg-surface-2 text-text-soft hover:border-brand hover:text-text",
  warn: "border-amber-500/40 bg-amber-500/10 text-amber-600 hover:border-amber-500 dark:text-amber-400",
  danger: "border-red-500/40 bg-red-500/10 text-red-500 hover:border-red-500 dark:text-red-400",
};

export function CreditsPill() {
  const [summary, setSummary] = useState<AiUsageSummaryDto | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(() => {
    api
      .getAiUsageSummary()
      .then(setSummary)
      .catch(() => setSummary(null));
  }, []);

  useEffect(() => {
    refresh();
    return onAiCreditsChanged(refresh);
  }, [refresh]);

  const balance = summary?.balance ?? null;
  const tier: Tier =
    balance !== null && balance <= AI_LOW_CREDITS_THRESHOLD
      ? "danger"
      : summary?.lowCredits
        ? "warn"
        : "normal";

  async function openBoard() {
    setOpen(true);
    setLoading(true);
    try {
      setSummary(await api.getAiUsageSummary());
    } catch {
      /* keep last summary */
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openBoard}
        title="查看 AI 用量"
        className={cn(
          "hidden items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors sm:flex",
          PILL_TIER[tier],
        )}
      >
        <span
          className={cn(
            "text-[10px] font-semibold uppercase tracking-wide",
            tier === "normal" && "text-brand",
          )}
        >
          {tier === "normal" ? "AI" : "⚠ AI"}
        </span>
        <span className="font-mono">{balance ?? "—"}</span>
        <span>额度</span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title="AI 用量看板"
        description={balance !== null ? `当前余额 ${balance} 额度` : undefined}
        footer={
          <>
            <Link href="/admin/ai-credits" onClick={() => setOpen(false)}>
              <Button variant="secondary" size="sm">
                费率与充值
              </Button>
            </Link>
            <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
              关闭
            </Button>
          </>
        }
      >
        {loading && !summary ? (
          <p className="py-6 text-center text-sm text-text-soft">加载中…</p>
        ) : !summary ? (
          <p className="py-6 text-center text-sm text-text-soft">暂无用量数据。</p>
        ) : (
          <div className="space-y-5">
            {tier !== "normal" && (
              <div
                className={cn(
                  "rounded-lg border px-3 py-2.5 text-sm font-medium",
                  tier === "danger"
                    ? "border-red-500/40 bg-red-500/10 text-red-500 dark:text-red-400"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
                )}
              >
                ⚠ {tier === "danger" && (balance ?? 0) <= 0 ? AI_INSUFFICIENT_MSG : AI_LOW_CREDITS_MSG}
              </div>
            )}

            {/* 余额 + 累计消耗 */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-surface-2 p-4">
                <p className="text-xs text-text-soft">当前余额</p>
                <p
                  className={cn(
                    "mt-1 font-mono text-2xl font-semibold",
                    tier === "danger"
                      ? "text-red-500 dark:text-red-400"
                      : tier === "warn"
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-text",
                  )}
                >
                  {summary.balance}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-surface-2 p-4">
                <p className="text-xs text-text-soft">累计消耗</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-text">
                  {summary.totalConsumed}
                </p>
              </div>
            </div>

            {/* byFeature 分布 */}
            <div>
              <p className="mb-2 text-xs font-medium text-text-soft">按功能消耗</p>
              {summary.byFeature.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border py-4 text-center text-xs text-text-soft">
                  暂无消耗记录。
                </p>
              ) : (
                <UsageMeter
                  items={summary.byFeature.map((f) => ({
                    key: f.feature,
                    label: aiFeatureLabel(f.feature),
                    value: f.credits,
                    detail: `${f.calls} 次`,
                  }))}
                />
              )}
            </div>

            {/* recent 近 20 条 */}
            <div>
              <p className="mb-2 text-xs font-medium text-text-soft">近期调用（最多 20 条）</p>
              {summary.recent.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border py-4 text-center text-xs text-text-soft">
                  暂无调用记录。
                </p>
              ) : (
                <Table>
                  <TableHead className="text-xs">
                    <Th className="px-3 py-2">功能</Th>
                    <Th className="px-3 py-2">模型</Th>
                    <Th className="px-3 py-2">Tokens</Th>
                    <Th className="px-3 py-2">消耗</Th>
                    <Th className="px-3 py-2">时间</Th>
                  </TableHead>
                  <TableBody>
                    {summary.recent.map((u) => (
                      <Tr key={u.id}>
                        <Td className="px-3 py-2 text-text">{aiFeatureLabel(u.feature)}</Td>
                        <Td className="px-3 py-2 font-mono text-xs text-text-soft">{u.model}</Td>
                        <Td className="px-3 py-2 text-text-soft">
                          {u.tokensIn}/{u.tokensOut}
                        </Td>
                        <Td className="px-3 py-2 text-text-soft">{u.creditsConsumed}</Td>
                        <Td className="px-3 py-2 text-text-soft">
                          {new Date(u.createdAt).toLocaleString()}
                        </Td>
                      </Tr>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
