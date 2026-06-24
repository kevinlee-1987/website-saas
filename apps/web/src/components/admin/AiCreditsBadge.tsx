"use client";

import { useCallback, useEffect, useState } from "react";
import { Modal, Button } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { AiUsageSummaryDto } from "@/lib/api";
import {
  onAiCreditsChanged,
  aiFeatureLabel,
  AI_LOW_CREDITS_MSG,
  AI_LOW_CREDITS_THRESHOLD,
} from "@/lib/ai-credits";
import { cn } from "@site-builder/ui";

// Topbar AI usage pill. Fetches GET /admin/ai/usage-summary (balance + lowCredits
// + byFeature + recent), auto-refreshes after any AI action (ai-credits event bus),
// and opens the tenant usage 看板 on click. lowCredits -> the pill turns red and the
// 看板 shows a prominent "联系平台充值" warning.
export function AiCreditsBadge() {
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
  // Prefer the backend lowCredits flag; fall back to the frontend threshold.
  const low =
    summary?.lowCredits ?? (balance !== null && balance < AI_LOW_CREDITS_THRESHOLD);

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
          low
            ? "border-red-500/40 bg-red-500/10 text-red-500 hover:border-red-500 dark:text-red-400"
            : "border-border bg-surface-2 text-text-soft hover:border-brand hover:text-text",
        )}
      >
        <span
          className={cn(
            "text-[10px] font-semibold uppercase tracking-wide",
            low ? "text-red-500 dark:text-red-400" : "text-brand",
          )}
        >
          AI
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
          <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
            关闭
          </Button>
        }
      >
        {loading && !summary ? (
          <p className="py-6 text-center text-sm text-text-soft">加载中…</p>
        ) : !summary ? (
          <p className="py-6 text-center text-sm text-text-soft">暂无用量数据。</p>
        ) : (
          <div className="space-y-5">
            {summary.lowCredits && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-sm font-medium text-red-500 dark:text-red-400">
                ⚠ {AI_LOW_CREDITS_MSG}
              </div>
            )}

            {/* 余额 + 累计消耗 */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-surface-2 p-4">
                <p className="text-xs text-text-soft">当前余额</p>
                <p
                  className={cn(
                    "mt-1 font-mono text-2xl font-semibold",
                    summary.lowCredits ? "text-red-500 dark:text-red-400" : "text-text",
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

            {/* byFeature 明细 */}
            <div>
              <p className="mb-2 text-xs font-medium text-text-soft">按功能消耗</p>
              {summary.byFeature.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border py-4 text-center text-xs text-text-soft">
                  暂无消耗记录。
                </p>
              ) : (
                <div className="space-y-1.5">
                  {summary.byFeature.map((f) => (
                    <div key={f.feature} className="flex items-center justify-between text-sm">
                      <span className="text-text">{aiFeatureLabel(f.feature)}</span>
                      <span className="text-text-soft">
                        <span className="font-mono text-text">{f.credits}</span> credits
                        <span className="mx-1.5 text-border">·</span>
                        {f.calls} 次
                      </span>
                    </div>
                  ))}
                </div>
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
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs text-text-soft">
                        <th className="px-3 py-2 font-medium">功能</th>
                        <th className="px-3 py-2 font-medium">模型</th>
                        <th className="px-3 py-2 font-medium">Tokens</th>
                        <th className="px-3 py-2 font-medium">消耗</th>
                        <th className="px-3 py-2 font-medium">时间</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.recent.map((u) => (
                        <tr key={u.id} className="border-b border-border/60 last:border-0">
                          <td className="px-3 py-2 text-text">{aiFeatureLabel(u.feature)}</td>
                          <td className="px-3 py-2 font-mono text-xs text-text-soft">{u.model}</td>
                          <td className="px-3 py-2 text-text-soft">
                            {u.tokensIn}/{u.tokensOut}
                          </td>
                          <td className="px-3 py-2 text-text-soft">{u.creditsConsumed}</td>
                          <td className="px-3 py-2 text-text-soft">
                            {new Date(u.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
