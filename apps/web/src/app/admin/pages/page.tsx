"use client";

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
import { PUBLISH_LABEL, PUBLISH_TONE, PUBLISH_TRANSITIONS } from "@/components/admin/status";
import { BlockEditor } from "@/components/admin/blocks/BlockEditor";
import { RichTextArea } from "@/components/admin/RichTextArea";
import type { BlockNode } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { RevisionHistoryPanel } from "@/components/admin/RevisionHistoryPanel";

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
  // 正在编辑的页面(含 translations),供分语言编辑回填与保存后回写。
  const [editing, setEditing] = useState<PageDto | null>(null);
  const [saving, setSaving] = useState(false);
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
  }

  useEffect(() => {
    load()
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  // 卸载时中断在途流式生成。
  useEffect(() => () => aiContentAbort.current?.abort(), []);

  function openCreate() {
    setDraft(emptyDraft());
    setEditing(null);
    setMode("markdown");
    setEditorOpen(true);
  }
  function openEdit(p: PageDto) {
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
    setEditorOpen(true);
  }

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
        flash("页面已更新");
      } else {
        const c = await api.createPage(dto);
        setPages((ps) => [c, ...ps]);
        flash("页面已创建（草稿）");
      }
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
    setDraft((d) => ({ ...d, content: "" }));
    try {
      const ok = await streamContentInto(
        { kind: "article", brief: draft.title.trim() },
        {
          signal: ac.signal,
          onChunk: (text) => setDraft((d) => ({ ...d, content: text })),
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
    try {
      const u = await api.setPageStatus(p.id, { status, publishAt });
      setPages((ps) => ps.map((x) => (x.id === u.id ? u : x)));
      flash(`状态 → ${PUBLISH_LABEL[status]}`);
      setStatusFor(null);
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="页面管理"
          subtitle="通用页面（关于我们 / 联系方式等），Markdown 编辑、草稿 / 定时 / 发布。"
          actions={<Button onClick={openCreate}>+ 新建页面</Button>}
        />

        {loading ? (
          <Spinner />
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
                    状态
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
        onClose={() => setEditorOpen(false)}
        size={mode === "blocks" ? "full" : "xl"}
        title={draft.id ? "编辑页面" : "新建页面"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditorOpen(false)}>
              取消
            </Button>
            <Button onClick={saveDraft} loading={saving}>
              保存
            </Button>
          </>
        }
      >
        <div className="space-y-4">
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
            await load(); setEditorOpen(false); flash("已恢复为新的工作副本；重新发布后访客才会看到变更");
          }} />}
        </div>
      </Modal>

      {/* status */}
      <PageStatusModal page={statusFor} onClose={() => setStatusFor(null)} onApply={applyStatus} />
    </RoleGate>
  );
}

function PageStatusModal({
  page,
  onClose,
  onApply,
}: {
  page: PageDto | null;
  onClose: () => void;
  onApply: (p: PageDto, status: PublishStatus, publishAt?: string) => void;
}) {
  const [publishAt, setPublishAt] = useState("");
  useEffect(() => setPublishAt(""), [page]);
  if (!page) return null;
  const targets = PUBLISH_TRANSITIONS[page.status];
  return (
    <Modal open={!!page} onClose={onClose} title="变更发布状态" description={page.title}>
      <div className="space-y-4">
        <p className="text-sm text-text-soft">
          当前：<Badge tone={PUBLISH_TONE[page.status]}>{PUBLISH_LABEL[page.status]}</Badge>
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
              onClick={() => onApply(page, t, t === "SCHEDULED" ? new Date(publishAt).toISOString() : undefined)}
            >
              → {PUBLISH_LABEL[t]}
            </Button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
