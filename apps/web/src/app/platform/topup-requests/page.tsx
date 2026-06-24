"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Button, Badge, Modal, Field, Input } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { TopupRequestDto, TopupStatus } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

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

// 过滤页签: 默认只看待审批; 可切全部 / 已发放 / 已拒绝。
const FILTERS: { key: "PENDING" | "ALL" | "APPROVED" | "REJECTED"; label: string }[] = [
  { key: "PENDING", label: "待审批" },
  { key: "ALL", label: "全部" },
  { key: "APPROVED", label: "已发放" },
  { key: "REJECTED", label: "已拒绝" },
];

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

export default function PlatformTopupRequestsPage() {
  const { platformRole, ready } = useAuth();
  const router = useRouter();
  const { toast, flash } = useToast();

  // 页面级门控: 后端 GET/POST 允许 SUPER_ADMIN / SALES / BILLING。
  const allowed =
    platformRole === "SUPER_ADMIN" || platformRole === "SALES" || platformRole === "BILLING";
  useEffect(() => {
    if (!ready) return;
    if (!allowed) router.replace("/platform");
  }, [ready, allowed, router]);

  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("PENDING");
  const [rows, setRows] = useState<TopupRequestDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // 批准弹窗: 可改实际发放额(默认申请额)。
  const [approveFor, setApproveFor] = useState<TopupRequestDto | null>(null);
  const [grantAmount, setGrantAmount] = useState<string>("");

  async function load() {
    setError(null);
    try {
      const status: TopupStatus | undefined = filter === "ALL" ? undefined : filter;
      setRows(await api.platformListTopupRequests(status));
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    }
  }

  useEffect(() => {
    if (!allowed) return;
    setLoading(true);
    load().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, filter]);

  function openApprove(r: TopupRequestDto) {
    setApproveFor(r);
    setGrantAmount(String(r.amount));
  }

  async function confirmApprove() {
    if (!approveFor) return;
    const amount = Math.floor(Number(grantAmount));
    if (!Number.isInteger(amount) || amount <= 0) {
      flash("发放额必须为正整数", "err");
      return;
    }
    setBusyId(approveFor.id);
    try {
      await api.reviewTopupRequest(approveFor.id, { approve: true, amount });
      flash(`已批准并发放 ${num(amount)} credits`);
      setApproveFor(null);
      await load();
    } catch (err) {
      flash(err instanceof Error ? err.message : "审批失败", "err");
    } finally {
      setBusyId(null);
    }
  }

  async function reject(r: TopupRequestDto) {
    setBusyId(r.id);
    try {
      await api.reviewTopupRequest(r.id, { approve: false });
      flash("已拒绝该申请");
      await load();
    } catch (err) {
      flash(err instanceof Error ? err.message : "操作失败", "err");
    } finally {
      setBusyId(null);
    }
  }

  if (!ready || !allowed) return <Spinner />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="充值申请"
        subtitle="审批用户提交的线下充值申请。批准时可调整实际发放额度，发放后即计入该用户余额。"
        actions={
          <Button size="sm" variant="secondary" onClick={() => load()} disabled={loading}>
            刷新
          </Button>
        }
      />

      {/* 过滤页签 */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={
              "rounded-lg border px-3 py-1.5 text-sm transition-colors " +
              (filter === f.key
                ? "border-brand bg-brand/10 text-text"
                : "border-border bg-surface-2 text-text-soft hover:border-brand hover:text-text")
            }
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Spinner />
      ) : error ? (
        <Card inset className="space-y-3 text-center">
          <p className="text-sm text-red-400">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => load()}>
            重试
          </Button>
        </Card>
      ) : rows.length === 0 ? (
        <Card inset>
          <p className="py-8 text-center text-sm text-text-soft">
            {filter === "PENDING" ? "暂无待审批的充值申请。" : "暂无符合条件的申请。"}
          </p>
        </Card>
      ) : (
        <Card inset className="space-y-0 p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-text-soft">
                  <th className="px-4 py-3 font-medium">用户</th>
                  <th className="px-4 py-3 text-right font-medium">申请额</th>
                  <th className="px-4 py-3 font-medium">套餐</th>
                  <th className="px-4 py-3 font-medium">备注</th>
                  <th className="px-4 py-3 font-medium">状态</th>
                  <th className="px-4 py-3 font-medium">提交时间</th>
                  <th className="px-4 py-3 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-3">
                      <p className="text-text">{r.tenantName ?? r.tenantId}</p>
                      {r.tenantSlug && (
                        <p className="font-mono text-xs text-text-soft">{r.tenantSlug}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-text">{num(r.amount)}</td>
                    <td className="px-4 py-3 text-text-soft">{r.packageId ?? "自定义"}</td>
                    <td className="px-4 py-3 max-w-[16rem] truncate text-text-soft" title={r.note}>
                      {r.note ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                    </td>
                    <td className="px-4 py-3 text-text-soft">{fmtDateTime(r.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      {r.status === "PENDING" ? (
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            loading={busyId === r.id}
                            onClick={() => openApprove(r)}
                          >
                            批准
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busyId === r.id}
                            onClick={() => reject(r)}
                          >
                            拒绝
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-text-soft">
                          {r.reviewedAt ? fmtDateTime(r.reviewedAt) : "已处理"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 批准弹窗: 可改实际发放额 */}
      <Modal
        open={approveFor != null}
        onClose={() => setApproveFor(null)}
        title="批准充值申请"
        description={
          approveFor
            ? `用户「${approveFor.tenantName ?? approveFor.tenantSlug ?? approveFor.tenantId}」申请 ${num(approveFor.amount)} credits`
            : undefined
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setApproveFor(null)}>
              取消
            </Button>
            <Button
              size="sm"
              loading={approveFor != null && busyId === approveFor.id}
              onClick={confirmApprove}
            >
              确认发放
            </Button>
          </div>
        }
      >
        <Field label="实际发放额度（credits）" hint="默认与申请额一致，可按线下实收调整。">
          <Input
            type="number"
            min={1}
            inputMode="numeric"
            value={grantAmount}
            onChange={(e) => setGrantAmount(e.target.value)}
          />
        </Field>
      </Modal>

      <Toast toast={toast} />
    </div>
  );
}
