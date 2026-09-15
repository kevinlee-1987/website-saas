"use client";
import { AiContentDraft } from "@/components/admin/AiContentDraft";
import { useUnsavedEditor } from "@/components/admin/useUnsavedEditor";

import { useEffect, useRef, useState } from "react";
import { Card, Button, Badge, Modal, Field, Input, Textarea } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { PageDto, UpsertPageDto, PublishStatus, SiteDto, PublishedCustomTemplateItem } from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { TranslateControl } from "@/components/admin/TranslateControl";
import { TranslationEditor } from "@/components/admin/TranslationEditor";
import { AiRateHint } from "@/components/admin/AiRateHint";
import { streamContentInto } from "@/lib/ai-stream-content";
import { isMultiLocale } from "@/lib/site/locales";
import { PUBLISH_LABEL, PUBLISH_TONE } from "@/components/admin/status";
import { BlockEditor } from "@/components/admin/blocks/BlockEditor";
import { RichTextArea } from "@/components/admin/RichTextArea";
import type { BlockNode } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { RevisionHistoryPanel } from "@/components/admin/RevisionHistoryPanel";
import Link from "next/link";
import { PageStatusModal } from "@/components/admin/PageStatusModal";

type Draft = UpsertPageDto & { id?: string; status?: PublishStatus; blocks?: BlockNode[] };
type EditMode = "blocks" | "markdown" | "custom";

const emptyDraft = (): Draft => ({ title: "", slug: "", content: "" });

