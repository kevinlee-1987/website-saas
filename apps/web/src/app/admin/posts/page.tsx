"use client";
import { AiContentDraft } from "@/components/admin/AiContentDraft";
import { useUnsavedEditor } from "@/components/admin/useUnsavedEditor";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, Button, Badge, Modal, Field, Input, Textarea, Select, Tabs } from "@site-builder/ui";
import { api } from "@/lib/api";
import type {
  PostDto,
  UpsertPostDto,
  PostListQuery,
  PostCategoryDto,
  TagDto,
  PublishStatus,
  SiteDto,
} from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { SeoPanel } from "@/components/admin/SeoPanel";
import { TranslateControl } from "@/components/admin/TranslateControl";
import { TranslationEditor } from "@/components/admin/TranslationEditor";
import { AiRateHint } from "@/components/admin/AiRateHint";
import { AiInlineButton } from "@/components/admin/ai/AiInlineButton";
import { aiErrorMessage, notifyAiCreditsChanged } from "@/lib/ai-credits";
import { streamContentInto } from "@/lib/ai-stream-content";
import { isMultiLocale } from "@/lib/site/locales";
import { PUBLISH_LABEL, PUBLISH_TONE, PUBLISH_TRANSITIONS } from "@/components/admin/status";
import { BlockEditor } from "@/components/admin/blocks/BlockEditor";
import { RevisionHistoryPanel } from "@/components/admin/RevisionHistoryPanel";
import { RichTextArea } from "@/components/admin/RichTextArea";
import { CoverImageInput } from "@/components/admin/CoverImageInput";
import type { AiTopicResult, BlockNode } from "@/lib/api";

type Draft = UpsertPostDto & { id?: string; status?: PublishStatus; blocks?: BlockNode[] };
type EditMode = "blocks" | "markdown";

const emptyDraft = (): Draft => ({
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  coverImage: "",
  author: "",
  categoryIds: [],
  tagIds: [],
});

