"use client";

import { useEffect, useState } from "react";
import { Card, Button, Modal, Field, Input } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { PostCategoryDto, TagDto } from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";

function slugify(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9一-龥]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

type Draft = { id?: string; name: string; slug: string };

export default function PostTaxonomyPage() {
  const { toast, flash } = useToast();
  const [cats, setCats] = useState<PostCategoryDto[]>([]);
  const [tags, setTags] = useState<TagDto[]>([]);
  const [loading, setLoading] = useState(true);
  // kind 区分编辑的是分类还是标签;标签仅支持新建/删除(后端无 update,故编辑只对分类开放)。
  const [edit, setEdit] = useState<{ kind: "cat"; draft: Draft } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([api.getPostCategories(), api.getTags()])
      .then(([c, t]) => {
        setCats(c);
        setTags(t);
      })
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  async function saveCat() {
    if (!edit) return;
    const d = edit.draft;
    const slug = (d.slug.trim() || slugify(d.name)).trim();
    if (!d.name.trim() || !slug) {
      flash("名称必填(slug 留空将按名称生成)", "err");
      return;
    }
    setSaving(true);
    try {
      if (d.id) {
        const u = await api.updatePostCategory(d.id, { name: d.name.trim(), slug });
        setCats((cs) => cs.map((c) => (c.id === u.id ? u : c)));
        flash("分类已更新");
      } else {
        const c = await api.createPostCategory({ name: d.name.trim(), slug });
        setCats((cs) => [...cs, c]);
        flash("分类已创建");
      }
      setEdit(null);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setSaving(false);
    }
  }

  async function delCat(c: PostCategoryDto) {
    if (!confirm(`删除分类「${c.name}」？关联文章会移除该分类(文章保留)。`)) return;
    try {
      await api.deletePostCategory(c.id);
      setCats((cs) => cs.filter((x) => x.id !== c.id));
      flash("分类已删除");
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }

  // 标签:新建 + 删除(沿用现有 createTag;删除暂无后端,隐藏删除以免误导)。
  const [tName, setTName] = useState("");
  const [tSlug, setTSlug] = useState("");
  const [tBusy, setTBusy] = useState(false);
  async function addTag() {
    const slug = (tSlug.trim() || slugify(tName)).trim();
    if (!tName.trim() || !slug) {
      flash("标签名称必填", "err");
      return;
    }
    setTBusy(true);
    try {
      const t = await api.createTag({ name: tName.trim(), slug });
      setTags((ts) => [...ts, t]);
      setTName("");
      setTSlug("");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setTBusy(false);
    }
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <div className="mx-auto max-w-4xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="文章分类 / 标签"
          subtitle="管理文章分类与标签，文章可多选归类并在列表按分类筛选。"
          actions={<Button onClick={() => setEdit({ kind: "cat", draft: { name: "", slug: "" } })}>+ 新建分类</Button>}
        />

        {loading ? (
          <Spinner />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2">
            {/* 分类 */}
            <Card className="divide-y divide-border">
              <p className="p-3 text-sm font-semibold text-text">分类</p>
              {cats.map((c) => (
                <div key={c.id} className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-text">{c.name}</p>
                    <p className="truncate font-mono text-xs text-text-soft">/{c.slug}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => setEdit({ kind: "cat", draft: { id: c.id, name: c.name, slug: c.slug } })}>
                    编辑
                  </Button>
                  <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-400" onClick={() => delCat(c)}>
                    删除
                  </Button>
                </div>
              ))}
              {cats.length === 0 && <p className="p-3 text-sm text-text-soft">暂无分类。</p>}
            </Card>

            {/* 标签 */}
            <Card className="space-y-3 p-3">
              <p className="text-sm font-semibold text-text">标签</p>
              <div className="flex flex-wrap gap-2">
                {tags.map((t) => (
                  <span key={t.id} className="rounded-full border border-border bg-surface-2 px-3 py-1 text-xs text-text-soft">
                    {t.name}
                  </span>
                ))}
                {tags.length === 0 && <span className="text-xs text-text-soft">暂无标签。</span>}
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <Input placeholder="名称" value={tName} onChange={(e) => setTName(e.target.value)} />
                <Input placeholder="slug(可留空)" value={tSlug} onChange={(e) => setTSlug(e.target.value)} />
                <Button size="sm" onClick={addTag} loading={tBusy}>
                  添加
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>

      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.draft.id ? "编辑分类" : "新建分类"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEdit(null)}>
              取消
            </Button>
            <Button onClick={saveCat} loading={saving}>
              保存
            </Button>
          </>
        }
      >
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="名称">
              <Input
                value={edit.draft.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setEdit((s) =>
                    s
                      ? {
                          ...s,
                          draft: {
                            ...s.draft,
                            name,
                            slug: !s.draft.slug || s.draft.slug === slugify(s.draft.name) ? slugify(name) : s.draft.slug,
                          },
                        }
                      : s,
                  );
                }}
              />
            </Field>
            <Field label="网址后缀" hint="留空按名称生成">
              <Input
                value={edit.draft.slug}
                placeholder="auto"
                onChange={(e) => setEdit((s) => (s ? { ...s, draft: { ...s.draft, slug: e.target.value } } : s))}
              />
            </Field>
          </div>
        )}
      </Modal>
    </RoleGate>
  );
}
