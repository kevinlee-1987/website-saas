"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { Drawer, Button, Badge, Textarea, cn } from "@site-builder/ui";
import { api, InsufficientCreditsError } from "@/lib/api";
import type { AgentPlanDto, AgentActionDto, AgentActionResult } from "@/lib/api";
import {
  AI_INSUFFICIENT_MSG,
  aiErrorMessage,
  notifyAiCreditsChanged,
  onAiCreditsChanged,
} from "@/lib/ai-credits";
import { AiRateHint } from "@/components/admin/AiRateHint";

// AI 助手右侧抽屉(spec 9.1):后台任意页面可唤起,不打断当前工作。
// 结构:顶部上下文+余额 → 中段对话/活动流 → 底部输入+快捷指令。
// 写操作闭环沿用 /admin/ai/agent 的 计划 → 用户勾选确认 → 执行 模型(ADMIN+),
// 计划/结果以活动流条目沉淀在会话里,可连续追加指令。

function actionSummary(a: AgentActionDto): string {
  if (a.label) return a.label;
  const argStr = Object.entries(a.args ?? {})
    .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(", ");
  return `${a.tool}(${argStr})`;
}

// 执行结果 → 后台落点(能深链就深链)。
function refHref(tool: string): string | null {
  if (tool.includes("page")) return "/admin/pages";
  if (tool.includes("product")) return "/admin/products";
  if (tool.includes("post") || tool.includes("article")) return "/admin/posts";
  return null;
}

type Entry =
  | { kind: "user"; text: string }
  | { kind: "plan"; plan: AgentPlanDto; checked: boolean[]; executed: boolean }
  | { kind: "results"; results: AgentActionResult[] }
  | { kind: "error"; text: string; insufficient?: boolean };

const QUICK_COMMANDS = [
  "新建一个「关于我们」页面",
  "把首页 hero 文案润色得更专业",
  "给最新产品写一段卖点介绍",
];

