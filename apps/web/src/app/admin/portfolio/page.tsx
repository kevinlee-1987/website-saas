"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Card,
  Button,
  Badge,
  Modal,
  Field,
  Input,
  Select,
  Textarea,
} from "@site-builder/ui";
import { api, mediaSrc } from "@/lib/api";
import type { PortfolioItemDto, PublishStatus } from "@/lib/api";
import { RevisionHistoryPanel } from "@/components/admin/RevisionHistoryPanel";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { PUBLISH_LABEL, PUBLISH_TONE, PUBLISH_TRANSITIONS } from "@/components/admin/status";
import { CoverImageInput } from "@/components/admin/CoverImageInput";

const PAGE_SIZE = 20;

const EMPTY = {
  title: "",
  slug: "",
  summary: "",
  client: "",
  industry: "",
  location: "",
  year: "",
  scale: "",
  coverImage: "",
  content: "",
  sortOrder: "0",
};

type Draft = typeof EMPTY;

function toDraft(item: PortfolioItemDto): Draft {
  return {
    title: item.title,
    slug: item.slug,
    summary: item.summary ?? "",
    client: item.client ?? "",
    industry: item.industry ?? "",
    location: item.location ?? "",
    year: item.year != null ? String(item.year) : "",
    scale: item.scale ?? "",
    coverImage: item.coverImage ?? "",
    content: item.content ?? "",
    sortOrder: String(item.sortOrder ?? 0),
  };
}

// 标题 → slug 兜底(仅在新建且用户没手填时用)。中文标题产出为空,此时要求手填。
function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);
}

