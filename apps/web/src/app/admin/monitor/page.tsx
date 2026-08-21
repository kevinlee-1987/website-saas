"use client";

// 网站体检(增长第三期)。
//
// 这一页存在的理由很单纯:老板不会自己去看数据。所以页面的默认视图就是
// **"现在有什么事需要你处理"**,而不是一堆图表让他自己找问题。
//
// 三条设计约束:
//   1. 没事的时候要明确说"没事" —— 空列表看起来像坏了,一句"一切正常"才让人安心;
//   2. 每条提醒都带下一步动作,不是一个百分比 —— 他看不懂 -34% 意味着什么;
//   3. 已解决的默认收起来 —— 打开页面看到的应该是"现在",不是历史。

import { useCallback, useEffect, useState } from "react";
import { Card, Button, Badge, Input, EmptyState } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type {
  GrowthAlertDto,
  GrowthAlertSeverity,
  GrowthAlertStatus,
  GrowthMonitorDto,
} from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import { useAuth } from "@/lib/auth/AuthProvider";

const SEVERITY_LABEL: Record<GrowthAlertSeverity, string> = {
  CRITICAL: "建议尽快处理",
  WARNING: "看一眼",
};

const SEVERITY_TONE: Record<GrowthAlertSeverity, BadgeTone> = {
  CRITICAL: "danger",
  WARNING: "warning",
};

const STATUS_LABEL: Record<GrowthAlertStatus, string> = {
  OPEN: "待处理",
  ACKNOWLEDGED: "已知悉",
  RESOLVED: "已恢复",
};

const nf = new Intl.NumberFormat("zh-CN");

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3600_000);
  if (h < 1) return "刚刚";
  if (h < 24) return `${h} 小时前`;
  return `${Math.floor(h / 24)} 天前`;
}

