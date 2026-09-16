"use client";

import { useEffect, useState } from "react";
import { Card, Button, Modal, Field, Input, Textarea } from "@site-builder/ui";
import { api, mediaSrc } from "@/lib/api";
import type { BrandDto, UpsertBrandDto } from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { LocalUploadButton } from "@/components/admin/LocalUploadButton";

function slugify(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9一-龥]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

type Draft = UpsertBrandDto & { id?: string };
const empty = (): Draft => ({ name: "", slug: "", logo: "", description: "" });

export default function BrandsPage() {
  const { toast, flash } = useToast();
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(empty());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .getBrands()
      .then(setBrands)
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  function openCreate() {
    setDraft(empty());
    setOpen(true);
  }
  function openEdit(b: BrandDto) {
    setDraft({ id: b.id, name: b.name, slug: b.slug, logo: b.logo ?? "", description: b.description ?? "" });
    setOpen(true);
  }

  async function save() {
    const slug = (draft.slug.trim() || slugify(draft.name)).trim();
    if (!draft.name.trim() || !slug) {
      flash("名称必填(slug 留空将按名称生成)", "err");
      return;
    }
    const dto: UpsertBrandDto = {
      name: draft.name.trim(),
      slug,
      logo: draft.logo?.trim() || undefined,
      description: draft.description?.trim() || undefined,
    };
    setSaving(true);
    try {
      if (draft.id) {
        const u = await api.updateBrand(draft.id, dto);
        setBrands((bs) => bs.map((b) => (b.id === u.id ? u : b)));
        flash("品牌已更新");
      } else {
        const c = await api.createBrand(dto);
        setBrands((bs) => [...bs, c]);
        flash("品牌已创建");
      }
      setOpen(false);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setSaving(false);
    }
  }

  async function remove(b: BrandDto) {
    if (!confirm(`删除品牌「${b.name}」？关联产品将解除该品牌(产品本身保留)。`)) return;
    try {
      await api.deleteBrand(b.id);
      setBrands((bs) => bs.filter((x) => x.id !== b.id));
      flash("品牌已删除");
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <div className="mx-auto max-w-4xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="品牌"
          subtitle="管理产品品牌，产品可关联品牌并按品牌筛选。"
          actions={<Button onClick={openCreate}>+ 新建品牌</Button>}
        />

        {loading ? (
          <Spinner />
        ) : brands.length === 0 ? (
          <EmptyState
            title="还没有品牌"
            hint="创建品牌后，可在产品编辑里关联，并在列表按品牌筛选。"
            action={<Button onClick={openCreate}>+ 新建品牌</Button>}
          />
        ) : (
          <Card className="divide-y divide-border">
            {brands.map((b) => (
              <div key={b.id} className="flex items-center gap-4 p-4">
                {b.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaSrc(b.logo)} alt="" className="h-10 w-10 rounded-lg border border-border object-contain" />
                ) : (
                  <div className="grid h-10 w-10 place-items-center rounded-lg border border-dashed border-border text-[10px] text-text-soft">
                    无图
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-text">{b.name}</p>
                  <p className="mt-0.5 truncate text-xs text-text-soft">
                    /{b.slug}
                    {b.description ? ` · ${b.description}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => openEdit(b)}>
                    编辑
                  </Button>
                  <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-400" onClick={() => remove(b)}>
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
        title={draft.id ? "编辑品牌" : "新建品牌"}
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
          <Field label="Logo" hint="可选；支持本地上传 / URL">
            <div className="flex items-center gap-2">
              {draft.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaSrc(draft.logo)} alt="" className="h-12 w-12 rounded-lg border border-border object-contain" />
              ) : (
                <div className="grid h-12 w-12 place-items-center rounded-lg border border-dashed border-border text-[10px] text-text-soft">
                  无图
                </div>
              )}
              <LocalUploadButton label="上传" onUploaded={(asset) => setDraft((d) => ({ ...d, logo: asset.url }))} />
              <Input
                className="flex-1"
                placeholder="或粘贴图片 URL"
                value={draft.logo ?? ""}
                onChange={(e) => setDraft({ ...draft, logo: e.target.value })}
              />
              {draft.logo && (
                <Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, logo: "" })}>
                  清除
                </Button>
              )}
            </div>
          </Field>
          <Field label="简介" hint="可选">
            <Textarea rows={2} value={draft.description ?? ""} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </RoleGate>
  );
}
