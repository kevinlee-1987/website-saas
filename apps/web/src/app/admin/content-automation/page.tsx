"use client";

// 内容自动化(增长第二期)。
//
// 这一页要回答老板的三个问题,顺序就是页面结构:
//   1. 它现在替我做了什么?     → 顶部状态条 + 待审队列
//   2. 这篇文章能不能发?       → 审阅抽屉:逐句标出处,有疑问的红着显示
//   3. 我要不要让它自己发?     → 设置卡:审批档 / 无人值守二选一
//
// 最关键的设计取舍:**核验结果必须比正文更显眼**。
// 产品承诺是"自动写但不编造",老板凭什么信?靠的不是我们说,
// 而是他能点开任意一句话看到它出自自己后台里的哪条数据。
// 所以审阅区默认展示的是带出处标注的版本,而不是干净正文。

import { useCallback, useEffect, useState } from "react";
import { Card, Button, Badge, Input, Select, Field, EmptyState } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type {
  ContentAutomationDto,
  TopicCandidateDto,
  TopicReviewDto,
  TopicStatus,
  UnverifiedClaimDto,
  FactRefDto,
} from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import { useAuth } from "@/lib/auth/AuthProvider";

const STATUS_LABEL: Record<TopicStatus, string> = {
  PENDING: "排队中",
  GENERATING: "正在撰写",
  NEEDS_REVIEW: "待你过目",
  APPROVED: "已批准",
  PUBLISHED: "已发布",
  REJECTED: "已否决",
  FAILED: "没写成",
};

const STATUS_TONE: Record<TopicStatus, BadgeTone> = {
  PENDING: "neutral",
  GENERATING: "info",
  NEEDS_REVIEW: "warning",
  APPROVED: "brand",
  PUBLISHED: "success",
  REJECTED: "neutral",
  FAILED: "danger",
};

const REASON_LABEL: Record<UnverifiedClaimDto["reason"], string> = {
  DANGLING_CITATION: "标了出处，但那条出处不存在",
  NUMBER_NOT_IN_FACT: "数字和它标注的出处对不上",
  UNCITED_CLAIM: "写了具体数字，但站内查不到出处",
};