export default function MonitorPage() {
  const { toast, flash } = useToast();
  // 页面对 VIEWER 可见;标记已知悉要 EDITOR,改配置要 ADMIN(后端同口径)。
  const { role } = useAuth();
  const canAck = role === "OWNER" || role === "ADMIN" || role === "EDITOR";
  const canConfigure = role === "OWNER" || role === "ADMIN";

  const [cfg, setCfg] = useState<GrowthMonitorDto | null>(null);
  const [alerts, setAlerts] = useState<GrowthAlertDto[]>([]);
  const [resolved, setResolved] = useState<GrowthAlertDto[]>([]);
  const [showResolved, setShowResolved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [c, active, done] = await Promise.all([
      api.getMonitor(),
      api.listAlerts({ pageSize: 50 }),
      api.listAlerts({ status: "RESOLVED", pageSize: 20 }),
    ]);
    setCfg(c);
    setAlerts(active.items);
    setResolved(done.items);
  }, []);

  useEffect(() => {
    load()
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [load, flash]);

  async function patch(dto: Parameters<typeof api.updateMonitor>[0]) {
    setBusy(true);
    try {
      setCfg(await api.updateMonitor(dto));
      flash("已保存", "ok");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function handleAck(id: string) {
    setBusy(true);
    try {
      await api.acknowledgeAlert(id);
      await load();
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  const critical = alerts.filter((a) => a.severity === "CRITICAL" && a.status === "OPEN");

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR", "VIEWER"]}>
      <div className="mx-auto max-w-5xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="网站体检"
          subtitle="流量掉了、关键词掉了会主动提醒你，不用自己盯着看。"
          actions={
            cfg?.lastCheckedAt ? (
              <span className="text-xs text-text-soft">
                最近检查：{timeAgo(cfg.lastCheckedAt)}
              </span>
            ) : undefined
          }
        />

        {loading || !cfg ? (
          <Spinner />
        ) : cfg.blockedReason ? (
          <Card inset className="space-y-3 border-amber-500/30 bg-amber-500/5">
            <Badge tone="warning">还差一步</Badge>
            <p className="text-sm text-text-soft">{cfg.blockedReason}</p>
          </Card>
        ) : (
          <>
            {/* 结论先行:一句话说清"现在到底有没有事"。 */}
            <Card
              inset
              className={
                critical.length > 0
                  ? "border-red-500/30 bg-red-500/5"
                  : alerts.length > 0
                    ? "border-amber-500/30 bg-amber-500/5"
                    : "border-emerald-500/30 bg-emerald-500/5"
              }
            >
              {critical.length > 0 ? (
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-text">
                    有 {critical.length} 件事建议尽快处理
                  </h3>
                  <p className="text-sm text-text-soft">
                    下面标红的通常是页面出了问题，越早处理恢复得越快。
                  </p>
                </div>
              ) : alerts.length > 0 ? (
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-text">
                    有 {alerts.length} 处变化值得看一眼
                  </h3>
                  <p className="text-sm text-text-soft">不是急事，但放着不管可能会继续往下走。</p>
                </div>
              ) : (
                <div className="space-y-1">
                  {/* 空列表看起来像坏了,所以要明确说"没事"。 */}
                  <h3 className="text-base font-semibold text-text">一切正常</h3>
                  <p className="text-sm text-text-soft">
                    最近没有发现流量或排名的异常下滑。有情况我们会发邮件告诉你。
                  </p>
                </div>
              )}
            </Card>

            {cfg.progress && <GoalCard progress={cfg.progress} />}

            {alerts.length > 0 && (
              <div className="space-y-3">
                {alerts.map((a) => (
                  <AlertCard
                    key={a.id}
                    alert={a}
                    busy={busy}
                    canAck={canAck}
                    onAck={() => handleAck(a.id)}
                  />
                ))}
              </div>
            )}

            {alerts.length === 0 && (
              <EmptyState
                title="没有待处理的提醒"
                hint="我们每天自动检查一次，发现异常会第一时间发邮件。"
              />
            )}

            {resolved.length > 0 && (
              <section className="space-y-3">
                <button
                  type="button"
                  className="text-sm font-medium text-text-soft hover:text-text"
                  onClick={() => setShowResolved((v) => !v)}
                >
                  {showResolved ? "▾" : "▸"} 已经恢复的（{resolved.length}）
                </button>
                {showResolved && (
                  <div className="space-y-3">
                    {resolved.map((a) => (
                      <AlertCard key={a.id} alert={a} busy={busy} canAck={false} onAck={() => {}} />
                    ))}
                  </div>
                )}
              </section>
            )}

            <SettingsCard cfg={cfg} busy={busy} canConfigure={canConfigure} onPatch={patch} />
          </>
        )}
      </div>
    </RoleGate>
  );
}

// ---------------------------------------------------------------------------

function GoalCard({ progress }: { progress: NonNullable<GrowthMonitorDto["progress"]> }) {
  const ratio = Math.min(1, progress.current / Math.max(1, progress.target));
  return (
    <Card inset className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-text">本月目标</h3>
        <Badge tone={progress.onTrack ? "success" : "warning"}>
          {progress.onTrack ? "进度正常" : "按现在的速度追不上"}
        </Badge>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums text-text">
          {nf.format(progress.current)}
        </span>
        <span className="text-sm text-text-soft">/ {nf.format(progress.target)} 次进站访问</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
        <div
          className={`h-full rounded-full ${progress.onTrack ? "bg-emerald-500" : "bg-amber-500"}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      <p className="text-xs text-text-soft">
        本月已过 {progress.daysElapsed} / {progress.daysInMonth} 天，
        按现在的速度整月大约能到 {nf.format(progress.projected)} 次。
        {/* 口径要讲清楚,否则老板会拿这个数去对自己在别处看到的数据。 */}
        搜索数据通常延迟 2–3 天，这里只统计已经稳定下来的部分。
      </p>
    </Card>
  );
}

function AlertCard({
  alert,
  busy,
  canAck,
  onAck,
}: {
  alert: GrowthAlertDto;
  busy: boolean;
  canAck: boolean;
  onAck: () => void;
}) {
  const done = alert.status === "RESOLVED";
  return (
    <Card className={`p-4 ${done ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {done ? (
              <Badge tone="success">已恢复</Badge>
            ) : (
              <Badge tone={SEVERITY_TONE[alert.severity]}>{SEVERITY_LABEL[alert.severity]}</Badge>
            )}
            {alert.status === "ACKNOWLEDGED" && <Badge tone="neutral">已知悉</Badge>}
            {/* 连续出现次数是"这不是偶然"的证据,值得显式说出来。 */}
            {alert.occurrences > 1 && !done && (
              <span className="text-xs text-text-soft">
                连续 {alert.occurrences} 天都是这样
              </span>
            )}
          </div>
          <div className="font-medium text-text">{alert.title}</div>
          <p className="text-sm leading-relaxed text-text-soft">{alert.body}</p>
          <div className="text-xs text-text-soft">
            {done
              ? `已于 ${alert.resolvedAt ? timeAgo(alert.resolvedAt) : "近期"}恢复`
              : `${timeAgo(alert.firstSeenAt)}开始`}
          </div>
        </div>
        {!done && canAck && alert.status === "OPEN" && (
          <Button variant="secondary" size="sm" disabled={busy} onClick={onAck}>
            知道了
          </Button>
        )}
      </div>
    </Card>
  );
}

function SettingsCard({
  cfg,
  busy,
  canConfigure,
  onPatch,
}: {
  cfg: GrowthMonitorDto;
  busy: boolean;
  canConfigure: boolean;
  onPatch: (dto: Parameters<typeof api.updateMonitor>[0]) => void;
}) {
  const disabled = busy || !canConfigure;
  return (
    <Card inset className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-text">提醒设置</h3>
          <p className="text-sm text-text-soft">
            {cfg.enabled ? "每天自动检查一次，发现异常发邮件。" : "已关闭，不会再检查也不会提醒。"}
          </p>
        </div>
        <Button
          variant={cfg.enabled ? "secondary" : "primary"}
          disabled={disabled}
          onClick={() => onPatch({ enabled: !cfg.enabled })}
        >
          {cfg.enabled ? "关闭提醒" : "开启提醒"}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs text-text-soft">提醒发给谁</label>
          {/* UI 包无 tailwind-merge,className 覆盖基础类会静默失效 → 靠容器控制宽度 */}
          <Input
            defaultValue={cfg.notifyEmail ?? ""}
            placeholder="留空就发给账号邮箱"
            disabled={disabled}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v !== (cfg.notifyEmail ?? "")) onPatch({ notifyEmail: v || null });
            }}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs text-text-soft">本月目标（进站访问次数）</label>
          <Input
            type="number"
            min={1}
            defaultValue={cfg.monthlyClickTarget ?? ""}
            placeholder="留空就不设目标"
            disabled={disabled}
            onBlur={(e) => {
              const raw = e.target.value.trim();
              const v = raw ? Number(raw) : null;
              if (v !== (cfg.monthlyClickTarget ?? null)) onPatch({ monthlyClickTarget: v });
            }}
          />
        </div>
      </div>

      {!canConfigure && <p className="text-xs text-text-soft">只有管理员能改这里的设置。</p>}
    </Card>
  );
}
