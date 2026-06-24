"use client";

import { useEffect, useState } from "react";
import { Card, Button, Modal, Field, Input, Select } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { CategoryDto, UpsertCategoryDto } from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";

function slugify(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9一-龥]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

type Draft = UpsertCategoryDto & { id?: string };
const empty = (): Draft => ({ name: "", slug: "", parentId: undefined });

export default function ProductCategoriesPage() {
  const { toast, flash } = useToast();
  const [cats, setCats] = useState<CategoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(empty());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .getCategories()
      .then(setCats)
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  const nameOf = (id?: string) => cats.find((c) => c.id === id)?.name;

  function openCreate() {
    setDraft(empty());
    setOpen(true);
  }
  function openEdit(c: CategoryDto) {
    setDraft({ id: c.id, name: c.name, slug: c.slug, parentId: c.parentId });
    setOpen(true);
  }

  async function save() {
    const slug = (draft.slug.trim() || slugify(draft.name)).trim();
    if (!draft.name.trim() || !slug) {
      flash("名称必填(slug 留空将按名称生成)", "err");
      return;
    }
    const dto: UpsertCategoryDto = {
      name: draft.name.trim(),
      slug,
      parentId: draft.parentId || undefined,
    };
    setSaving(true);
    try {
      if (draft.id) {
        const u = await api.updateCategory(draft.id, dto);
        setCats((cs) => cs.map((c) => (c.id === u.id ? u : c)));
        flash("分类已更新");
      } else {
        const c = await api.createCategory(dto);
        setCats((cs) => [...cs, c]);
        flash("分类已创建");
      }
      setOpen(false);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setSaving(false);
    }
  }

  async function remove(c: CategoryDto) {
    if (!confirm(`删除分类「${c.name}」?关联产品将变为未分类(产品保留)。`)) return;
    try {
      await api.deleteCategory(c.id);
      setCats((cs) => cs.filter((x) => x.id !== c.id));
      flash("分类已删除");
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <div className="mx-auto max-w-4xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="产品分类"
          subtitle="管理商品分类(支持二级父分类),产品可归入分类并按分类筛选。"
          actions={<Button onClick={openCreate}>+ 新建分类</Button>}
        />

        {loading ? (
          <Spinner />
        ) : cats.length === 0 ? (
          <EmptyState
            title="还没有分类"
            hint="创建分类后,可在产品编辑里归类,并在列表按分类筛选。"
            action={<Button onClick={openCreate}>+ 新建分类</Button>}
          />
        ) : (
          <Card className="divide-y divide-border">
            {cats.map((c) => (
              <div key={c.id} className="flex items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-text">{c.name}</p>
                  <p className="mt-0.5 truncate text-xs text-text-soft">
                    /{c.slug}
                    {c.parentId ? ` · 父:${nameOf(c.parentId) ?? "—"}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => openEdit(c)}>
                    编辑
                  </Button>
                  <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-400" onClick={() => remove(c)}>
                    删除
                  </Button>
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={draft.id ? "编辑分类" : "新建分类"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button onClick={save} loading={saving}>
              保存
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="名称">
              <Input
                value={draft.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setDraft((d) => ({
                    ...d,
                    name,
                    slug: !d.slug || d.slug === slugify(d.name) ? slugify(name) : d.slug,
                  }));
                }}
              />
            </Field>
            <Field label="网址后缀" hint="留空按名称生成">
              <Input value={draft.slug} placeholder="auto" onChange={(e) => setDraft({ ...draft, slug: e.target.value })} />
            </Field>
          </div>
          <Field label="父分类" hint="可选;不选为顶级分类">
            <Select value={draft.parentId ?? ""} onChange={(e) => setDraft({ ...draft, parentId: e.target.value || undefined })}>
              <option value="">(顶级)</option>
              {cats
                .filter((c) => c.id !== draft.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
      </Modal>
    </RoleGate>
  );
}