export default function ContentAutomationPage() {
  const { toast, flash } = useToast();
  // 页面对 VIEWER 可见(老板常给业务员开只读账号看进度),但动作按角色卡:
  // 改配置要 ADMIN(它决定以后是否不经人手就发内容),批准/否决要 EDITOR。
  // 后端一样卡这两档;这里同步禁用,免得只读账号点了才吃 403。
  const { role } = useAuth();
  const canEdit = role === 'OWNER' || role === 'ADMIN' || role === 'EDITOR';
  const canConfigure = role === 'OWNER' || role === 'ADMIN';
  const [cfg, setCfg] = useState<ContentAutomationDto | null>(null);
  const [topics, setTopics] = useState<TopicCandidateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState<TopicReviewDto | null>(null);

  const load = useCallback(async () => {
    const [c, list] = await Promise.all([
      api.getContentAutomation(),
      api.listTopics({ pageSize: 50 }),
    ]);
    setCfg(c);
    setTopics(list.items);
  }, []);

  useEffect(() => {
    load()
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [load, flash]);

  async function patch(dto: Parameters<typeof api.updateContentAutomation>[0]) {
    setBusy(true);
    try {
      setCfg(await api.updateContentAutomation(dto));
      flash("已保存", "ok");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function handlePlan() {
    setBusy(true);
    try {
      const r = await api.planTopics(cfg?.postsPerWeek ?? 1);
      flash(
        r.created > 0
          ? `已挑出 ${r.created} 个选题，正在撰写`
          : (r.note ?? "这次没有可写的选题"),
        r.created > 0 ? "ok" : "err",
      );
      await load();
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function openReview(id: string) {
    try {
      setReviewing(await api.getTopic(id));
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }

  async function handleApprove(id: string) {
    setBusy(true);
    try {
      await api.approveTopic(id);
      flash("已发布到你的网站", "ok");
      setReviewing(null);
      await load();
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function handleReject(id: string) {
    setBusy(true);
    try {
      await api.rejectTopic(id);
      flash("已否决，这个词以后不会再选", "ok");
      setReviewing(null);
      await load();
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  const pending = topics.filter((t) => t.status === "NEEDS_REVIEW");
  const others = topics.filter((t) => t.status !== "NEEDS_REVIEW");

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR", "VIEWER"]}>
      <div className="mx-auto max-w-5xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="自动写文章"
          subtitle="根据客户实际在搜的词挑选题、自动成稿。所有内容只用你后台里已有的资料，不会替你编。"
          actions={
            cfg && !cfg.blockedReason && canEdit ? (
              <Button onClick={handlePlan} disabled={busy}>
                {busy ? "处理中…" : "现在挑一批"}
              </Button>
            ) : undefined
          }
        />

        {loading || !cfg ? (
          <Spinner />
        ) : (
          <>
            {cfg.blockedReason ? (
              <Card inset className="space-y-3 border-amber-500/30 bg-amber-500/5">
                <Badge tone="warning">还差一步</Badge>
                <p className="text-sm text-text-soft">{cfg.blockedReason}</p>
              </Card>
            ) : null}

            <SettingsCard cfg={cfg} busy={busy} onPatch={patch} canConfigure={canConfigure} />

            <section className="space-y-3">
              <div>
                <h3 className="text-base font-semibold text-text">等你过目（{pending.length}）</h3>
                <p className="mt-1 text-sm text-text-soft">
                  点开能看到每句话出自你后台的哪条资料。查不到出处的地方会标红。
                </p>
              </div>
              {pending.length === 0 ? (
                <EmptyState
                  title="现在没有待办"
                  hint={
                    cfg.enabled
                      ? "有新文章写好后会出现在这里。"
                      : "打开上面的开关后，它会每周自动挑选题。"
                  }
                />
              ) : (
                <div className="space-y-3">
                  {pending.map((t) => (
                    <TopicRow key={t.id} topic={t} onOpen={() => openReview(t.id)} />
                  ))}
                </div>
              )}
            </section>

            {others.length > 0 && (
              <section className="space-y-3">
                <h3 className="text-base font-semibold text-text">历史</h3>
                <div className="space-y-3">
                  {others.map((t) => (
                    <TopicRow key={t.id} topic={t} onOpen={() => openReview(t.id)} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {reviewing && (
          <ReviewPanel
            topic={reviewing}
            busy={busy}
            canEdit={canEdit}
            onClose={() => setReviewing(null)}
            onApprove={() => handleApprove(reviewing.id)}
            onReject={() => handleReject(reviewing.id)}
          />
        )}
      </div>
    </RoleGate>
  );
}

// ---------------------------------------------------------------------------

function SettingsCard({
  cfg,
  busy,
  onPatch,
  canConfigure,
}: {
  cfg: ContentAutomationDto;
  busy: boolean;
  onPatch: (dto: Parameters<typeof api.updateContentAutomation>[0]) => void;
  canConfigure: boolean;
}) {
  const disabled = busy || !!cfg.blockedReason || !canConfigure;
  return (
    <Card inset className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-text">自动写文章</h3>
          <p className="text-sm text-text-soft">
            {cfg.enabled
              ? `已开启，每周 ${cfg.postsPerWeek} 篇。`
              : "关闭中。开启后每周自动挑选题并成稿。"}
          </p>
        </div>
        <Button
          variant={cfg.enabled ? "secondary" : "primary"}
          disabled={disabled}
          onClick={() => onPatch({ enabled: !cfg.enabled })}
        >
          {cfg.enabled ? "关闭" : "开启"}
        </Button>
      </div>

      {!canConfigure && (
        <p className="text-xs text-text-soft">
          只有管理员能改这里的设置。
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="写好之后"
          hint={
            cfg.mode === "UNATTENDED"
              ? "核验全部通过才自动发；有一处查不到出处就转为等你过目。"
              : "每篇都等你点一下才发。"
          }
        >
          {/* UI 包无 tailwind-merge,className 覆盖基础类会静默失效 → 靠容器控制宽度 */}
          <Select
            value={cfg.mode}
            disabled={disabled}
            onChange={(e) =>
              onPatch({ mode: e.target.value as ContentAutomationDto["mode"] })
            }
          >
            <option value="APPROVAL">等我过目再发</option>
            <option value="UNATTENDED">核验通过就自动发</option>
          </Select>
        </Field>

        <Field label="每周几篇" hint="外贸站靠的是持续稳定，不是刷量。">
          <Select
            value={String(cfg.postsPerWeek)}
            disabled={disabled}
            onChange={(e) => onPatch({ postsPerWeek: Number(e.target.value) })}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} 篇
              </option>
            ))}
          </Select>
        </Field>

        <Field label="文章语言" hint="通常写成你客户看的那门语言。">
          <Input
            defaultValue={cfg.lang}
            disabled={disabled}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v && v !== cfg.lang) onPatch({ lang: v });
            }}
          />
        </Field>

        <Field
          label="自动发布的把关严格度"
          hint="有多少比例的具体说法必须查得到出处才允许自动发。默认 90%，最低只能放到 60%。"
        >
          <Select
            value={String(cfg.minFactCoverage)}
            disabled={disabled}
            onChange={(e) => onPatch({ minFactCoverage: Number(e.target.value) })}
          >
            {[100, 95, 90, 80, 70, 60].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {cfg.mode === "UNATTENDED" && (
        <div className="rounded-xl border border-border bg-surface-2 px-4 py-3">
          <p className="text-sm text-text-soft">
            <strong className="font-medium text-text">无人值守不等于不把关。</strong>
            只要有一句话的数字在你后台查不到出处，这篇就会停下来等你过目，不会自动发出去。
          </p>
        </div>
      )}
    </Card>
  );
}

function TopicRow({ topic, onOpen }: { topic: TopicCandidateDto; onOpen: () => void }) {
  const issues = topic.unverified?.length ?? 0;
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[topic.status]}>{STATUS_LABEL[topic.status]}</Badge>
            {issues > 0 && <Badge tone="danger">{issues} 处查不到出处</Badge>}
            {issues === 0 && topic.factCoverage === 100 && (
              <Badge tone="success">全部有据可查</Badge>
            )}
          </div>
          <div className="font-medium text-text">{topic.title}</div>
          <div className="text-xs text-text-soft">
            来自客户在搜的「{topic.sourceQuery}」（当时排第 {topic.sourcePosition.toFixed(1)} 位，
            被看到 {topic.sourceImpressions} 次）
          </div>
          {topic.lastError && (
            <div className="text-xs text-red-400">{topic.lastError}</div>
          )}
        </div>
        {topic.postId && (
          <Button variant="secondary" size="sm" onClick={onOpen}>
            查看
          </Button>
        )}
      </div>
    </Card>
  );
}

// 审阅面板。核心是把 [[fN]] 渲染成可读的出处角标,让"这句话出自哪里"一眼可见。
function ReviewPanel({
  topic,
  busy,
  canEdit,
  onClose,
  onApprove,
  onReject,
}: {
  topic: TopicReviewDto;
  busy: boolean;
  canEdit: boolean;
  onClose: () => void;
  onApprove: () => void;
  onReject: () => void;
}) {
  const facts = topic.factsUsed ?? [];
  const factById = new Map(facts.map((f) => [f.id, f]));
  const issues = topic.unverified ?? [];
  const clean = topic.status === "PUBLISHED" || topic.status === "REJECTED";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 sm:p-8">
      <Card className="w-full max-w-3xl p-0">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0 space-y-1">
            <h3 className="font-semibold text-text">{topic.title}</h3>
            <p className="text-xs text-text-soft">来自客户在搜的「{topic.sourceQuery}」</p>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose}>
            关闭
          </Button>
        </div>

        <div className="space-y-5 px-5 py-5">
          {/* 核验结论放在正文之前 —— 老板要先知道能不能信,再读内容。 */}
          {issues.length > 0 ? (
            <div className="space-y-2 rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3">
              <div className="flex items-center gap-2">
                <Badge tone="danger">{issues.length} 处需要你确认</Badge>
              </div>
              <p className="text-sm text-text-soft">
                下面这些说法在你的后台资料里查不到出处。属实的话，把对应数据补进产品资料再重写；
                不属实就直接否决。
              </p>
              <ul className="space-y-2 pt-1">
                {issues.map((u, i) => (
                  <li key={i} className="rounded-lg bg-surface-2 px-3 py-2">
                    <div className="text-sm text-text">{u.sentence}</div>
                    <div className="mt-1 text-xs text-red-400">
                      {REASON_LABEL[u.reason]}
                      {u.detail ? `（${u.detail}）` : ""}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3">
              <Badge tone="success">全部有据可查</Badge>
              <p className="mt-2 text-sm text-text-soft">
                文中每一处具体说法都对应到了你后台里的资料，可以直接发。
              </p>
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-sm font-medium text-text">正文（带出处标注）</h4>
            <div className="rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm leading-relaxed text-text">
              <AnnotatedBody body={topic.annotatedBody ?? ""} factById={factById} />
            </div>
          </div>

          {facts.length > 0 && (
            <details className="rounded-xl border border-border px-4 py-3">
              <summary className="cursor-pointer text-sm font-medium text-text">
                它能引用的资料（{facts.length} 条，全部来自你的后台）
              </summary>
              <ul className="mt-3 space-y-1.5">
                {facts.map((f) => (
                  <li key={f.id} className="text-xs text-text-soft">
                    <span className="mr-1.5 rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px]">
                      {f.id}
                    </span>
                    {f.text}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        {!clean && canEdit && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-4">
            <Button variant="secondary" disabled={busy} onClick={onReject}>
              否决
            </Button>
            <Button disabled={busy} onClick={onApprove}>
              {busy ? "发布中…" : "发布到网站"}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

// 把 [[fN]] 渲染成可悬停的出处角标。标记本身不该出现在读者眼前,
// 但在审阅时它就是"凭什么信这句话"的答案,所以这里要显式画出来。
function AnnotatedBody({
  body,
  factById,
}: {
  body: string;
  factById: Map<string, FactRefDto>;
}) {
  if (!body) return <p className="text-text-soft">（还没有正文）</p>;

  return (
    <div className="space-y-3">
      {body.split(/\n{2,}/).map((para, pi) => {
        const parts = para.split(/(\[\[f\d+\]\])/g);
        const heading = /^#{1,6}\s/.test(para);
        return (
          <p key={pi} className={heading ? "font-semibold text-text" : ""}>
            {parts.map((part, i) => {
              const m = part.match(/^\[\[(f\d+)\]\]$/);
              if (!m) return <span key={i}>{heading ? part.replace(/^#{1,6}\s/, "") : part}</span>;
              const fact = factById.get(m[1]);
              return (
                <span
                  key={i}
                  title={fact?.text ?? "出处不存在"}
                  className={`mx-0.5 cursor-help rounded px-1 py-0.5 align-super font-mono text-[10px] ${
                    fact
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-red-500/15 text-red-400"
                  }`}
                >
                  {m[1]}
                </span>
              );
            })}
          </p>
        );
      })}
    </div>
  );
}
