"use client";

// AI 引擎收录(增长第四期)。
//
// 这一页最难的不是画图表,是**把口径讲清楚**。因为数据很容易被误读成三种错觉:
//
//   1. "Claude 没引用我 → 我在 Claude 上不行" ——
//      错。Claude 根本不返回任何网址,在它上面永远测不出"被引用"。
//      所以每个引擎卡片都要明确标出它给不给链接,不给的那个不显示"被引用"这一栏。
//   2. "这三家平均一下就是我的 AI 收录率" ——
//      错得更离谱。所以这一页**不提供任何跨引擎合计**,连一个总分都不给。
//   3. "这次没测出来 = 我没被收录" ——
//      探测失败(限流/超时)是灰色的"这次没测成",不是红色的坏消息,两者分开显示。
//
// 另外要让老板看到能动手的东西:AI 反复推荐了谁、哪些问题里你完全没出现。
// 后者正好是第二期"自动写文章"的输入 —— 这一页因此是闭环的最后一环。

import { useCallback, useEffect, useState } from "react";
import { Card, Button, Badge, Input, EmptyState } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type {
  AeoOverviewDto,
  AeoQuestionDto,
  AeoObservationDto,
  AeoOutcome,
  AeoEngineSummaryDto,
} from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import { useAuth } from "@/lib/auth/AuthProvider";

const OUTCOME_LABEL: Record<AeoOutcome, string> = {
  CITED: "给了你的网址",
  MENTIONED: "提到了你",
  ABSENT: "没提到你",
  ERROR: "这次没测成",
};

const OUTCOME_TONE: Record<AeoOutcome, BadgeTone> = {
  CITED: "success",
  MENTIONED: "info",
  ABSENT: "neutral",
  ERROR: "neutral",
};

