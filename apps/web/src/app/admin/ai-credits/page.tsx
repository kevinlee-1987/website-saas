"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Button, Field, Input, Textarea, Badge } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type {
  AiPricingDto,
  AiFeatureRate,
  AiCreditPackage,
  TopupRequestDto,
  TopupStatus,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import {
  AI_LOW_CREDITS_MSG,
  AI_LOW_CREDITS_THRESHOLD,
  onAiCreditsChanged,
} from "@/lib/ai-credits";
import { clearAiPricingCache } from "@/lib/ai-pricing";

const TIER_LABEL: Record<AiFeatureRate["tier"], string> = {
  cheap: "经济档",
  quality: "高质档",
};
const TIER_TONE: Record<AiFeatureRate["tier"], BadgeTone> = {
  cheap: "info",
  quality: "brand",
};

const STATUS_LABEL: Record<TopupStatus, string> = {
  PENDING: "待审批",
  APPROVED: "已发放",
  REJECTED: "已拒绝",
};
const STATUS_TONE: Record<TopupStatus, BadgeTone> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
};

function num(n: number): string {
  return n.toLocaleString("en-US");
}
function fmtDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

const CUSTOM_PKG = "__custom__";

export default function AiCreditsPage() {
  return (
    // 费率/计算器 EDITOR+ 可看; 提交充值申请按钮 ADMIN+ (页内单独门控)。
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <AiCreditsInner />
    </RoleGate>
  );
}

