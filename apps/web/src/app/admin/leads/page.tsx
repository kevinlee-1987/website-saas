"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Card,
  Button,
  Badge,
  Drawer,
  Modal,
  Field,
  Input,
  Select,
  Textarea,
} from "@site-builder/ui";
import { api, LEAD_STAGES } from "@/lib/api";
import type {
  LeadDto,
  LeadDetailDto,
  LeadStage,
  LeadSource,
  LeadFunnelReport,
  MemberDto,
} from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import {
  LEAD_STAGE_LABEL,
  LEAD_STAGE_TONE,
  LEAD_SOURCE_LABEL,
  LEAD_ACTIVITY_LABEL,
} from "@/components/admin/status";

const PAGE_SIZE = 20;

const SOURCES: LeadSource[] = ["FORM", "QUOTE", "MANUAL"];

function pct(n: number): string {
  return `${Math.round(n * 1000) / 10}%`;
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// 线索工作台:漏斗概览 + 筛选列表 + 详情抽屉(阶段推进 / 负责人 / 备注 / 操作记录)。
// 权限与后端一致:ADMIN+(线索含买家 PII)。
export default function LeadsPage() {
  const { toast, flash } = useToast();

  const [items, setItems] = useState<LeadDto[]>([]);
  const [total, setTotal] = useState(0);
  const [funnel, setFunnel] = useState<LeadFunnelReport | null>(null);
  const [members, setMembers] = useState<MemberDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // 筛选
  const [stage, setStage] = useState<string>("");
  const [source, setSource] = useState<string>("");
  const [owner, setOwner] = useState<string>("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);

  // 详情 / 新建
  const [detail, setDetail] = useState<LeadDetailDto | null>(null);
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ buyerName: "", buyerEmail: "", buyerCompany: "", note: "" });

  const loadList = useCallback(async () => {
    const res = await api.listLeads({
      stage: (stage || undefined) as LeadStage | undefined,
      source: (source || undefined) as LeadSource | undefined,
      ownerUserId: owner || undefined,
      q: q.trim() || undefined,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    });
    setItems(res.items);
    setTotal(res.total);
  }, [stage, source, owner, q, page]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [, report] = await Promise.all([loadList(), api.getLeadFunnel()]);
        if (alive) setFunnel(report);
      } catch (e) {
        if (alive) flash((e as Error).message, "err");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadList, flash]);

  // 负责人下拉需要成员名单;OWNER 之外的角色可能无权取,失败时静默降级为不可选。
  useEffect(() => {
    api
      .listMembers()
      .then(setMembers)
      .catch(() => setMembers([]));
  }, []);

  async function refresh() {
    await Promise.all([loadList(), api.getLeadFunnel().then(setFunnel)]);
  }

  async function openDetail(id: string) {
    try {
      setDetail(await api.getLead(id));
      setNote("");
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }

  async function patch(id: string, body: Parameters<typeof api.updateLead>[1]) {
    setBusy(true);
    try {
      setDetail(await api.updateLead(id, body));
      await refresh();
      flash("已更新");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function submitNote(id: string) {
    if (!note.trim()) return;
    setBusy(true);
    try {
      setDetail(await api.addLeadNote(id, { body: note.trim() }));
      setNote("");
      await refresh();
      flash("已记录");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function createLead() {
    if (!draft.buyerName.trim() || !draft.buyerEmail.trim()) {
      flash("买家名称与邮箱必填", "err");
      return;
    }
    setBusy(true);
    try {
      await api.createLead({
        buyerName: draft.buyerName.trim(),
        buyerEmail: draft.buyerEmail.trim(),
        buyerCompany: draft.buyerCompany.trim() || undefined,
        note: draft.note.trim() || undefined,
      });
      setCreating(false);
      setDraft({ buyerName: "", buyerEmail: "", buyerCompany: "", note: "" });
      await refresh();
      flash("已建线索");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  const maxReached = funnel?.stages.reduce((m, s) => Math.max(m, s.reached), 0) ?? 0;

  return (
    <RoleGate minRoles={["OWNER", "ADMIN"]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="线索"
          subtitle="表单询盘与询价单自动汇入，分配负责人、推进阶段、留跟进记录。"
          actions={<Button size="sm" onClick={() => setCreating(true)}>手工建线索</Button>}
        />

        {loading ? (
          <Spinner />
        ) : (
          <>
            {/* 漏斗概览 */}
            {funnel && (
              <Card className="space-y-4 p-4">
                <div className="flex flex-wrap gap-6">
                  <Stat label="近 90 天线索" value={String(funnel.total)} />
                  <Stat label="赢单" value={String(funnel.won)} />
                  <Stat label="赢单率" value={pct(funnel.winRate)} />
                  <Stat label="进行中" value={String(funnel.open)} />
                  <Stat
                    label="成交金额"
                    value={funnel.wonValue ? funnel.wonValue.toLocaleString("zh-CN") : "—"}
                  />
                  <Stat
                    label="平均成交周期"
                    value={
                      funnel.avgHoursToClose !== undefined
                        ? `${Math.round(funnel.avgHoursToClose / 24)} 天`
                        : "—"
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  {funnel.stages.map((s) => (
                    <div key={s.stage} className="flex items-center gap-3">
                      <span className="w-24 shrink-0 text-xs text-text-soft">
                        {LEAD_STAGE_LABEL[s.stage]}
                      </span>
                      <div className="h-5 flex-1 overflow-hidden rounded-md bg-surface-2">
                        <div
                          className="h-full rounded-md bg-brand/70"
                          style={{
                            width: maxReached ? `${(s.reached / maxReached) * 100}%` : "0%",
                          }}
                        />
                      </div>
                      <span className="w-32 shrink-0 text-right text-xs tabular-nums text-text-soft">
                        到达 {s.reached}（{pct(s.reachedRate)}）· 现 {s.current}
                      </span>
                    </div>
                  ))}
                </div>

                {funnel.byOwner.length > 0 && (
                  <p className="text-xs text-text-soft">
                    负责人赢单率：
                    {funnel.byOwner
                      .map((o) => `${o.label} ${o.won}/${o.total}（${pct(o.winRate)}）`)
                      .join("　")}
                  </p>
                )}
              </Card>
            )}

            {/* 筛选 */}
            <Card className="flex flex-wrap items-end gap-3 p-4">
              <div className="w-36">
                <Field label="阶段">
                  <Select
                    value={stage}
                    onChange={(e) => {
                      setPage(0);
                      setStage(e.target.value);
                    }}
                  >
                    <option value="">全部</option>
                    {LEAD_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {LEAD_STAGE_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="w-36">
                <Field label="来源">
                  <Select
                    value={source}
                    onChange={(e) => {
                      setPage(0);
                      setSource(e.target.value);
                    }}
                  >
                    <option value="">全部</option>
                    {SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {LEAD_SOURCE_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="w-44">
                <Field label="负责人">
                  <Select
                    value={owner}
                    onChange={(e) => {
                      setPage(0);
                      setOwner(e.target.value);
                    }}
                  >
                    <option value="">全部</option>
                    <option value="unassigned">未分配</option>
                    {members.map((m) => (
                      <option key={m.membershipId} value={m.userId}>
                        {m.name ?? m.email}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="min-w-48 flex-1">
                <Field label="搜索">
                  <Input
                    placeholder="买家 / 邮箱 / 公司"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        setPage(0);
                        loadList().catch((err) => flash((err as Error).message, "err"));
                      }
                    }}
                  />
                </Field>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setPage(0);
                  loadList().catch((e) => flash((e as Error).message, "err"));
                }}
              >
                查询
              </Button>
            </Card>

            {/* 列表 */}
            {items.length === 0 ? (
              <EmptyState
                title="暂无线索"
                hint="公开表单提交与询价单会自动汇入这里。"
              />
            ) : (
              <Card className="divide-y divide-border">
                {items.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => openDetail(l.id)}
                    className="flex w-full flex-wrap items-center gap-4 p-4 text-left transition-colors hover:bg-surface-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-text">{l.buyerName}</span>
                        <Badge tone={LEAD_STAGE_TONE[l.stage]}>
                          {LEAD_STAGE_LABEL[l.stage]}
                        </Badge>
                        <Badge tone="neutral">{LEAD_SOURCE_LABEL[l.source]}</Badge>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-text-soft">
                        {l.buyerEmail || "（无邮箱）"}
                        {l.buyerCompany ? ` · ${l.buyerCompany}` : ""}
                        {l.value !== undefined ? ` · ${l.currency} ${l.value.toLocaleString("zh-CN")}` : ""}
                      </p>
                    </div>
                    <div className="text-right text-xs text-text-soft">
                      <div>{l.owner ? (l.owner.name ?? l.owner.email) : "未分配"}</div>
                      <div>{shortDate(l.lastActivityAt)}</div>
                    </div>
                  </button>
                ))}
              </Card>
            )}

            {total > PAGE_SIZE && (
              <div className="flex items-center justify-between text-xs text-text-soft">
                <span>
                  共 {total} 条 · 第 {page + 1} / {Math.ceil(total / PAGE_SIZE)} 页
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    上一页
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={(page + 1) * PAGE_SIZE >= total}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    下一页
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        {/* 详情抽屉 */}
        <Drawer
          open={!!detail}
          onClose={() => setDetail(null)}
          size="lg"
          title={detail?.buyerName}
          description={
            detail
              ? `${LEAD_SOURCE_LABEL[detail.source]} · ${detail.buyerEmail || "无邮箱"}`
              : undefined
          }
        >
          {detail && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="阶段">
                  <Select
                    value={detail.stage}
                    disabled={busy}
                    onChange={(e) => patch(detail.id, { stage: e.target.value as LeadStage })}
                  >
                    {LEAD_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {LEAD_STAGE_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="负责人">
                  <Select
                    value={detail.owner?.userId ?? ""}
                    disabled={busy}
                    onChange={(e) =>
                      patch(detail.id, { ownerUserId: e.target.value || null })
                    }
                  >
                    <option value="">未分配</option>
                    {members.map((m) => (
                      <option key={m.membershipId} value={m.userId}>
                        {m.name ?? m.email}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <Row label="公司" value={detail.buyerCompany} />
                <Row label="电话" value={detail.buyerPhone} />
                <Row
                  label="金额"
                  value={
                    detail.value !== undefined
                      ? `${detail.currency} ${detail.value.toLocaleString("zh-CN")}`
                      : undefined
                  }
                />
                <Row label="创建" value={shortDate(detail.createdAt)} />
                <Row
                  label="关闭"
                  value={detail.closedAt ? shortDate(detail.closedAt) : undefined}
                />
                <Row label="丢单原因" value={detail.lostReason} />
                {detail.quoteId && <Row label="来源询价单" value={detail.quoteId} />}
              </dl>

              <div className="space-y-2">
                <Textarea
                  rows={3}
                  placeholder="记一条跟进(电话/邮件/寄样进展)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <Button
                  size="sm"
                  loading={busy}
                  disabled={!note.trim()}
                  onClick={() => submitNote(detail.id)}
                >
                  添加跟进记录
                </Button>
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-text-soft">操作记录</h4>
                <ol className="space-y-2 border-l border-border pl-4">
                  {detail.activities.map((a) => (
                    <li key={a.id} className="relative text-sm">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brand/70" />
                      <div className="flex flex-wrap items-center gap-2 text-xs text-text-soft">
                        <span>{LEAD_ACTIVITY_LABEL[a.type]}</span>
                        <span>{shortDate(a.createdAt)}</span>
                        <span>{a.actor ? (a.actor.name ?? a.actor.email) : "系统"}</span>
                      </div>
                      <p className="text-text">
                        {a.type === "STAGE_CHANGE"
                          ? `${a.fromStage ? LEAD_STAGE_LABEL[a.fromStage] : "—"} → ${
                              a.toStage ? LEAD_STAGE_LABEL[a.toStage] : "—"
                            }${a.body ? `（${a.body}）` : ""}`
                          : (a.body ?? "—")}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </Drawer>

        {/* 手工建线索 */}
        <Modal
          open={creating}
          onClose={() => setCreating(false)}
          title="手工建线索"
          description="线下来源(展会/电话/转介绍)也纳入同一条漏斗。"
          footer={
            <>
              <Button variant="secondary" onClick={() => setCreating(false)}>
                取消
              </Button>
              <Button loading={busy} onClick={createLead}>
                创建
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <Field label="买家名称">
              <Input
                value={draft.buyerName}
                onChange={(e) => setDraft({ ...draft, buyerName: e.target.value })}
              />
            </Field>
            <Field label="邮箱">
              <Input
                type="email"
                value={draft.buyerEmail}
                onChange={(e) => setDraft({ ...draft, buyerEmail: e.target.value })}
              />
            </Field>
            <Field label="公司(可选)">
              <Input
                value={draft.buyerCompany}
                onChange={(e) => setDraft({ ...draft, buyerCompany: e.target.value })}
              />
            </Field>
            <Field label="备注(可选)">
              <Textarea
                rows={2}
                value={draft.note}
                onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              />
            </Field>
          </div>
        </Modal>
      </div>
    </RoleGate>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-text-soft">{label}</div>
      <div className="text-lg font-semibold tabular-nums text-text">{value}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 text-text-soft">{label}</dt>
      <dd className="min-w-0 break-all text-text">{value}</dd>
    </div>
  );
}
