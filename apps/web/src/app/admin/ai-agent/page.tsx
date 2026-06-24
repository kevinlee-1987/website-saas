"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, Button, Field, Textarea, Badge } from "@site-builder/ui";
import { api } from "@/lib/api";
import type {
  AgentToolDef,
  AgentPlanDto,
  AgentActionDto,
  AgentActionResult,
} from "@/lib/api";
import { InsufficientCreditsError } from "@/lib/api";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { AiRateHint } from "@/components/admin/AiRateHint";
import { AI_INSUFFICIENT_MSG, aiErrorMessage, notifyAiCreditsChanged } from "@/lib/ai-credits";

// 写操作前缀的人类摘要(没 label 时回退用): tool + args 摘要。
function actionSummary(a: AgentActionDto): string {
  if (a.label) return a.label;
  const argStr = Object.entries(a.args ?? {})
    .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(", ");
  return `${a.tool}(${argStr})`;
}

export default function AiAgentPage() {
  // 对话式后台操作 = 写操作闭环, ADMIN+ (镜像后端 agent 路由 ADMIN+)。
  return (
    <RoleGate minRoles={["OWNER", "ADMIN"]}>
      <AiAgentInner />
    </RoleGate>
  );
}

function AiAgentInner() {
  const router = useRouter();
  const { toast, flash } = useToast();

  const [tools, setTools] = useState<AgentToolDef[]>([]);
  const [toolsLoading, setToolsLoading] = useState(true);

  const [message, setMessage] = useState("");
  const [planning, setPlanning] = useState(false);
  const [plan, setPlan] = useState<AgentPlanDto | null>(null);
  const [insufficient, setInsufficient] = useState(false);

  // 勾选集: 默认全选(写操作默认勾选可取消, 只读动作也默认勾选)。
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  const [executing, setExecuting] = useState(false);
  const [results, setResults] = useState<AgentActionResult[] | null>(null);

  useEffect(() => {
    api
      .agentTools()
      .then(setTools)
      .catch(() => {
        /* 工具目录缺失不阻断主流程 */
      })
      .finally(() => setToolsLoading(false));
  }, []);

  async function generatePlan() {
    const msg = message.trim();
    if (!msg) {
      flash("请先输入指令", "err");
      return;
    }
    setPlanning(true);
    setPlan(null);
    setResults(null);
    setInsufficient(false);
    try {
      const p = await api.agentPlan({ message: msg });
      setPlan(p);
      // 规划阶段消耗额度 -> 通知 Topbar 余额刷新。
      notifyAiCreditsChanged();
      // 默认全选(写操作默认勾选)。
      const init: Record<number, boolean> = {};
      p.actions.forEach((_, i) => (init[i] = true));
      setChecked(init);
    } catch (e) {
      if (e instanceof InsufficientCreditsError) {
        setInsufficient(true);
      } else {
        flash(aiErrorMessage(e), "err");
      }
    } finally {
      setPlanning(false);
    }
  }

  const selectedActions: AgentActionDto[] =
    plan?.actions.filter((_, i) => checked[i]) ?? [];

  async function execute() {
    if (selectedActions.length === 0) {
      flash("请至少勾选一个动作", "err");
      return;
    }
    setExecuting(true);
    try {
      const res = await api.agentExecute({ actions: selectedActions });
      setResults(res.results);
      const failed = res.results.filter((r) => !r.ok).length;
      flash(
        failed === 0
          ? `已执行 ${res.results.length} 个动作`
          : `执行完成：成功 ${res.results.length - failed}，失败 ${failed}`,
        failed === 0 ? "ok" : "err",
      );
      // 执行后改了产品/页面等 server-rendered 数据, 刷新其它页缓存。
      router.refresh();
    } catch (e) {
      flash(aiErrorMessage(e), "err");
    } finally {
      setExecuting(false);
    }
  }

  function reset() {
    setMessage("");
    setPlan(null);
    setResults(null);
    setChecked({});
    setInsufficient(false);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="AI 助手"
        subtitle="用自然语言描述要做的后台操作，AI 先生成可确认的执行计划。写操作必须由你确认后才会执行。"
        actions={<AiRateHint feature="agent" />}
      />

      {/* AI 能做什么 */}
      <Card inset className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-text">AI 能做什么</h3>
          <span className="text-[11px] text-text-soft">
            规划阶段消耗额度；AI 生成类操作执行时另计量
          </span>
        </div>
        {toolsLoading ? (
          <p className="text-xs text-text-soft">加载工具目录…</p>
        ) : tools.length === 0 ? (
          <p className="text-xs text-text-soft">暂无可用工具。</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {tools.map((t) => (
              <Badge key={t.name} tone={t.mutating ? "warning" : "info"}>
                {t.label}
                {t.mutating && <span className="opacity-70">· 写</span>}
              </Badge>
            ))}
          </div>
        )}
      </Card>

      {/* 指令输入 */}
      <Card inset className="space-y-3">
        <Field label="你想让 AI 做什么？">
          <Textarea
            rows={3}
            placeholder="例如：把所有夏季产品打8折并建一个促销页"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            disabled={planning}
          />
        </Field>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-text-soft">
            提示：AI 只生成计划，确认勾选后才执行写操作。
          </p>
          <div className="flex gap-2">
            {(plan || results) && (
              <Button size="sm" variant="ghost" onClick={reset} disabled={planning || executing}>
                清空重来
              </Button>
            )}
            <Button size="sm" loading={planning} onClick={generatePlan} disabled={!message.trim()}>
              生成计划
            </Button>
          </div>
        </div>
      </Card>

      {/* 额度不足提示 */}
      {insufficient && (
        <Card inset className="space-y-3 border-red-500/40">
          <p className="text-sm font-medium text-red-500 dark:text-red-400">
            ⚠ {AI_INSUFFICIENT_MSG}
          </p>
          <div>
            <Link href="/admin/ai-credits">
              <Button size="sm" variant="secondary">
                去 AI 额度页充值
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {/* 计划展示 */}
      {plan && (
        <Card inset className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-text">执行计划</h3>
            {plan.actions.length > 0 && (
              <span className="text-[11px] text-text-soft">
                已选 {selectedActions.length} / {plan.actions.length}
              </span>
            )}
          </div>

          {plan.summary && <p className="text-sm text-text-soft">{plan.summary}</p>}

          {/* 追问: 无可执行动作时引导补充指令 */}
          {plan.clarification && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-600 dark:text-amber-300">
              {plan.clarification}
            </div>
          )}

          {plan.actions.length > 0 ? (
            <>
              <ul className="space-y-2">
                {plan.actions.map((a, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
                      checked={checked[i] ?? false}
                      onChange={(e) =>
                        setChecked((c) => ({ ...c, [i]: e.target.checked }))
                      }
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-text">{actionSummary(a)}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-text-soft">{a.tool}</p>
                    </div>
                    {a.mutating ? (
                      <Badge tone="warning">写操作</Badge>
                    ) : (
                      <Badge tone="info">只读</Badge>
                    )}
                  </li>
                ))}
              </ul>

              <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                <p className="text-[11px] text-text-soft">
                  写操作经服务端二次校验后执行，仅对本租户资源生效。
                </p>
                <Button
                  size="sm"
                  loading={executing}
                  onClick={execute}
                  disabled={selectedActions.length === 0}
                >
                  执行选中动作
                </Button>
              </div>
            </>
          ) : (
            !plan.clarification && (
              <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-text-soft">
                本次指令未生成可执行动作，请补充更具体的说明。
              </p>
            )
          )}
        </Card>
      )}

      {/* 执行结果 */}
      {results && (
        <Card inset className="space-y-3">
          <h3 className="text-sm font-semibold text-text">执行结果</h3>
          <ul className="space-y-2">
            {results.map((r, i) => (
              <li
                key={i}
                className="flex items-start gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5"
              >
                <span
                  className={
                    "mt-0.5 shrink-0 text-sm font-semibold " +
                    (r.ok
                      ? "text-emerald-500 dark:text-emerald-400"
                      : "text-red-500 dark:text-red-400")
                  }
                >
                  {r.ok ? "✓" : "✗"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-text">{r.label ?? r.tool}</p>
                  <p className="mt-0.5 text-xs text-text-soft">{r.message}</p>
                </div>
                {r.ok && r.ref && (
                  <RefLink tool={r.tool} refId={r.ref} />
                )}
              </li>
            ))}
          </ul>
          <div className="flex justify-end border-t border-border pt-3">
            <Button size="sm" variant="secondary" onClick={reset}>
              再来一条
            </Button>
          </div>
        </Card>
      )}

      <Toast toast={toast} />
    </div>
  );
}

// 受影响资源的快捷链接(尽力而为): 新建页面 -> 页面管理; 产品类 -> 产品管理。
function RefLink({ tool, refId }: { tool: string; refId: string }) {
  const href =
    tool === "create_page"
      ? "/admin/pages"
      : tool.startsWith("set_product")
        ? "/admin/products"
        : null;
  if (!href) return null;
  return (
    <Link
      href={href}
      className="shrink-0 text-xs text-brand underline-offset-2 hover:underline"
      title={refId}
    >
      查看
    </Link>
  );
}