function AiCreditsInner() {
  const { role } = useAuth();
  const router = useRouter();
  const { toast, flash } = useToast();
  // 仅 OWNER/ADMIN 可提交充值申请(镜像后端 POST topup-requests = ADMIN+)。
  const canTopup = role === "OWNER" || role === "ADMIN";

  const [pricing, setPricing] = useState<AiPricingDto | null>(null);
  const [history, setHistory] = useState<TopupRequestDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 用量计算器: feature -> 本月预计调用次数。
  const [calc, setCalc] = useState<Record<string, number>>({});

  // 充值申请表单。
  const [pkgId, setPkgId] = useState<string>(CUSTOM_PKG);
  const [customAmount, setCustomAmount] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  async function loadAll() {
    setError(null);
    try {
      const [p, h] = await Promise.all([
        api.getAiPricing(),
        canTopup ? api.listTopupRequests() : Promise.resolve([] as TopupRequestDto[]),
      ]);
      setPricing(p);
      setHistory(h);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    }
  }

  useEffect(() => {
    loadAll().finally(() => setLoading(false));
    // 余额变化(任意 AI 动作 / 审批发放)时, 重取费率(带最新 balance)。
    return onAiCreditsChanged(() => {
      clearAiPricingCache();
      api.getAiPricing().then(setPricing).catch(() => {});
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const balance = pricing?.balance ?? 0;
  const low = balance < AI_LOW_CREDITS_THRESHOLD;

  // 计算器合计 = Σ(次数 × estCreditsPerCall)。
  const calcTotal = useMemo(() => {
    if (!pricing) return 0;
    return pricing.features.reduce((sum, f) => {
      const n = calc[f.feature] ?? 0;
      return sum + (n > 0 ? n * f.estCreditsPerCall : 0);
    }, 0);
  }, [pricing, calc]);

  // 最接近的「覆盖」套餐: credits >= 合计 中最小的; 全都不够则返回 null。
  const coveringPkg = useMemo<AiCreditPackage | null>(() => {
    if (!pricing || calcTotal <= 0) return null;
    const sorted = [...pricing.packages].sort((a, b) => a.credits - b.credits);
    return sorted.find((p) => p.credits >= calcTotal) ?? null;
  }, [pricing, calcTotal]);

  const selectedPkg = useMemo<AiCreditPackage | null>(() => {
    if (!pricing || pkgId === CUSTOM_PKG) return null;
    return pricing.packages.find((p) => p.id === pkgId) ?? null;
  }, [pricing, pkgId]);

  // 申请额度: 选了套餐用套餐 credits, 否则用自定义输入。
  const requestAmount = selectedPkg ? selectedPkg.credits : Number(customAmount) || 0;

  async function submitTopup() {
    if (requestAmount <= 0) {
      flash("请选择套餐或填写有效的充值额度", "err");
      return;
    }
    setSubmitting(true);
    try {
      await api.createTopupRequest({
        amount: Math.floor(requestAmount),
        packageId: selectedPkg?.id,
        note: note.trim() || undefined,
      });
      flash("充值申请已提交，等待平台审批");
      setCustomAmount("");
      setNote("");
      setPkgId(CUSTOM_PKG);
      setHistory(await api.listTopupRequests());
      // 申请历史变更不影响余额, 但刷新 server 数据保持一致。
      router.refresh();
    } catch (err) {
      flash(err instanceof Error ? err.message : "提交失败", "err");
    } finally {
      setSubmitting(false);
    }
  }

  // 一键把计算器合计填入自定义额度(方便据估算申请)。
  function useCalcAsAmount() {
    setPkgId(CUSTOM_PKG);
    setCustomAmount(String(calcTotal));
  }

  if (loading) return <Spinner />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="AI 额度 / 计量"
        subtitle="查看当前余额、各功能费率与套餐，估算本月用量并提交充值申请。token 类功能为典型用量估算，实际按 token 计费。"
        actions={
          <Button size="sm" variant="secondary" onClick={() => loadAll()}>
            刷新
          </Button>
        }
      />

      {error ? (
        <Card inset className="space-y-3 text-center">
          <p className="text-sm text-red-400">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => loadAll()}>
            重试
          </Button>
        </Card>
      ) : pricing ? (
        <>
          {/* 余额卡 + 低额度提醒 */}
          <Card inset className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs text-text-soft">当前 AI 额度余额</p>
                <p
                  className={
                    "mt-1 font-mono text-3xl font-semibold " +
                    (low ? "text-red-500 dark:text-red-400" : "text-text")
                  }
                >
                  {num(balance)}
                </p>
              </div>
              <p className="text-xs text-text-soft">
                计价基准：每 1k tokens ≈{" "}
                <span className="font-mono text-text">{pricing.creditsPer1kTokens}</span> credits
                <span className="mx-1.5 text-border">·</span>
                生图 <span className="font-mono text-text">{pricing.creditsPerImage}</span> credits / 张
              </p>
            </div>
            {low && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-sm font-medium text-red-500 dark:text-red-400">
                ⚠ {AI_LOW_CREDITS_MSG}
                {canTopup ? "（可在下方提交充值申请）" : "（请联系管理员充值）"}
              </div>
            )}
          </Card>

          {/* 费率透明表 */}
          <Card inset className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-text">功能费率</h3>
              <p className="text-[11px] text-text-soft">
                token 类为典型用量估算，实际按 token 计费；生图按张固定计价。
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-text-soft">
                    <th className="px-3 py-2 font-medium">功能</th>
                    <th className="px-3 py-2 font-medium">档位</th>
                    <th className="px-3 py-2 font-medium">计价模式</th>
                    <th className="px-3 py-2 text-right font-medium">≈ 单次估算</th>
                  </tr>
                </thead>
                <tbody>
                  {pricing.features.map((f) => (
                    <tr key={f.feature} className="border-b border-border/60 last:border-0">
                      <td className="px-3 py-2 text-text">{f.label}</td>
                      <td className="px-3 py-2">
                        <Badge tone={TIER_TONE[f.tier]}>
                          {TIER_LABEL[f.tier]} ×{f.multiplier}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-text-soft">
                        {f.mode === "image" ? "按张" : "按 token"}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span className="font-mono font-semibold text-brand">
                          ≈{f.estCreditsPerCall}
                        </span>
                        <span className="ml-1 text-xs text-text-soft">
                          credits{f.mode === "image" ? " / 张" : " / 次"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* 用量计算器 */}
          <Card inset className="space-y-4">
            <h3 className="text-sm font-semibold text-text">用量计算器</h3>
            <p className="text-xs text-text-soft">
              填写各功能本月预计调用次数，实时估算合计消耗，并匹配最接近的套餐。
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {pricing.features.map((f) => (
                <Field key={f.feature} label={`${f.label}（≈${f.estCreditsPerCall}/次）`}>
                  <Input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    placeholder="0"
                    value={calc[f.feature] ?? ""}
                    onChange={(e) =>
                      setCalc((c) => ({
                        ...c,
                        [f.feature]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      }))
                    }
                  />
                </Field>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 px-4 py-3">
              <div className="text-sm text-text-soft">
                本月预计合计{" "}
                <span className="font-mono text-lg font-semibold text-text">≈{num(calcTotal)}</span>{" "}
                credits
              </div>
              <div className="text-xs">
                {calcTotal <= 0 ? (
                  <span className="text-text-soft">填入次数后显示套餐建议</span>
                ) : coveringPkg ? (
                  <span className="text-emerald-500 dark:text-emerald-400">
                    建议「{coveringPkg.label}」（{num(coveringPkg.credits)} credits）可覆盖
                  </span>
                ) : (
                  <span className="text-amber-500 dark:text-amber-400">
                    超出最大套餐，建议自定义额度或分批充值
                  </span>
                )}
              </div>
            </div>
          </Card>

          {/* 套餐档位 + 提交充值申请 */}
          <Card inset className="space-y-4">
            <h3 className="text-sm font-semibold text-text">套餐 & 提交充值申请</h3>
            <p className="text-xs text-text-soft">
              线下付款，提交申请后由平台审批发放。参考价仅供线下结算参考。
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {pricing.packages.map((p) => {
                const active = pkgId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!canTopup}
                    onClick={() => setPkgId(p.id)}
                    className={
                      "rounded-xl border p-4 text-left transition-colors disabled:opacity-50 disabled:pointer-events-none " +
                      (active
                        ? "border-brand bg-brand/10"
                        : "border-border bg-surface-2 hover:border-brand")
                    }
                  >
                    <p className="text-sm font-semibold text-text">{p.label}</p>
                    <p className="mt-1 font-mono text-lg text-text">{num(p.credits)}</p>
                    <p className="text-[11px] text-text-soft">credits</p>
                    {p.refPriceRmb != null && (
                      <p className="mt-1 text-xs text-text-soft">参考价 ¥{num(p.refPriceRmb)}</p>
                    )}
                  </button>
                );
              })}
            </div>

            {canTopup ? (
              <div className="space-y-3 border-t border-border pt-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="自定义额度（选套餐则忽略）">
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={1}
                        inputMode="numeric"
                        placeholder="如 8000"
                        value={pkgId === CUSTOM_PKG ? customAmount : ""}
                        disabled={pkgId !== CUSTOM_PKG}
                        onChange={(e) => setCustomAmount(e.target.value)}
                      />
                      {pkgId !== CUSTOM_PKG && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setPkgId(CUSTOM_PKG)}
                        >
                          切自定义
                        </Button>
                      )}
                      {calcTotal > 0 && (
                        <Button type="button" size="sm" variant="ghost" onClick={useCalcAsAmount}>
                          用计算器合计
                        </Button>
                      )}
                    </div>
                  </Field>
                  <Field label="将申请额度">
                    <div className="flex h-10 items-center rounded-xl border border-border bg-surface-2 px-3 font-mono text-sm text-text">
                      {requestAmount > 0 ? `${num(Math.floor(requestAmount))} credits` : "—"}
                    </div>
                  </Field>
                </div>
                <Field label="备注（联系方式 / 需求，可选，≤500 字）">
                  <Textarea
                    rows={2}
                    maxLength={500}
                    placeholder="如：微信 abc123，希望尽快发放，本月有大促。"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </Field>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    loading={submitting}
                    disabled={requestAmount <= 0}
                    onClick={submitTopup}
                  >
                    提交充值申请
                  </Button>
                </div>
              </div>
            ) : (
              <p className="border-t border-border pt-4 text-xs text-text-soft">
                当前角色（{role}）无权提交充值申请，请联系 OWNER / ADMIN 处理。
              </p>
            )}
          </Card>

          {/* 我的申请历史 */}
          {canTopup && (
            <Card inset className="space-y-3">
              <h3 className="text-sm font-semibold text-text">我的申请历史</h3>
              {history.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-text-soft">
                  暂无充值申请记录。
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs text-text-soft">
                        <th className="px-3 py-2 font-medium">申请额</th>
                        <th className="px-3 py-2 font-medium">套餐</th>
                        <th className="px-3 py-2 font-medium">备注</th>
                        <th className="px-3 py-2 font-medium">状态</th>
                        <th className="px-3 py-2 font-medium">提交时间</th>
                        <th className="px-3 py-2 font-medium">处理时间</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((t) => (
                        <tr key={t.id} className="border-b border-border/60 last:border-0">
                          <td className="px-3 py-2 font-mono text-text">{num(t.amount)}</td>
                          <td className="px-3 py-2 text-text-soft">{t.packageId ?? "自定义"}</td>
                          <td className="px-3 py-2 max-w-[16rem] truncate text-text-soft" title={t.note}>
                            {t.note ?? "—"}
                          </td>
                          <td className="px-3 py-2">
                            <Badge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Badge>
                          </td>
                          <td className="px-3 py-2 text-text-soft">{fmtDateTime(t.createdAt)}</td>
                          <td className="px-3 py-2 text-text-soft">
                            {t.reviewedAt ? fmtDateTime(t.reviewedAt) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </>
      ) : null}

      <Toast toast={toast} />
    </div>
  );
}