// 案例 / 工程业绩管理。EDITOR+,且站点未启用 portfolio 模块时后端直接 403
// (侧栏也会隐藏入口,这里再兜一层友好提示)。
export default function PortfolioPage() {
  const { toast, flash } = useToast();

  const [items, setItems] = useState<PortfolioItemDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [moduleOff, setModuleOff] = useState(false);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("");
  const [showTrash, setShowTrash] = useState(false);
  const [page, setPage] = useState(0);

  const [editing, setEditing] = useState<PortfolioItemDto | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);

  const load = useCallback(async () => {
    const res = await api.listPortfolio({
      q: q.trim() || undefined,
      status: (status || undefined) as PublishStatus | undefined,
      deleted: showTrash || undefined,
      page: page + 1,
      pageSize: PAGE_SIZE,
    });
    setItems(res.items);
    setTotal(res.total);
  }, [q, status, showTrash, page]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await load();
      } catch (e) {
        const msg = (e as Error).message ?? "";
        // 模块未启用:后端 403「该模块未启用」。给出可操作的指引而不是干瘪的报错。
        if (alive && msg.includes("模块")) setModuleOff(true);
        else if (alive) flash(msg, "err");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [load, flash]);

  function openCreate() {
    setDraft(EMPTY);
    setEditing(null);
    setCreating(true);
  }

  function openEdit(item: PortfolioItemDto) {
    setDraft(toDraft(item));
    setEditing(item);
    setCreating(true);
  }

  function buildPayload() {
    const year = draft.year.trim() ? Number(draft.year) : undefined;
    const sortOrder = draft.sortOrder.trim() ? Number(draft.sortOrder) : 0;
    return {
      title: draft.title.trim(),
      slug: draft.slug.trim() || slugify(draft.title),
      summary: draft.summary.trim() || undefined,
      client: draft.client.trim() || undefined,
      industry: draft.industry.trim() || undefined,
      location: draft.location.trim() || undefined,
      year: Number.isFinite(year) ? year : undefined,
      scale: draft.scale.trim() || undefined,
      coverImage: draft.coverImage.trim() || undefined,
      content: draft.content,
      sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    };
  }

  async function save() {
    const payload = buildPayload();
    if (!payload.title) {
      flash("标题必填", "err");
      return;
    }
    if (!payload.slug) {
      flash("slug 必填(中文标题无法自动生成,请手填英文短横线格式)", "err");
      return;
    }
    setBusy(true);
    try {
      if (editing) await api.updatePortfolioItem(editing.id, payload);
      else await api.createPortfolioItem(payload);
      setCreating(false);
      await load();
      flash(editing ? "已保存" : "已创建");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(item: PortfolioItemDto, next: PublishStatus) {
    setBusy(true);
    try {
      await api.setPortfolioStatus(item.id, { status: next });
      await load();
      flash(`已${PUBLISH_LABEL[next]}`);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: PortfolioItemDto) {
    setBusy(true);
    try {
      await api.deletePortfolioItem(item.id);
      await load();
      flash("已移入回收站");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function restore(item: PortfolioItemDto) {
    setBusy(true);
    try {
      await api.restorePortfolioItem(item.id);
      await load();
      flash("已恢复");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  if (moduleOff) {
    return (
      <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
        <div className="mx-auto max-w-3xl">
          <EmptyState
            title="本站点未启用「案例」模块"
            hint="模块由行业蓝图决定。到「站点 & 主题」套用带案例的蓝图(B2B 定制现货 / 博客·作品集)后即可使用。"
          />
        </div>
      </RoleGate>
    );
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="案例 / 工程业绩"
          subtitle="客户最常问「同行业做过没」。结构化字段(行业/地区/年份/规模)决定前台能不能筛。"
          actions={<Button size="sm" onClick={openCreate}>新建案例</Button>}
        />

        <Card className="flex flex-wrap items-end gap-3 p-4">
          <div className="w-40">
            <Field label="状态">
              <Select
                value={status}
                onChange={(e) => {
                  setPage(0);
                  setStatus(e.target.value);
                }}
              >
                <option value="">全部</option>
                {(["DRAFT", "SCHEDULED", "PUBLISHED", "ARCHIVED"] as PublishStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {PUBLISH_LABEL[s]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="min-w-48 flex-1">
            <Field label="搜索">
              <Input
                placeholder="标题 / 客户 / 行业 / slug"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setPage(0);
                    load().catch((err) => flash((err as Error).message, "err"));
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
              load().catch((e) => flash((e as Error).message, "err"));
            }}
          >
            查询
          </Button>
          <Button
            size="sm"
            variant={showTrash ? "primary" : "secondary"}
            onClick={() => {
              setPage(0);
              setShowTrash((v) => !v);
            }}
          >
            {showTrash ? "回到列表" : "回收站"}
          </Button>
        </Card>

        {loading ? (
          <Spinner />
        ) : items.length === 0 ? (
          <EmptyState
            title={showTrash ? "回收站是空的" : "还没有案例"}
            hint={showTrash ? undefined : "把交付过的项目登记进来,前台可按行业筛选展示。"}
          />
        ) : (
          <Card className="divide-y divide-border">
            {items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center gap-4 p-4">
                {item.coverImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={mediaSrc(item.coverImage)}
                    alt=""
                    loading="lazy"
                    className="h-14 w-20 shrink-0 rounded-lg border border-border object-cover"
                  />
                ) : (
                  <div className="grid h-14 w-20 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-xs text-text-soft">
                    无封面
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-text">{item.title}</span>
                    <Badge tone={PUBLISH_TONE[item.status]}>{PUBLISH_LABEL[item.status]}</Badge>
                    {item.industry && <Badge tone="neutral">{item.industry}</Badge>}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-text-soft">
                    /{item.slug}
                    {item.client ? ` · ${item.client}` : ""}
                    {item.location ? ` · ${item.location}` : ""}
                    {item.year ? ` · ${item.year}` : ""}
                    {item.scale ? ` · ${item.scale}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {showTrash ? (
                    <Button size="sm" loading={busy} onClick={() => restore(item)}>
                      恢复
                    </Button>
                  ) : (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => openEdit(item)}>
                        编辑
                      </Button>
                      {PUBLISH_TRANSITIONS[item.status].map((next) => (
                        <Button
                          key={next}
                          size="sm"
                          variant="secondary"
                          loading={busy}
                          onClick={() => changeStatus(item, next)}
                        >
                          {PUBLISH_LABEL[next]}
                        </Button>
                      ))}
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy}
                        onClick={() => remove(item)}
                      >
                        删除
                      </Button>
                    </>
                  )}
                </div>
              </div>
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

        <Modal
          open={creating}
          onClose={() => setCreating(false)}
          title={editing ? "编辑案例" : "新建案例"}
          description="发布后继续编辑不会改动线上,重新发布才生效。"
          footer={
            <>
              <Button variant="secondary" onClick={() => setCreating(false)}>
                取消
              </Button>
              <Button loading={busy} onClick={save}>
                保存
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <Field label="标题">
              <Input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </Field>
            <Field label="slug(进公开 URL,小写字母/数字/连字符)">
              <Input
                value={draft.slug}
                placeholder={slugify(draft.title) || "例:wastewater-sea"}
                onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
              />
            </Field>
            <Field label="一句话摘要">
              <Textarea
                rows={2}
                value={draft.summary}
                onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="客户(可留空)">
                <Input
                  value={draft.client}
                  onChange={(e) => setDraft({ ...draft, client: e.target.value })}
                />
              </Field>
              <Field label="行业(前台按此筛选)">
                <Input
                  value={draft.industry}
                  onChange={(e) => setDraft({ ...draft, industry: e.target.value })}
                />
              </Field>
              <Field label="国家 / 地区">
                <Input
                  value={draft.location}
                  onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                />
              </Field>
              <Field label="交付年份">
                <Input
                  type="number"
                  value={draft.year}
                  onChange={(e) => setDraft({ ...draft, year: e.target.value })}
                />
              </Field>
              <Field label="规模(如 日处理 15 万吨)">
                <Input
                  value={draft.scale}
                  onChange={(e) => setDraft({ ...draft, scale: e.target.value })}
                />
              </Field>
              <Field label="排序(越大越靠前)">
                <Input
                  type="number"
                  value={draft.sortOrder}
                  onChange={(e) => setDraft({ ...draft, sortOrder: e.target.value })}
                />
              </Field>
            </div>
            <CoverImageInput
              value={draft.coverImage}
              onChange={(url) => setDraft({ ...draft, coverImage: url })}
            />
            <Field label="正文(Markdown)">
              <Textarea
                rows={8}
                value={draft.content}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              />
            </Field>

            {/* 版本历史。案例此前是四类可发布内容里唯一没有时间线的,
                改错了只能手工找回 —— 与页面/产品/文章保持一致。
                新建时还没有 id,自然也没有历史可看。 */}
            {editing && (
              <RevisionHistoryPanel
                type="portfolio"
                entityId={editing.id}
                onRestored={async () => {
                  await load();
                  setEditing(null);
                }}
              />
            )}
          </div>
        </Modal>
      </div>
    </RoleGate>
  );
}
