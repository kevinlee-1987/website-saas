"use client";

// 自动托管卡片。
//
// 这是整个改版对老板的**唯一一次表达机会**:他登录后台第一眼看到的东西,
// 要立刻传达"它一直在替我干活",而不是"这里有一堆功能等你配置"。
//
// 所以刻意做成一条时间线而不是设置面板:
//   · 已经做完的用绿色打钩,写清楚"什么时候替你做的";
//   · 在等的写清楚**在等什么**(而且是他能动手的那件事,比如补产品资料);
//   · 需要他决定的(AI 收录,会花钱)单独标出来,给一个跳转,不混在"已完成"里。
//
// 关掉托管的入口刻意做得很轻(一行小字),因为绝大多数客户不该关它 ——
// 但也不能藏起来:替人做事的产品必须让人能随时喊停。

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, Button, Badge } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { AutopilotStatusDto, AutopilotStepDto } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";

function when(iso?: string): string {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const d = Math.floor(diff / 86_400_000);
  if (d < 1) return "今天";
  if (d === 1) return "昨天";
  if (d < 30) return `${d} 天前`;
  return new Date(iso).toISOString().slice(0, 10);
}

export function AutopilotCard() {
  const { role } = useAuth();
  const canToggle = role === "OWNER" || role === "ADMIN";
  const [status, setStatus] = useState<AutopilotStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setStatus(await api.getAutopilot());
  }, []);

  useEffect(() => {
    // 托管状态取不到不该把整个仪表盘拖挂 —— 静默降级为不显示。
    load()
      .catch(() => setStatus(null))
      .finally(() => setLoading(false));
  }, [load]);

  async function toggle(enabled: boolean) {
    setBusy(true);
    try {
      setStatus(await api.updateAutopilot({ enabled }));
    } catch {
      /* 失败保持原状,不打断仪表盘 */
    } finally {
      setBusy(false);
    }
  }

  if (loading || !status) return null;

  const doneCount = status.steps.filter((s) => s.state === "DONE").length;

  return (
    <Card inset className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-text">网站自动运营</h3>
            {status.enabled ? (
              <Badge tone="success">运行中</Badge>
            ) : (
              <Badge tone="neutral">已关闭</Badge>
            )}
          </div>
          <p className="text-sm text-text-soft">{status.summary}</p>
        </div>
        {!status.enabled && canToggle && (
          <Button disabled={busy} onClick={() => toggle(true)}>
            重新开启
          </Button>
        )}
      </div>

      {status.enabled && (
        <>
          <ol className="space-y-3">
            {status.steps.map((s) => (
              <StepRow key={s.key} step={s} />
            ))}
          </ol>

          {canToggle && (
            // 入口要轻,但必须存在:替人做事的产品得让人能随时喊停。
            <button
              type="button"
              disabled={busy}
              onClick={() => toggle(false)}
              className="text-xs text-text-soft underline-offset-2 hover:underline"
            >
              我想自己来，关掉自动运营
            </button>
          )}
        </>
      )}

      {status.enabled && doneCount === 0 && (
        <p className="text-xs text-text-soft">
          刚开始，还没有可以替你做的事。上面写了在等什么，通常照着做一步就能往下走。
        </p>
      )}
    </Card>
  );
}

function StepRow({ step }: { step: AutopilotStepDto }) {
  const done = step.state === "DONE";
  const manual = step.state === "MANUAL";

  return (
    <li className="flex gap-3">
      <span
        className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] ${
          done
            ? "bg-emerald-500/15 text-emerald-400"
            : manual
              ? "bg-sky-500/15 text-sky-400"
              : "bg-surface-2 text-text-soft"
        }`}
      >
        {done ? "✓" : manual ? "?" : "…"}
      </span>
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className={`text-sm font-medium ${done ? "text-text" : "text-text-soft"}`}>
            {step.title}
          </span>
          {done && step.doneAt && (
            <span className="text-xs text-text-soft">{when(step.doneAt)}</span>
          )}
        </div>
        <p className="text-sm leading-relaxed text-text-soft">{step.detail}</p>
        {step.actionHref && step.actionLabel && (
          <Link
            href={step.actionHref}
            className="inline-block text-sm font-medium text-brand hover:underline"
          >
            {step.actionLabel} →
          </Link>
        )}
      </div>
    </li>
  );
}