export default function AeoPage() {
  const { toast, flash } = useToast();
  const { role } = useAuth();
  // 触发探测要花钱(每次都是真实外部 API 调用),所以 VIEWER 只能看。
  const canEdit = role === "OWNER" || role === "ADMIN" || role === "EDITOR";

  const [overview, setOverview] = useState<AeoOverviewDto | null>(null);
  const [questions, setQuestions] = useState<AeoQuestionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");

  const load = useCallback(async () => {
    const [ov, qs] = await Promise.all([api.getAeoOverview(), api.listAeoQuestions()]);
    setOverview(ov);
    setQuestions(qs);
  }, []);

  useEffect(() => {
    load()
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [load, flash]);

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  const gaps = new Set(overview?.gapQuestionIds ?? []);

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR", "VIEWER"]}>
      <div className="mx-auto max-w-5xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="AI 里搜得到你吗"
          subtitle="拿采购商真会问的问题去问各个 AI 助手，看它们会不会推荐你。"
          actions={
            canEdit && overview && !overview.blockedReason ? (
              <Button
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    const r = await api.runAeoProbe();
                    flash(`已开始探测（${r.queued} 次提问），稍后回来看结果`, "ok");
                  })
                }
              >
                {busy ? "处理中…" : "现在测一轮"}
              </Button>
            ) : undefined
          }
        />

        {loading || !overview ? (
          <Spinner />
        ) : overview.blockedReason ? (
          <Card inset className="space-y-3 border-amber-500/30 bg-amber-500/5">
            <Badge tone="warning">还差一步</Badge>
            <p className="text-sm text-text-soft">{overview.blockedReason}</p>
          </Card>
        ) : (
          <>
            {/* 口径说明放最前面。这一页的数字太容易被误读,先说清楚再给数。 */}
            <Card inset className="space-y-2 border-sky-500/30 bg-sky-500/5">
              <h3 className="text-sm font-semibold text-text">先说清楚怎么看这些数</h3>
              <ul className="space-y-1 text-sm leading-relaxed text-text-soft">
                <li>
                  ·{" "}
                  <strong className="font-medium text-text">
                    各个 AI 不能放在一起比
                  </strong>
                  。有的会给出网址，有的从来不给——所以这里按引擎分开列，不给总分。
                </li>
                <li>
                  · <strong className="font-medium text-text">给了网址</strong>
                  比只提到你有价值得多，客户能直接点过来。
                </li>
                <li>
                  · 这是抽样，不是统计。同一个问题问两次答案可能不一样，只代表最近一次的情况。
                </li>
              </ul>
            </Card>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {overview.engines.map((e) => (
                <EngineCard key={e.engine} summary={e} />
              ))}
            </div>

            {overview.topCompetitors.length > 0 && (
              <Card inset className="space-y-3">
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-text">你没出现的时候，AI 推荐了谁</h3>
                  <p className="text-sm text-text-soft">
                    这些是在你没被提到的那些回答里反复出现的网站。它们就是你在 AI 里的实际对手。
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {overview.topCompetitors.map((c) => (
                    <span
                      key={c.host}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2.5 py-1 text-sm"
                    >
                      <span className="font-mono text-xs text-text">{c.host}</span>
                      <span className="text-xs text-text-soft">{c.count} 次</span>
                    </span>
                  ))}
                </div>
              </Card>
            )}

            <section className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-text">
                    测试的问题（{questions.length}）
                  </h3>
                  <p className="text-sm text-text-soft">
                    这些是模拟采购商会问 AI 的话。问题里不会出现你的公司名——
                    我们要看的是 AI 会不会主动推荐你。
                  </p>
                </div>
                {canEdit && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      act(async () => {
                        const r = await api.suggestAeoQuestions();
                        flash(
                          r.created > 0 ? `已添加 ${r.created} 个问题` : (r.note ?? "没有可加的问题"),
                          r.created > 0 ? "ok" : "err",
                        );
                      })
                    }
                  >
                    根据搜索词自动加几个
                  </Button>
                )}
              </div>

              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  {/* UI 包无 tailwind-merge,className 覆盖基础类会静默失效 → 靠容器控制宽度 */}
                  <div className="min-w-0 flex-1">
                    <Input
                      value={draft}
                      placeholder="也可以自己写一个，比如 Who makes custom silicone hoses?"
                      onChange={(e) => setDraft(e.target.value)}
                    />
                  </div>
                  <Button
                    disabled={busy || draft.trim().length < 5}
                    onClick={() =>
                      act(async () => {
                        await api.addAeoQuestion(draft.trim());
                        setDraft("");
                      })
                    }
                  >
                    添加
                  </Button>
                </div>
              )}

              {questions.length === 0 ? (
                <EmptyState
                  title="还没有测试问题"
                  hint="点上面的按钮，根据客户实际在搜的词自动生成几个。"
                />
              ) : (
                <div className="space-y-3">
                  {questions.map((q) => (
                    <QuestionCard
                      key={q.id}
                      question={q}
                      isGap={gaps.has(q.id)}
                      canEdit={canEdit}
                      busy={busy}
                      onDelete={() => act(() => api.deleteAeoQuestion(q.id))}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </RoleGate>
  );
}

// ---------------------------------------------------------------------------

function EngineCard({ summary }: { summary: AeoEngineSummaryDto }) {
  return (
    <Card inset className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-text">{summary.label}</h3>
        {/* 未接真实 key 时必须说出来,否则老板会把演示数据当成自己的真实表现。 */}
        {!summary.live && <Badge tone="neutral">演示数据</Badge>}
      </div>

      {summary.total === 0 ? (
        <p className="text-sm text-text-soft">还没测过。</p>
      ) : (
        <>
          <div className="space-y-1.5">
            {/* 不给链接的引擎不显示"给了你的网址"这一栏 ——
                显示一个恒为 0 的数字,只会被读成"我在这里表现很差"。 */}
            {summary.providesLinks && (
              <Row label="给了你的网址" value={summary.cited} total={summary.total} tone="success" />
            )}
            <Row label="提到了你" value={summary.mentioned} total={summary.total} tone="info" />
            <Row label="没提到你" value={summary.absent} total={summary.total} tone="neutral" />
            {summary.errored > 0 && (
              <Row label="这次没测成" value={summary.errored} total={summary.total} tone="neutral" />
            )}
          </div>
          {!summary.providesLinks && (
            <p className="text-xs leading-relaxed text-text-soft">
              {summary.label} 从不给出网址，所以在这里只能看到有没有被提到。
              这是它自己的特性，不代表你的网站不行。
            </p>
          )}
        </>
      )}
    </Card>
  );
}

function Row({
  label,
  value,
  total,
  tone,
}: {
  label: string;
  value: number;
  total: number;
  tone: BadgeTone;
}) {
  const color =
    tone === "success" ? "bg-emerald-500" : tone === "info" ? "bg-sky-500" : "bg-border";
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-text-soft">{label}</span>
        <span className="tabular-nums text-text">
          {value} / {total}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${total ? (value / total) * 100 : 0}%` }}
        />
      </div>
    </div>
  );
}

function QuestionCard({
  question,
  isGap,
  canEdit,
  busy,
  onDelete,
}: {
  question: AeoQuestionDto;
  isGap: boolean;
  canEdit: boolean;
  busy: boolean;
  onDelete: () => void;
}) {
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="font-medium text-text">{question.text}</div>
          {question.sourceQuery && (
            <div className="text-xs text-text-soft">
              来自客户在搜的「{question.sourceQuery}」
            </div>
          )}
        </div>
        {canEdit && (
          <Button variant="secondary" size="sm" disabled={busy} onClick={onDelete}>
            删除
          </Button>
        )}
      </div>

      {question.latest.length === 0 ? (
        <p className="text-sm text-text-soft">还没测过这个问题。</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {question.latest.map((o) => (
            <ObservationChip key={o.engine} obs={o} />
          ))}
        </div>
      )}

      {isGap && (
        // 这里是闭环的接点:AI 完全不认识你的问题,正是最该补内容的地方。
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2">
          <p className="text-sm text-text-soft">
            <strong className="font-medium text-text">所有 AI 都没提到你。</strong>
            围绕这个问题写一篇有实质内容的文章，是最直接的补救办法——
            可以到「自动写文章」里让它按你的产品资料写一篇。
          </p>
        </div>
      )}
    </Card>
  );
}

function ObservationChip({ obs }: { obs: AeoObservationDto }) {
  const engineLabel =
    obs.engine === "PERPLEXITY" ? "Perplexity" : obs.engine === "OPENAI" ? "ChatGPT" : "Claude";
  return (
    <span
      // 答案节选放 title 里:判定是自动的,得留个复查的入口。
      title={obs.errorMessage ?? obs.snippet ?? ""}
      className="inline-flex cursor-help items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2.5 py-1"
    >
      <span className="text-xs text-text-soft">{engineLabel}</span>
      <Badge tone={OUTCOME_TONE[obs.outcome]}>{OUTCOME_LABEL[obs.outcome]}</Badge>
      {obs.citedUrl && (
        <a
          href={obs.citedUrl}
          target="_blank"
          rel="noreferrer"
          className="font-mono text-[10px] text-brand hover:underline"
        >
          查看 ↗
        </a>
      )}
    </span>
  );
}