export default function PagesPage() {
  const { toast, flash } = useToast();
  const { role } = useAuth();
  // 自定义 HTML 页(整页仿站/定制)仅 ADMIN+ 可编辑(与后端 ctx.role 拦一致)。
  const canCustom = role === "OWNER" || role === "ADMIN";
  const [pages, setPages] = useState<PageDto[]>([]);
  const [site, setSite] = useState<SiteDto | null>(null);
  const [loading, setLoading] = useState(true);

  const [editorOpen, setEditorOpen] = useState(false);
  const [mode, setMode] = useState<EditMode>("markdown");
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [aiCandidate, setAiCandidate] = useState<string | null>(null);
  const [aiPrevious, setAiPrevious] = useState<string | null>(null);
  const closeEditor = useUnsavedEditor(editorOpen, { draft, mode, aiCandidate }, () => setEditorOpen(false), {
    kind: 'page', onRestore: (copy) => { setDraft(copy.draft); setMode(copy.mode); setAiCandidate(copy.aiCandidate); setAiPrevious(null); },
  });
  // 正在编辑的页面(含 translations),供分语言编辑回填与保存后回写。
  const [editing, setEditing] = useState<PageDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [savedPage, setSavedPage] = useState<PageDto | null>(null);
  const [publishedPage, setPublishedPage] = useState<PageDto | null>(null);
  const [guideMessage, setGuideMessage] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const guideHandled = useRef(false);
  const [statusFor, setStatusFor] = useState<PageDto | null>(null);
  const [aiContentBusy, setAiContentBusy] = useState(false);
  const aiContentAbort = useRef<AbortController | null>(null);
  // 平台已发布的可复用模板(仿站量产):custom 页可绑定一份,内容由平台库统一维护。
  const [templates, setTemplates] = useState<PublishedCustomTemplateItem[]>([]);

  async function load() {
    const [p, s, t] = await Promise.all([
      api.getPages(),
      api.getSite().catch(() => null), // 站点语言配置;失败不阻塞页面列表
      canCustom ? api.getCustomTemplates().catch(() => []) : Promise.resolve([]),
    ]);
    setPages(p);
    setSite(s);
    setTemplates(t);
    setLoadFailed(false);
  }

  useEffect(() => {
    load()
      .catch((e) => { setLoadFailed(true); flash((e as Error).message, "err"); })
      .finally(() => setLoading(false));
  }, [flash]);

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
  function openEdit(p: PageDto) {
    setSavedPage(null);
    setEditing(p);
    setDraft({
      id: p.id,
      status: p.status,
      title: p.title,
      slug: p.slug,
      content: p.content,
      blocks: p.blocks,
      renderMode: p.renderMode,
      customHtml: p.customHtml,
      customCss: p.customCss,
      customTemplateId: p.customTemplateId ?? null,
    });
    // custom 页 → custom 模式;有 blocks → 区块;否则 markdown。
    setMode(p.renderMode === "custom" ? "custom" : p.blocks && p.blocks.length > 0 ? "blocks" : "markdown");
    setAiCandidate(null);
    setAiPrevious(null);
    setEditorOpen(true);
  }

  useEffect(() => {
    if (loading || loadFailed || guideHandled.current) return;
    const guide = new URLSearchParams(window.location.search).get('guide');
    if (guide !== 'home' && guide !== 'publish') return;
    guideHandled.current = true;
    const home = pages.find(p => p.slug === 'home');
    if (!home) { setGuideMessage('尚未找到首页。可以先生成网站草稿，或创建路径为 home 的页面。'); return; }
    if (guide === 'publish') setStatusFor(home); else openEdit(home);
  }, [loading, loadFailed, pages]);

  async function saveDraft() {
    if (!draft.title.trim() || !draft.slug.trim()) {
      flash("标题和 slug 必填", "err");
      return;
    }
    const dto: UpsertPageDto = {
      title: draft.title.trim(),
      slug: draft.slug.trim(),
      content: draft.content,
      // 区块模式:存当前 blocks(可空数组=无区块);其余模式:显式清空 blocks,回退正文/自定义渲染。
      blocks: mode === "blocks" ? draft.blocks ?? [] : [],
      // custom 模式:renderMode=custom + 自定义 HTML/CSS(后端 ADMIN+ 拦 + 消毒);
      // 其余模式显式回落 blocks,避免残留 custom 标记。
      renderMode: mode === "custom" ? "custom" : "blocks",
      ...(mode === "custom"
        ? {
            customHtml: draft.customHtml ?? "",
            customCss: draft.customCss ?? "",
            // 绑定平台模板(id)或解绑回退内联(null)。生效内容由后端读路径解析。
            customTemplateId: draft.customTemplateId ?? null,
          }
        : { customTemplateId: null }),
    };
    setSaving(true);
    try {
      if (draft.id) {
        const u = await api.updatePage(draft.id, dto);
        setPages((ps) => ps.map((p) => (p.id === u.id ? u : p)));
        setEditing(u); // 保留 translations,供分语言编辑继续用
        setSavedPage(u);
        flash("草稿已保存，尚未发布这些修改");
      } else {
        const c = await api.createPage(dto);
        setPages((ps) => [c, ...ps]);
        setSavedPage(c);
        flash("页面已创建（草稿）");
      }
      closeEditor.clear();
      setEditorOpen(false);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setSaving(false);
    }
  }

  // AI: 用标题作 brief 流式生成正文(逐段写入 Markdown 文本框)。
  async function aiGenerateContent() {
    if (!draft.title.trim()) {
      flash("先填写标题再生成正文", "err");
      return;
    }
    const ac = new AbortController();
    aiContentAbort.current = ac;
    setAiContentBusy(true);
    setAiCandidate("");
    try {
      const ok = await streamContentInto(
        { kind: "article", brief: draft.title.trim() },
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

  async function applyStatus(p: PageDto, status: PublishStatus, publishAt?: string) {
    if (publishing) return;
    setPublishing(true);
    try {
      const u = await api.setPageStatus(p.id, { status, publishAt });
      setPages((ps) => ps.map((x) => (x.id === u.id ? u : x)));
      flash(`状态 → ${PUBLISH_LABEL[status]}`);
      setStatusFor(null);
      if (status === 'PUBLISHED') { setPublishedPage(u); setSavedPage(null); }
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <Toast toast={toast} />
        {!editorOpen && closeEditor.notice}
        <PageHeader
          title="页面管理"
          subtitle="先编辑并保存草稿，检查确认后再发布。已发布页面的修改也需要重新发布。"
          actions={<Button onClick={openCreate}>+ 新建页面</Button>}
        />
        {guideMessage && <div role="status" className="rounded-xl border border-border p-5"><p>{guideMessage}</p><Link href="/admin/ai-generate" className="mt-3 inline-flex min-h-11 items-center text-brand">生成网站草稿 →</Link></div>}
        {savedPage && <div role="status" className="rounded-xl border border-brand/30 p-5"><p className="font-medium">「{savedPage.title}」草稿已保存</p><p className="mt-2 text-sm text-text-soft">这次修改还没有对外发布。下一步检查内容，再决定是否发布。</p><Button className="mt-4" onClick={() => setStatusFor(savedPage)}>下一步：发布检查</Button></div>}
        {publishedPage && <div role="status" className="rounded-xl border border-emerald-500/30 p-5"><p className="font-medium">「{publishedPage.title}」已发布</p><p className="mt-2 text-sm text-text-soft">本次只发布这个页面。请继续检查导航中的其他页面，以及访问域名是否已经生效。</p><Link href="/admin/getting-started" className="mt-3 inline-flex min-h-11 items-center text-brand">返回建站清单 →</Link></div>}

        {loading ? (
          <Spinner />
        ) : loadFailed ? (
          <div role="alert" className="space-y-3 p-6">
            <p>页面加载失败，请重试后再继续编辑或发布。</p>
            <Button onClick={() => {
              setLoading(true);
              load().catch((e) => { setLoadFailed(true); flash((e as Error).message, "err"); }).finally(() => setLoading(false));
            }}>重新加载</Button>
          </div>
        ) : pages.length === 0 ? (
          <EmptyState
            title="还没有页面"
            hint="创建关于我们、联系方式等通用页面。"
            action={<Button onClick={openCreate}>+ 新建页面</Button>}
          />
        ) : (
          <Card className="divide-y divide-border">
            {pages.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-text">{p.title}</span>
                    <Badge tone={PUBLISH_TONE[p.status]}>{PUBLISH_LABEL[p.status]}</Badge>
                    {p.status === "PUBLISHED" && p.hasUnpublishedChanges && <Badge tone="warning">有未发布变更</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-text-soft">
                    /{p.slug}
                    {p.status === "PUBLISHED" ? ` · 对外 /site/pages/${p.slug}` : ""}
                    {p.status === "SCHEDULED" && p.publishedAt
                      ? ` · 定于 ${new Date(p.publishedAt).toLocaleString()}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setStatusFor(p)}>
                    发布与状态
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => openEdit(p)}>
                    编辑
                  </Button>
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>

      {/* editor */}
      <Modal
        open={editorOpen}
        onClose={() => { if (closeEditor()) aiContentAbort.current?.abort(); }}
        size={mode === "blocks" ? "full" : "xl"}
        title={draft.id ? "编辑页面" : "新建页面"}
        footer={
          <>
            <Button variant="ghost" onClick={() => { if (closeEditor()) aiContentAbort.current?.abort(); }}>
              取消
            </Button>
            <Button onClick={saveDraft} loading={saving}>
              保存草稿
            </Button>
          </>
        }
      >
        {closeEditor.notice}
        <div className="space-y-4">
          <details className="rounded-lg border border-border bg-surface-2 p-4" open><summary className="cursor-pointer text-sm font-medium">第一次编辑？先完成这三件事</summary><ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-7 text-text-soft"><li>修改首页主标题，让客户一眼知道你做什么。</li><li>在区块编辑中选中图片，替换为适合自己业务的素材。</li><li>检查联系方式与导航，然后点“保存草稿”；保存后再进入发布检查。</li></ol></details>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="标题">
              <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Slug" hint="对外路径 /site/pages/<slug>，仅小写字母/数字/连字符">
              <Input value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} />
            </Field>
          </div>
          {/* 内容模式切换:可视化区块 vs Markdown 正文(二选一,保存对应内容) */}
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-text">内容模式</span>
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
              {canCustom && (
                <button
                  type="button"
                  onClick={() => setMode("custom")}
                  className={`border-l border-border px-3 py-1.5 text-sm ${mode === "custom" ? "bg-brand text-brand-fg" : "bg-surface-2 text-text-soft hover:text-text"}`}
                >
                  自定义 HTML
                </button>
              )}
            </div>
          </div>

          {mode === "custom" ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                整页自定义:HTML/CSS 服务端消毒后整页接管(隐藏平台头/尾),无 JS + 严格 CSP。禁脚本/事件/危险标签。
                嵌真实动态内容用<strong>空 div 占位</strong>:<code>&lt;div data-sb-block=&quot;productGrid&quot; data-sb-props=&#39;{"{"}&quot;limit&quot;:8{"}"}&#39;&gt;&lt;/div&gt;</code>
                (现支持 <code>productGrid</code> / <code>blogList</code>,每页 ≤20 个;表单类待 P1b)。仅 ADMIN+ 可编辑。
              </div>
              <Field label="平台模板(可选)">
                <select
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  value={draft.customTemplateId ?? ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, customTemplateId: e.target.value || null }))
                  }
                >
                  <option value="">不绑定(使用下方内联 HTML/CSS)</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}({t.key}）
                    </option>
                  ))}
                </select>
                {draft.customTemplateId ? (
                  <p className="mt-1 text-xs text-text-soft">
                    已绑定平台模板:此页渲染以模板内容为准,下方内联 HTML/CSS 被忽略(仅作留存)。改模板内容请到平台「自定义模板」库。
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-text-soft">
                    绑定一份平台已发布模板即可复用(仿站量产);不绑定则使用下方本页内联内容。
                  </p>
                )}
              </Field>
              <Field label="自定义 HTML(整页 body)">
                <Textarea
                  rows={14}
                  className="font-mono text-xs"
                  value={draft.customHtml ?? ""}
                  onChange={(e) => setDraft((d) => ({ ...d, customHtml: e.target.value }))}
                  placeholder="<section class=&quot;hero&quot;>…</section>"
                />
              </Field>
              <Field label="自定义 CSS">
                <Textarea
                  rows={10}
                  className="font-mono text-xs"
                  value={draft.customCss ?? ""}
                  onChange={(e) => setDraft((d) => ({ ...d, customCss: e.target.value }))}
                  placeholder=".hero{padding:80px 0}"
                />
              </Field>
            </div>
          ) : mode === "blocks" ? (
            <BlockEditor
              blocks={draft.blocks ?? []}
              onChange={(blocks) => setDraft((d) => ({ ...d, blocks }))}
            />
          ) : (
            <Field label="正文 (Markdown)">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={aiContentBusy}
                    onClick={aiGenerateContent}
                  >
                    AI 生成正文
                  </Button>
                  {aiContentBusy && (
                    <Button type="button" variant="ghost" size="sm" onClick={stopAiContent}>
                      停止
                    </Button>
                  )}
                  <AiRateHint feature="content" />
                </span>
                <TranslateControl
                  value={draft.content ?? ""}
                  onTranslated={(text) => setDraft((d) => ({ ...d, content: text }))}
                  onError={(m) => flash(m, "err")}
                />
              </div>
              <AiContentDraft value={aiCandidate} busy={aiContentBusy} onDiscard={() => setAiCandidate(null)} onAccept={() => { setAiPrevious(draft.content ?? ""); setDraft((d) => ({ ...d, content: aiCandidate ?? "" })); setAiCandidate(null); }} onUndo={aiPrevious === null ? undefined : () => { setDraft((d) => ({ ...d, content: aiPrevious })); setAiPrevious(null); }} />
              <RichTextArea
                rows={12}
                value={draft.content}
                disabled={aiContentBusy}
                onChange={(text) => setDraft({ ...draft, content: text })}
              />
            </Field>
          )}

          {/* 多语言译文: 仅在编辑既有页面 + 站点启用多语言时显示(译文针对 Markdown 正文) */}
          {mode === "markdown" && editing && site && isMultiLocale(site.locales, site.defaultLocale) && (
            <TranslationEditor
              fields={[
                { key: "title", label: "标题" },
                { key: "content", label: "正文 (Markdown)", multiline: true, rows: 8 },
              ]}
              baseValues={{ title: draft.title, content: draft.content ?? "" }}
              defaultLocale={site.defaultLocale}
              locales={site.locales ?? []}
              existingTranslations={editing.translations}
              onSave={async (dto) => {
                const u = await api.setPageTranslations(editing.id, dto);
                setPages((ps) => ps.map((p) => (p.id === u.id ? u : p)));
                setEditing(u);
                return u.translations;
              }}
              onSaved={(m) => flash(m)}
              onError={(m) => flash(m, "err")}
            />
          )}
          {editing && <RevisionHistoryPanel type="page" entityId={editing.id} onRestored={async () => {
            await load(); closeEditor.clear(); setEditorOpen(false); flash("已恢复为新的工作副本；重新发布后访客才会看到变更");
          }} />}
        </div>
      </Modal>

      {/* status */}
      <PageStatusModal page={statusFor} busy={publishing} onClose={() => { if (!publishing) setStatusFor(null); }} onApply={applyStatus} />
    </RoleGate>
  );
}