export default function PostsPage() {
  const { toast, flash } = useToast();
  const searchParams = useSearchParams();
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [cats, setCats] = useState<PostCategoryDto[]>([]);
  const [tags, setTags] = useState<TagDto[]>([]);
  const [site, setSite] = useState<SiteDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);

  // 列表筛选/分页(走 listPosts 分页接口)。
  const PAGE_SIZE = 20;
  const [tab, setTab] = useState<"all" | PublishStatus | "trash">("all");
  const [q, setQ] = useState("");
  const [qInput, setQInput] = useState("");
  const [catF, setCatF] = useState("");
  const [sortF, setSortF] = useState<"createdAt" | "title">("createdAt");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [editorOpen, setEditorOpen] = useState(false);
  const [mode, setMode] = useState<EditMode>("markdown");
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [aiCandidate, setAiCandidate] = useState<string | null>(null);
  const [aiPrevious, setAiPrevious] = useState<string | null>(null);
  const closeEditor = useUnsavedEditor(editorOpen, { draft, mode, aiCandidate }, () => setEditorOpen(false), {
    kind: 'post', onRestore: (copy) => { setDraft(copy.draft); setMode(copy.mode); setAiCandidate(copy.aiCandidate); setAiPrevious(null); },
  });
  // 正在编辑的文章(含 translations),供分语言编辑回填与保存后回写。
  const [editing, setEditing] = useState<PostDto | null>(null);
  const [saving, setSaving] = useState(false);

  const [taxOpen, setTaxOpen] = useState(false);
  const [seoFor, setSeoFor] = useState<PostDto | null>(null);
  const [statusFor, setStatusFor] = useState<PostDto | null>(null);
  const [aiContentBusy, setAiContentBusy] = useState(false);
  const aiContentAbort = useRef<AbortController | null>(null);
  const [topicsOpen, setTopicsOpen] = useState(false);

  // 参照数据(分类/标签/站点)只取一次。
  useEffect(() => {
    Promise.all([
      api.getPostCategories(),
      api.getTags(),
      api.getSite().catch(() => null),
    ])
      .then(([c, t, s]) => {
        setCats(c);
        setTags(t);
        setSite(s);
      })
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  // 按筛选/分页拉文章列表。
  const reload = useRef<(() => void) | null>(null);
  reload.current = () => {
    const query: PostListQuery = {
      page,
      pageSize: PAGE_SIZE,
      sort: sortF,
      dir: sortF === "title" ? "asc" : "desc",
    };
    if (tab === "trash") query.deleted = true;
    else if (tab !== "all") query.status = tab;
    if (q.trim()) query.q = q.trim();
    if (catF) query.categoryId = catF;
    setListLoading(true);
    api
      .listPosts(query)
      .then((res) => {
        setPosts(res.items);
        setTotal(res.total);
      })
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setListLoading(false));
  };
  useEffect(() => {
    reload.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q, catF, sortF, page]);
  useEffect(() => {
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q, catF, sortF]);
  useEffect(() => {
    if (searchParams.get("new") === "1") openCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // 卸载时中断在途流式生成。
  useEffect(() => () => aiContentAbort.current?.abort(), []);

  function openCreate() {
    setDraft(emptyDraft());
    setEditing(null);
    setMode("markdown");
    setAiCandidate(null);
    setAiPrevious(null);
    setEditorOpen(true);
  }
  function openEdit(p: PostDto) {
    setEditing(p);
    setDraft({
      id: p.id,
      status: p.status,
      title: p.title,
      slug: p.slug,
      excerpt: p.excerpt ?? "",
      content: p.content,
      coverImage: p.coverImage ?? "",
      author: p.author ?? "",
      blocks: p.blocks,
      categoryIds: [...p.categoryIds],
      tagIds: [...p.tagIds],
    });
    // 有 blocks 的文章默认进区块模式;否则 markdown。
    setMode(p.blocks && p.blocks.length > 0 ? "blocks" : "markdown");
    setAiCandidate(null);
    setAiPrevious(null);
    setEditorOpen(true);
  }

  async function saveDraft() {
    if (!draft.title.trim() || !draft.slug.trim()) {
      flash("标题和 slug 必填", "err");
      return;
    }
    const dto: UpsertPostDto = {
      title: draft.title.trim(),
      slug: draft.slug.trim(),
      excerpt: draft.excerpt?.trim() || undefined,
      content: draft.content,
      coverImage: draft.coverImage?.trim() || undefined,
      author: draft.author?.trim() || undefined,
      // 区块模式:存当前 blocks(优先于正文渲染);Markdown 模式:显式清空 blocks 回退正文。
      blocks: mode === "blocks" ? draft.blocks ?? [] : [],
      categoryIds: draft.categoryIds,
      tagIds: draft.tagIds,
    };
    setSaving(true);
    try {
      if (draft.id) {
        const u = await api.updatePost(draft.id, dto);
        setEditing(u); // 保留 translations,供分语言编辑继续用
        flash("文章已更新");
      } else {
        await api.createPost(dto);
        flash("文章已创建（草稿）");
      }
      closeEditor.clear();
      setEditorOpen(false);
      reload.current?.();
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setSaving(false);
    }
  }

  // AI: 用标题(+摘要)作 brief 流式生成正文(逐段写入文本框)。
  async function aiGenerateContent() {
    if (!draft.title.trim()) {
      flash("先填写标题再生成正文", "err");
      return;
    }
    const brief = [draft.title.trim(), draft.excerpt?.trim()].filter(Boolean).join(" / ");
    const ac = new AbortController();
    aiContentAbort.current = ac;
    setAiContentBusy(true);
    setAiCandidate("");
    try {
      const ok = await streamContentInto(
        { kind: "article", brief },
        {
          signal: ac.signal,
          onChunk: setAiCandidate,
          onError: (m) => flash(m, "err"),
        },
      );
      if (ok && !ac.signal.aborted) flash("AI 正文已生成");
    } finally {
      aiContentAbort.current = null;
      setAiContentBusy(false);
    }
  }

  function stopAiContent() {
    aiContentAbort.current?.abort();
  }

  // AI 选题: pick a topic -> open a fresh draft prefilled with its title.
  function useTopic(title: string) {
    setDraft({ ...emptyDraft(), title });
    setEditing(null);
    setTopicsOpen(false);
    setAiCandidate(null);
    setAiPrevious(null);
    setEditorOpen(true);
  }

  async function applyStatus(p: PostDto, status: PublishStatus, publishAt?: string) {
    try {
      await api.setPostStatus(p.id, { status, publishAt });
      flash(`状态 → ${PUBLISH_LABEL[status]}`);
      setStatusFor(null);
      reload.current?.();
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }

  async function softDelete(p: PostDto) {
    if (!confirm(`将「${p.title}」移入回收站？`)) return;
    try {
      await api.deletePost(p.id);
      flash("已移入回收站");
      reload.current?.();
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }
  async function restore(p: PostDto) {
    try {
      await api.restorePost(p.id);
      flash("已恢复");
      reload.current?.();
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }
  async function purge(p: PostDto) {
    if (!confirm(`彻底删除「${p.title}」？此操作不可恢复。`)) return;
    try {
      await api.purgePost(p.id);
      flash("已彻底删除");
      reload.current?.();
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }

  function toggle(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <Toast toast={toast} />
        {!editorOpen && closeEditor.notice}
        <PageHeader
          title="文章发布"
          subtitle="Markdown 编辑、分类标签、草稿 / 定时 / 发布。"
          actions={
            <>
              <Button variant="secondary" onClick={() => setTopicsOpen(true)}>
                AI 选题
              </Button>
              <Button variant="secondary" onClick={() => setTaxOpen(true)}>
                分类 / 标签
              </Button>
              <Button onClick={openCreate}>+ 新建文章</Button>
            </>
          }
        />

        {loading ? (
          <Spinner />
        ) : (
          <>
            {/* 状态 Tab */}
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { value: "all", label: "全部" },
                { value: "DRAFT", label: "草稿" },
                { value: "PUBLISHED", label: "已发布" },
                { value: "ARCHIVED", label: "已下架" },
                { value: "trash", label: "回收站" },
              ]}
            />

            {/* 搜索 + 分类筛选 + 排序 */}
            <div className="flex flex-wrap items-center gap-2">
              <form
                className="flex items-center gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  setQ(qInput);
                }}
              >
                <Input
                  className="w-48"
                  placeholder="搜索标题 / 网址后缀"
                  value={qInput}
                  onChange={(e) => setQInput(e.target.value)}
                />
                <Button type="submit" variant="secondary" size="sm">
                  搜索
                </Button>
                {q && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setQ("");
                      setQInput("");
                    }}
                  >
                    清除
                  </Button>
                )}
              </form>
              {/* 定宽容器包裹紧凑成行(Select 基础类为 w-full,否则各占整行) */}
              <div className="w-36">
                <Select value={catF} onChange={(e) => setCatF(e.target.value)}>
                  <option value="">全部分类</option>
                  {cats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-32">
                <Select value={sortF} onChange={(e) => setSortF(e.target.value as "createdAt" | "title")}>
                  <option value="createdAt">最新创建</option>
                  <option value="title">标题 A→Z</option>
                </Select>
              </div>
            </div>

            {listLoading ? (
              <Spinner />
            ) : posts.length === 0 ? (
              <EmptyState
                title={tab === "trash" ? "回收站为空" : "没有匹配的文章"}
                hint={tab === "trash" ? "被移入回收站的文章会显示在这里。" : "调整筛选条件，或写一篇新文章。"}
                action={tab === "trash" ? undefined : <Button onClick={openCreate}>+ 新建文章</Button>}
              />
            ) : (
              <Card className="divide-y divide-border">
                {posts.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center gap-4 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-text">{p.title}</span>
                        {tab !== "trash" && (
                          <><Badge tone={PUBLISH_TONE[p.status]}>{PUBLISH_LABEL[p.status]}</Badge>
                          {p.status === "PUBLISHED" && p.hasUnpublishedChanges && <Badge tone="warning">有未发布变更</Badge>}</>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-text-soft">
                        /{p.slug} · {p.categoryIds.length} 分类 · {p.tagIds.length} 标签
                        {p.status === "SCHEDULED" && p.publishedAt
                          ? ` · 定于 ${new Date(p.publishedAt).toLocaleString()}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {tab === "trash" ? (
                        <>
                          <Button size="sm" variant="secondary" onClick={() => restore(p)}>
                            恢复
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => purge(p)}>
                            彻底删除
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => setSeoFor(p)}>
                            SEO
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => setStatusFor(p)}>
                            状态
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => openEdit(p)}>
                            编辑
                          </Button>
                          <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-400" onClick={() => softDelete(p)}>
                            删除
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </Card>
            )}

            {/* 分页 */}
            {total > PAGE_SIZE && (
              <div className="flex items-center justify-between text-sm text-text-soft">
                <span>
                  共 {total} 篇 · 第 {page}/{Math.ceil(total / PAGE_SIZE)} 页
                </span>
                <span className="flex gap-2">
                  <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>
                    上一页
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page >= Math.ceil(total / PAGE_SIZE)}
                    onClick={() => setPage((n) => n + 1)}
                  >
                    下一页
                  </Button>
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* editor */}
      <Modal
        open={editorOpen}
        onClose={() => { if (closeEditor()) aiContentAbort.current?.abort(); }}
        size={mode === "blocks" ? "full" : "xl"}
        title={draft.id ? "编辑文章" : "新建文章"}
        footer={
          <>
            <Button variant="ghost" onClick={() => { if (closeEditor()) aiContentAbort.current?.abort(); }}>
              取消
            </Button>
            <Button onClick={saveDraft} loading={saving}>
              保存
            </Button>
          </>
        }
      >
        {closeEditor.notice}
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="标题">
              <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Slug">
              <Input value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} />
            </Field>
          </div>
          <Field label="摘要">
            <Textarea rows={2} value={draft.excerpt} onChange={(e) => setDraft({ ...draft, excerpt: e.target.value })} />
          </Field>
          <Field label="作者" hint="详情页标题下显示「作者 · 日期」；留空则只显示日期">
            <Input
              placeholder="如：编辑部 / 张三"
              value={draft.author ?? ""}
              onChange={(e) => setDraft({ ...draft, author: e.target.value })}
            />
          </Field>

          {/* 分类 / 标签:置于正文之前(标题/作者/封面之后),先归类再写正文。 */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="分类">
              <div className="flex flex-wrap gap-2">
                {cats.map((c) => {
                  const on = draft.categoryIds?.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setDraft({ ...draft, categoryIds: toggle(draft.categoryIds ?? [], c.id) })}
                      className={
                        "rounded-full border px-3 py-1 text-xs transition-colors " +
                        (on ? "border-brand bg-brand/15 text-brand" : "border-border bg-surface-2 text-text-soft")
                      }
                    >
                      {c.name}
                    </button>
                  );
                })}
                {cats.length === 0 && <span className="text-xs text-text-soft">先去「分类 / 标签」添加</span>}
              </div>
            </Field>
            <Field label="标签">
              <div className="flex flex-wrap gap-2">
                {tags.map((t) => {
                  const on = draft.tagIds?.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDraft({ ...draft, tagIds: toggle(draft.tagIds ?? [], t.id) })}
                      className={
                        "rounded-full border px-3 py-1 text-xs transition-colors " +
                        (on ? "border-brand bg-brand/15 text-brand" : "border-border bg-surface-2 text-text-soft")
                      }
                    >
                      {t.name}
                    </button>
                  );
                })}
                {tags.length === 0 && <span className="text-xs text-text-soft">先去「分类 / 标签」添加</span>}
              </div>
            </Field>
          </div>

          <Field label="封面图" hint="列表缩略 / 详情头图 / 社交分享图；本地上传或媒体库选择">
            <CoverImageInput
              value={draft.coverImage ?? ""}
              onChange={(url) => setDraft((d) => ({ ...d, coverImage: url }))}
            />
          </Field>

          {/* 正文模式切换:可视化区块 vs Markdown(二选一,保存对应内容) */}
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-text">正文模式</span>
            <div className="inline-flex overflow-hidden rounded-lg border border-border">
              <button
                type="button"
                onClick={() => setMode("blocks")}
                className={`px-3 py-1.5 text-sm ${mode === "blocks" ? "bg-brand text-brand-fg" : "bg-surface-2 text-text-soft hover:text-text"}`}
              >
                可视化区块
              </button>
              <button
                type="button"
                onClick={() => setMode("markdown")}
                className={`px-3 py-1.5 text-sm ${mode === "markdown" ? "bg-brand text-brand-fg" : "bg-surface-2 text-text-soft hover:text-text"}`}
              >
                Markdown
              </button>
            </div>
          </div>

          {mode === "blocks" ? (
            <BlockEditor
              blocks={draft.blocks ?? []}
              onChange={(blocks) => setDraft((d) => ({ ...d, blocks }))}
            />
          ) : (
            <Field label="正文 (Markdown)">
              {/* AI 工具组(按创作流程):① 生成正文 → ② 翻译。SEO 在列表「SEO」入口、选题在顶部。 */}
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-surface-2/50 px-3 py-2">
                <span className="text-xs font-medium text-text-soft">AI</span>
                <AiInlineButton
                  label="生成正文"
                  feature="content"
                  busy={aiContentBusy}
                  onTrigger={aiGenerateContent}
                  onStop={stopAiContent}
                />
                <TranslateControl
                  value={draft.content ?? ""}
                  onTranslated={(text) => setDraft((d) => ({ ...d, content: text }))}
                  onError={(m) => flash(m, "err")}
                />
              </div>
              <AiContentDraft value={aiCandidate} busy={aiContentBusy} onDiscard={() => setAiCandidate(null)} onAccept={() => { setAiPrevious(draft.content ?? ""); setDraft((d) => ({ ...d, content: aiCandidate ?? "" })); setAiCandidate(null); }} onUndo={aiPrevious === null ? undefined : () => { setDraft((d) => ({ ...d, content: aiPrevious })); setAiPrevious(null); }} />
              <RichTextArea
                rows={10}
                value={draft.content}
                disabled={aiContentBusy}
                onChange={(text) => setDraft({ ...draft, content: text })}
              />
            </Field>
          )}

          {/* 多语言译文: 仅在编辑既有文章 + 站点启用多语言时显示 */}
          {editing && site && isMultiLocale(site.locales, site.defaultLocale) && (
            <TranslationEditor
              fields={[
                { key: "title", label: "标题" },
                { key: "excerpt", label: "摘要", multiline: true, rows: 2 },
                { key: "content", label: "正文 (Markdown)", multiline: true, rows: 8 },
              ]}
              baseValues={{
                title: draft.title,
                excerpt: draft.excerpt ?? "",
                content: draft.content ?? "",
              }}
              defaultLocale={site.defaultLocale}
              locales={site.locales ?? []}
              existingTranslations={editing.translations}
              onSave={async (dto) => {
                const u = await api.setPostTranslations(editing.id, dto);
                setPosts((ps) => ps.map((p) => (p.id === u.id ? u : p)));
                setEditing(u);
                return u.translations;
              }}
              onSaved={(m) => flash(m)}
              onError={(m) => flash(m, "err")}
            />
          )}
          {editing && <RevisionHistoryPanel type="post" entityId={editing.id} onRestored={() => {
            reload.current?.(); closeEditor.clear(); setEditorOpen(false); flash("已恢复为新的工作副本；重新发布后访客才会看到变更");
          }} />}
        </div>
      </Modal>

      {/* status */}
      <PostStatusModal post={statusFor} onClose={() => setStatusFor(null)} onApply={applyStatus} />

      {/* taxonomy */}
      <TaxonomyModal
        open={taxOpen}
        onClose={() => setTaxOpen(false)}
        cats={cats}
        tags={tags}
        onCat={(c) => setCats((cs) => [...cs, c])}
        onTag={(t) => setTags((ts) => [...ts, t])}
        onError={(m) => flash(m, "err")}
      />

      {/* seo */}
      <Modal open={!!seoFor} onClose={() => setSeoFor(null)} size="lg" title="文章 SEO 配置" description={seoFor?.title}>
        {seoFor && (
          <SeoPanel
            target="post"
            targetId={seoFor.id}
            targetLabel={seoFor.title}
            seoTitle={seoFor.title}
            seoContent={seoFor.content}
            onSaved={() => {
              flash("SEO 已保存");
              setSeoFor(null);
            }}
            onError={(m) => flash(m, "err")}
          />
        )}
      </Modal>

      {/* AI 选题 */}
      <TopicsModal
        open={topicsOpen}
        onClose={() => setTopicsOpen(false)}
        onPick={useTopic}
        onError={(m) => flash(m, "err")}
      />
    </RoleGate>
  );
}

function TopicsModal({
  open,
  onClose,
  onPick,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (title: string) => void;
  onError: (m: string) => void;
}) {
  const [industry, setIndustry] = useState("");
  const [busy, setBusy] = useState(false);
  const [topics, setTopics] = useState<AiTopicResult["topics"]>([]);

  async function generate() {
    if (!industry.trim()) {
      onError("请填写行业 / 方向");
      return;
    }
    setBusy(true);
    try {
      const res = await api.aiTopics({ industry: industry.trim(), count: 6 });
      setTopics(res.topics);
      notifyAiCreditsChanged();
    } catch (e) {
      onError(aiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="AI 文章选题"
      description="输入行业方向，AI 给出可写的选题；点击一条直接新建文章。"
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          <Input
            placeholder="如：外贸 OEM 服装"
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
          />
          <Button onClick={generate} loading={busy}>
            生成选题
          </Button>
          <AiRateHint feature="topic" className="self-center whitespace-nowrap" />
        </div>
        <div className="space-y-2">
          {topics.map((t, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onPick(t.title)}
              className="w-full rounded-xl border border-border bg-surface-2 p-3 text-left transition-colors hover:border-brand"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-text">{t.title}</span>
                <Badge tone="brand">{t.score}</Badge>
              </div>
              <p className="mt-0.5 text-xs text-text-soft">{t.angle}</p>
            </button>
          ))}
          {topics.length === 0 && (
            <p className="text-sm text-text-soft">还没有选题，先输入行业生成。</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

function PostStatusModal({
  post,
  onClose,
  onApply,
}: {
  post: PostDto | null;
  onClose: () => void;
  onApply: (p: PostDto, status: PublishStatus, publishAt?: string) => void;
}) {
  const [publishAt, setPublishAt] = useState("");
  useEffect(() => setPublishAt(""), [post]);
  if (!post) return null;
  const targets = PUBLISH_TRANSITIONS[post.status];
  return (
    <Modal open={!!post} onClose={onClose} title="变更发布状态" description={post.title}>
      <div className="space-y-4">
        <p className="text-sm text-text-soft">
          当前：<Badge tone={PUBLISH_TONE[post.status]}>{PUBLISH_LABEL[post.status]}</Badge>
        </p>
        {targets.includes("SCHEDULED") && (
          <Field label="定时发布时间" hint="切到「定时」时必填">
            <Input type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
          </Field>
        )}
        <div className="flex flex-wrap gap-2">
          {targets.map((t) => (
            <Button
              key={t}
              size="sm"
              variant={t === "ARCHIVED" ? "danger" : "primary"}
              disabled={t === "SCHEDULED" && !publishAt}
              onClick={() => onApply(post, t, t === "SCHEDULED" ? new Date(publishAt).toISOString() : undefined)}
            >
              {t === "PUBLISHED" && post.status === "PUBLISHED" ? "重新发布" : `→ ${PUBLISH_LABEL[t]}`}
            </Button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

function TaxonomyModal({
  open,
  onClose,
  cats,
  tags,
  onCat,
  onTag,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  cats: PostCategoryDto[];
  tags: TagDto[];
  onCat: (c: PostCategoryDto) => void;
  onTag: (t: TagDto) => void;
  onError: (m: string) => void;
}) {
  const [cName, setCName] = useState("");
  const [cSlug, setCSlug] = useState("");
  const [tName, setTName] = useState("");
  const [tSlug, setTSlug] = useState("");
  const [busy, setBusy] = useState(false);

  async function addCat() {
    if (!cName.trim() || !cSlug.trim()) return onError("分类名称与 slug 必填");
    setBusy(true);
    try {
      onCat(await api.createPostCategory({ name: cName.trim(), slug: cSlug.trim() }));
      setCName("");
      setCSlug("");
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function addTag() {
    if (!tName.trim() || !tSlug.trim()) return onError("标签名称与 slug 必填");
    setBusy(true);
    try {
      onTag(await api.createTag({ name: tName.trim(), slug: tSlug.trim() }));
      setTName("");
      setTSlug("");
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="分类与标签" size="lg">
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-3">
          <p className="text-sm font-medium text-text">分类</p>
          <div className="space-y-1">
            {cats.map((c) => (
              <div key={c.id} className="flex justify-between rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm">
                <span className="text-text">{c.name}</span>
                <span className="font-mono text-xs text-text-soft">/{c.slug}</span>
              </div>
            ))}
          </div>
          <Input placeholder="名称" value={cName} onChange={(e) => setCName(e.target.value)} />
          <Input placeholder="slug" value={cSlug} onChange={(e) => setCSlug(e.target.value)} />
          <Button size="sm" onClick={addCat} loading={busy}>
            添加分类
          </Button>
        </div>
        <div className="space-y-3">
          <p className="text-sm font-medium text-text">标签</p>
          <div className="space-y-1">
            {tags.map((t) => (
              <div key={t.id} className="flex justify-between rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm">
                <span className="text-text">{t.name}</span>
                <span className="font-mono text-xs text-text-soft">/{t.slug}</span>
              </div>
            ))}
          </div>
          <Input placeholder="名称" value={tName} onChange={(e) => setTName(e.target.value)} />
          <Input placeholder="slug" value={tSlug} onChange={(e) => setTSlug(e.target.value)} />
          <Button size="sm" onClick={addTag} loading={busy}>
            添加标签
          </Button>
        </div>
      </div>
    </Modal>
  );
}