export function AiAssistantDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const pathname = usePathname();

  const [entries, setEntries] = useState<Entry[]>([]);
  const [input, setInput] = useState("");
  const [planning, setPlanning] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const refreshBalance = useCallback(() => {
    api
      .aiBalance()
      .then((r) => setBalance(r.aiCredits))
      .catch(() => setBalance(null));
  }, []);

  useEffect(() => {
    if (!open) return;
    refreshBalance();
    return onAiCreditsChanged(refreshBalance);
  }, [open, refreshBalance]);

  // 新条目滚到底部,保持最新活动可见。
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight });
  }, [entries.length, planning, executing]);

  async function send(msg?: string) {
    const text = (msg ?? input).trim();
    if (!text || planning || executing) return;
    setInput("");
    setEntries((es) => [...es, { kind: "user", text }]);
    setPlanning(true);
    try {
      const plan = await api.agentPlan({ message: text });
      notifyAiCreditsChanged();
      setEntries((es) => [
        ...es,
        { kind: "plan", plan, checked: plan.actions.map(() => true), executed: false },
      ]);
    } catch (e) {
      const insufficient = e instanceof InsufficientCreditsError;
      setEntries((es) => [
        ...es,
        { kind: "error", text: insufficient ? AI_INSUFFICIENT_MSG : aiErrorMessage(e), insufficient },
      ]);
    } finally {
      setPlanning(false);
    }
  }

  function toggleAction(entryIdx: number, actionIdx: number) {
    setEntries((es) =>
      es.map((e, i) =>
        i === entryIdx && e.kind === "plan" && !e.executed
          ? { ...e, checked: e.checked.map((c, j) => (j === actionIdx ? !c : c)) }
          : e,
      ),
    );
  }

  async function execute(entryIdx: number) {
    const entry = entries[entryIdx];
    if (!entry || entry.kind !== "plan" || entry.executed) return;
    const actions = entry.plan.actions.filter((_, i) => entry.checked[i]);
    if (actions.length === 0) return;
    setExecuting(true);
    try {
      const res = await api.agentExecute({ actions });
      notifyAiCreditsChanged();
      setEntries((es) =>
        es
          .map((e, i) => (i === entryIdx && e.kind === "plan" ? { ...e, executed: true } : e))
          .concat([{ kind: "results", results: res.results }]),
      );
      // 执行可能改动了 server-rendered 数据,刷新当前页。
      router.refresh();
    } catch (e) {
      setEntries((es) => [...es, { kind: "error", text: aiErrorMessage(e) }]);
    } finally {
      setExecuting(false);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="lg"
      title="AI 助手"
      description={`当前页面 ${pathname ?? "/admin"}${balance !== null ? ` · 余额 ${balance} 额度` : ""}`}
      footer={
        <div className="w-full space-y-2">
          {entries.length === 0 && (
            <div className="flex flex-wrap gap-1.5">
              {QUICK_COMMANDS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q)}
                  className="rounded-full border border-border bg-surface-2 px-2.5 py-1 text-xs text-text-soft transition-colors hover:border-brand hover:text-text"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <Textarea
              rows={2}
              value={input}
              placeholder="用自然语言描述要做的后台操作，写操作会先出计划等你确认…"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              className="flex-1"
            />
            <Button size="sm" loading={planning} disabled={executing} onClick={() => send()}>
              发送
            </Button>
          </div>
          <p className="text-right text-[11px] text-text-soft">
            <AiRateHint feature="agent" /> · 写操作需确认后执行
          </p>
        </div>
      }
    >
      <div ref={bodyRef} className="space-y-3">
        {entries.length === 0 && !planning && (
          <div className="rounded-xl border border-dashed border-border p-4 text-sm text-text-soft">
            <p className="font-medium text-text">✦ 我能帮你操作后台。</p>
            <p className="mt-1">
              例如新建页面、改产品价格、润色文案。所有写操作会先生成计划，由你逐项勾选确认后才执行，不会无确认覆盖数据。
            </p>
          </div>
        )}

        {entries.map((e, ei) => {
          if (e.kind === "user") {
            return (
              <div key={ei} className="flex justify-end">
                <p className="max-w-[85%] rounded-xl rounded-br-sm bg-brand/10 px-3 py-2 text-sm text-text">
                  {e.text}
                </p>
              </div>
            );
          }
          if (e.kind === "plan") {
            return (
              <div key={ei} className="rounded-xl border border-dashed border-brand/40 bg-brand/5 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-brand">✦ 执行计划</p>
                <p className="mt-1 text-sm text-text">{e.plan.summary}</p>
                {e.plan.clarification && (
                  <p className="mt-1.5 rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs text-text-soft">
                    需要澄清：{e.plan.clarification}
                  </p>
                )}
                {e.plan.actions.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {e.plan.actions.map((a, ai) => (
                      <label
                        key={ai}
                        className={cn(
                          "flex items-start gap-2 rounded-lg border border-transparent px-2 py-1.5 text-sm",
                          !e.executed && "cursor-pointer hover:border-border hover:bg-surface-2/60",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={e.checked[ai]}
                          disabled={e.executed}
                          onChange={() => toggleAction(ei, ai)}
                          className="mt-0.5 accent-[rgb(var(--brand))]"
                        />
                        <span className="min-w-0 flex-1 text-text">{actionSummary(a)}</span>
                        <Badge tone={a.mutating ? "warning" : "info"}>{a.mutating ? "写" : "读"}</Badge>
                      </label>
                    ))}
                  </div>
                )}
                {!e.executed && e.plan.actions.length > 0 && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <Button size="sm" loading={executing} onClick={() => execute(ei)}>
                      执行已勾选（{e.checked.filter(Boolean).length}）
                    </Button>
                    <span className="text-[11px] text-text-soft">AI 生成类动作执行时另计量</span>
                  </div>
                )}
                {e.executed && <p className="mt-2 text-[11px] text-text-soft">✓ 已执行</p>}
              </div>
            );
          }
          if (e.kind === "results") {
            return (
              <div key={ei} className="rounded-xl border border-border bg-surface-2/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-text-soft">执行结果</p>
                <ul className="mt-1.5 space-y-1">
                  {e.results.map((r, ri) => {
                    const href = r.ok && r.ref ? refHref(r.tool) : null;
                    return (
                      <li key={ri} className="flex items-start gap-2 text-sm">
                        <span className={r.ok ? "text-emerald-500" : "text-red-500"}>
                          {r.ok ? "✓" : "✗"}
                        </span>
                        <span className="min-w-0 flex-1 text-text">
                          {r.label ?? r.tool}
                          <span className="ml-1.5 text-xs text-text-soft">{r.message}</span>
                          {href && (
                            <Link href={href} onClick={onClose} className="ml-1.5 text-xs text-brand hover:underline">
                              查看 →
                            </Link>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          }
          return (
            <div
              key={ei}
              className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-500 dark:text-red-400"
            >
              {e.text}
              {e.insufficient && (
                <Link href="/admin/ai-credits" onClick={onClose} className="ml-2 underline underline-offset-2">
                  去充值 →
                </Link>
              )}
            </div>
          );
        })}

        {planning && (
          <div className="rounded-xl border border-dashed border-brand/40 bg-brand/5 px-3 py-2 text-sm text-text-soft">
            ✦ 正在生成计划…
          </div>
        )}
      </div>
    </Drawer>
  );
}

// Topbar 触发按钮 + 抽屉合体(自带 ADMIN+ 门槛由调用方控制)。
export function AiAssistantLauncher() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="AI 助手"
        className="hidden items-center gap-1 rounded-md border border-border bg-surface-2 px-2.5 py-1 text-xs text-text-soft transition-colors hover:border-brand hover:text-brand sm:flex"
      >
        <span className="text-brand">✦</span> 助手
      </button>
      <AiAssistantDrawer open={open} onClose={() => setOpen(false)} />
    </>
  );
}
