"use client";

import { useEffect, useState } from "react";
import { Card, Button, Badge, Modal, Field, Input, Textarea } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { CustomTemplateDto, UpsertCustomTemplateDto } from "@/lib/api";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

type Draft = UpsertCustomTemplateDto & { id?: string };

const emptyDraft = (): Draft => ({ key: "", name: "", customHtml: "", customCss: "" });
const KEY_RE = /^[a-z0-9-]{1,80}$/;

export default function PlatformCustomTemplatesPage() {
  const [templates, setTemplates] = useState<CustomTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const { toast, flash } = useToast();

  async function load() {
    setError(null);
    try {
      setTemplates(await api.getPlatformCustomTemplates());
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载模板失败");
    }
  }

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, []);

  function openCreate() {
    setDraft(emptyDraft());
    setEditorOpen(true);
  }
  function openEdit(t: CustomTemplateDto) {
    setDraft({ id: t.id, key: t.key, name: t.name, customHtml: t.customHtml, customCss: t.customCss });
    setEditorOpen(true);
  }

  async function saveDraft() {
    if (!KEY_RE.test(draft.key)) {
      flash("key 仅允许小写字母、数字、连字符(≤80)", "err");
      return;
    }
    if (!draft.name.trim()) {
      flash("名称必填", "err");
      return;
    }
    const dto: UpsertCustomTemplateDto = {
      key: draft.key.trim(),
      name: draft.name.trim(),
      customHtml: draft.customHtml ?? "",
      customCss: draft.customCss ?? "",
    };
    setSaving(true);
    try {
      if (draft.id) {
        const u = await api.updatePlatformCustomTemplate(draft.id, dto);
        setTemplates((ts) => ts.map((t) => (t.id === u.id ? u : t)));
        flash("模板已更新");
      } else {
        const c = await api.createPlatformCustomTemplate(dto);
        setTemplates((ts) => [c, ...ts]);
        flash("模板已创建（未发布）");
      }
      setEditorOpen(false);
    } catch (err) {
      flash(err instanceof Error ? err.message : "保存失败", "err");
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(t: CustomTemplateDto) {
    const next = !t.isPublished;
    setBusyId(t.id);
    try {
      const u = await api.setPlatformCustomTemplatePublish(t.id, { isPublished: next });
      setTemplates((ts) => ts.map((x) => (x.id === t.id ? u : x)));
      flash(next ? "模板已发布" : "模板已下架");
    } catch (err) {
      flash(err instanceof Error ? err.message : "操作失败", "err");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(t: CustomTemplateDto) {
    // eslint-disable-next-line no-alert
    if (!window.confirm(`删除模板「${t.name}」？引用它的页面将自动解绑、回退各自内联内容。`)) return;
    setBusyId(t.id);
    try {
      await api.deletePlatformCustomTemplate(t.id);
      setTemplates((ts) => ts.filter((x) => x.id !== t.id));
      flash("模板已删除");
    } catch (err) {
      flash(err instanceof Error ? err.message : "删除失败", "err");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Toast toast={toast} />

      <PageHeader
        title="自定义模板库"
        subtitle="整页 HTML/CSS 模板，建一份可 assign 给多个租户(仿站量产)。模板只存标记 + data-sb-* 插槽,零租户数据;写入服务端消毒 + 无 JS + 严格 CSP。"
        actions={<Button onClick={openCreate}>+ 新建模板</Button>}
      />

      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
        动态内容用空 div 占位:<code>&lt;div data-sb-block=&quot;productGrid&quot; data-sb-props=&#39;{"{"}&quot;limit&quot;:8{"}"}&#39;&gt;&lt;/div&gt;</code>
        (渲染时按消费方租户注入,每页 ≤20 个)。未发布的模板不可被租户绑定。
      </div>

      {loading ? (
        <Spinner />
      ) : error ? (
        <Card inset className="space-y-3 text-center">
          <p className="text-sm text-red-400">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => load()}>
            重试
          </Button>
        </Card>
      ) : templates.length === 0 ? (
        <EmptyState
          title="还没有自定义模板"
          hint="新建一份整页 HTML/CSS 模板,发布后即可在租户页编辑器中绑定。"
          action={<Button onClick={openCreate}>+ 新建模板</Button>}
        />
      ) : (
        <div className="space-y-3">
          {templates.map((t) => (
            <Card key={t.id} inset className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-text">{t.name}</span>
                  <Badge tone={t.isPublished ? "success" : "neutral"}>
                    {t.isPublished ? "已发布" : "草稿"}
                  </Badge>
                </div>
                <p className="mt-1 font-mono text-[11px] text-text-soft">{t.key}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => openEdit(t)}>
                  编辑
                </Button>
                <Button
                  size="sm"
                  variant={t.isPublished ? "danger" : "primary"}
                  loading={busyId === t.id}
                  onClick={() => togglePublish(t)}
                >
                  {t.isPublished ? "下架" : "发布"}
                </Button>
                <Button size="sm" variant="ghost" loading={busyId === t.id} onClick={() => remove(t)}>
                  删除
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={draft.id ? "编辑模板" : "新建模板"}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditorOpen(false)}>
              取消
            </Button>
            <Button loading={saving} onClick={saveDraft}>
              保存
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="key(稳定引用键)">
              <Input
                value={draft.key}
                onChange={(e) => setDraft((d) => ({ ...d, key: e.target.value }))}
                placeholder="landing-textile"
                disabled={!!draft.id}
              />
            </Field>
            <Field label="名称">
              <Input
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="纺织行业落地页"
              />
            </Field>
          </div>
          <Field label="整页 HTML(body)">
            <Textarea
              rows={14}
              className="font-mono text-xs"
              value={draft.customHtml}
              onChange={(e) => setDraft((d) => ({ ...d, customHtml: e.target.value }))}
              placeholder="<section class=&quot;hero&quot;>…</section>"
            />
          </Field>
          <Field label="CSS">
            <Textarea
              rows={10}
              className="font-mono text-xs"
              value={draft.customCss}
              onChange={(e) => setDraft((d) => ({ ...d, customCss: e.target.value }))}
              placeholder=".hero{padding:80px 0}"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
