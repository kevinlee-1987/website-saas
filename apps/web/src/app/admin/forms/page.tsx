"use client";

import { useEffect, useState } from "react";
import { Card, Button, Modal, Field, Input, Select, Badge } from "@site-builder/ui";
import { api } from "@/lib/api";
import type {
  FormDto,
  UpsertFormDto,
  FormFieldDef,
  FormFieldType,
  FormSubmissionDto,
} from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { useAuth } from "@/lib/auth/AuthProvider";
import type { TenantRole } from "@/lib/api";

const FIELD_TYPES: { value: FormFieldType; label: string }[] = [
  { value: "text", label: "单行文本" },
  { value: "email", label: "邮箱" },
  { value: "tel", label: "电话" },
  { value: "textarea", label: "多行文本" },
  { value: "select", label: "下拉选择" },
];

type Draft = UpsertFormDto & { id?: string };

const emptyField = (): FormFieldDef => ({ key: "", label: "", type: "text" });
const emptyDraft = (): Draft => ({ name: "", slug: "", fields: [emptyField()] });

// ADMIN+ 才能看提交(后端守卫); 用前端角色判断是否显示「查看提交」入口。
const ADMIN_ROLES: TenantRole[] = ["OWNER", "ADMIN"];

export default function FormsPage() {
  const { toast, flash } = useToast();
  const { role } = useAuth();
  const canViewSubmissions = ADMIN_ROLES.includes(role ?? "OWNER");

  const [forms, setForms] = useState<FormDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [subsFor, setSubsFor] = useState<FormDto | null>(null);

  async function load() {
    setForms(await api.getForms());
  }

  useEffect(() => {
    load()
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  function openCreate() {
    setDraft(emptyDraft());
    setEditorOpen(true);
  }
  function openEdit(f: FormDto) {
    setDraft({
      id: f.id,
      name: f.name,
      slug: f.slug,
      fields: f.fields.map((x) => ({ ...x, options: x.options ? [...x.options] : undefined })),
    });
    setEditorOpen(true);
  }

  // 字段校验: key 唯一且符合 ^[a-zA-Z0-9_]{1,40}$; select 至少一个选项。
  function validate(d: Draft): string | null {
    if (!d.name.trim()) return "请填写表单名称";
    if (!/^[a-z0-9-]{1,80}$/.test(d.slug.trim())) return "slug 仅小写字母/数字/连字符";
    if (d.fields.length === 0) return "至少添加一个字段";
    const keys = new Set<string>();
    for (const f of d.fields) {
      if (!/^[a-zA-Z0-9_]{1,40}$/.test(f.key.trim())) return `字段 key「${f.key || "(空)"}」非法（仅字母/数字/下划线）`;
      if (keys.has(f.key.trim())) return `字段 key「${f.key}」重复`;
      keys.add(f.key.trim());
      if (!f.label.trim()) return `字段「${f.key}」缺少标签`;
      if (f.type === "select" && !(f.options ?? []).filter((o) => o.trim()).length) {
        return `下拉字段「${f.label}」需至少一个选项`;
      }
    }
    return null;
  }

  async function saveDraft() {
    const err = validate(draft);
    if (err) {
      flash(err, "err");
      return;
    }
    const dto: UpsertFormDto = {
      name: draft.name.trim(),
      slug: draft.slug.trim(),
      fields: draft.fields.map((f) => ({
        key: f.key.trim(),
        label: f.label.trim(),
        type: f.type,
        required: f.required || undefined,
        options:
          f.type === "select" ? (f.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined,
      })),
    };
    setSaving(true);
    try {
      if (draft.id) {
        const u = await api.updateForm(draft.id, dto);
        setForms((fs) => fs.map((f) => (f.id === u.id ? u : f)));
        flash("表单已更新");
      } else {
        const c = await api.createForm(dto);
        setForms((fs) => [c, ...fs]);
        flash("表单已创建");
      }
      setEditorOpen(false);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setSaving(false);
    }
  }

  function setField(i: number, patch: Partial<FormFieldDef>) {
    setDraft((d) => ({ ...d, fields: d.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) }));
  }
  function addField() {
    setDraft((d) => ({ ...d, fields: [...d.fields, emptyField()] }));
  }
  function removeField(i: number) {
    setDraft((d) => ({ ...d, fields: d.fields.filter((_, j) => j !== i) }));
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="表单管理"
          subtitle="自定义字段表单，对外 /site/forms/<slug> 渲染并收集提交。"
          actions={<Button onClick={openCreate}>+ 新建表单</Button>}
        />

        {loading ? (
          <Spinner />
        ) : forms.length === 0 ? (
          <EmptyState
            title="还没有表单"
            hint="创建对外表单，收集客户的询价与留言。"
            action={<Button onClick={openCreate}>+ 新建表单</Button>}
          />
        ) : (
          <Card className="divide-y divide-border">
            {forms.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-text">{f.name}</span>
                    <Badge tone="neutral">{f.fields.length} 字段</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-text-soft">
                    /{f.slug} · 对外 /site/forms/{f.slug}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {canViewSubmissions && (
                    <Button size="sm" variant="ghost" onClick={() => setSubsFor(f)}>
                      查看提交
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => openEdit(f)}>
                    编辑
                  </Button>
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>

      {/* builder */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        size="xl"
        title={draft.id ? "编辑表单" : "新建表单"}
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
            <Field label="表单名称">
              <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </Field>
            <Field label="Slug" hint="对外路径 /site/forms/<slug>">
              <Input value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} />
            </Field>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium text-text">字段</p>
            {draft.fields.map((f, i) => (
              <div key={i} className="space-y-2 rounded-xl border border-border bg-surface-2 p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_minmax(0,9rem)]">
                  <Field label="字段 key" hint="字母/数字/下划线">
                    <Input value={f.key} placeholder="email" onChange={(e) => setField(i, { key: e.target.value })} />
                  </Field>
                  <Field label="标签">
                    <Input value={f.label} placeholder="邮箱" onChange={(e) => setField(i, { label: e.target.value })} />
                  </Field>
                  <Field label="类型">
                    <Select
                      value={f.type}
                      onChange={(e) => setField(i, { type: e.target.value as FormFieldType })}
                    >
                      {FIELD_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>

                {f.type === "select" && (
                  <Field label="选项" hint="每行一个">
                    <textarea
                      rows={3}
                      value={(f.options ?? []).join("\n")}
                      placeholder={"产品定制\n批发报价\n其他"}
                      onChange={(e) => setField(i, { options: e.target.value.split("\n") })}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text outline-none transition-shadow focus:border-brand focus:ring-2 focus:ring-brand/40"
                    />
                  </Field>
                )}

                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-sm text-text">
                    <input
                      type="checkbox"
                      checked={!!f.required}
                      onChange={(e) => setField(i, { required: e.target.checked })}
                      className="h-4 w-4 rounded border-border accent-[rgb(var(--brand))]"
                    />
                    必填
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={draft.fields.length <= 1}
                    onClick={() => removeField(i)}
                  >
                    删除字段
                  </Button>
                </div>
              </div>
            ))}
            <Button type="button" variant="secondary" size="sm" onClick={addField}>
              + 添加字段
            </Button>
          </div>
        </div>
      </Modal>

      {/* submissions (ADMIN+) */}
      <SubmissionsModal form={subsFor} onClose={() => setSubsFor(null)} onError={(m) => flash(m, "err")} />
    </RoleGate>
  );
}

function SubmissionsModal({
  form,
  onClose,
  onError,
}: {
  form: FormDto | null;
  onClose: () => void;
  onError: (m: string) => void;
}) {
  const [subs, setSubs] = useState<FormSubmissionDto[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!form) return;
    setLoading(true);
    api
      .getFormSubmissions(form.id)
      .then(setSubs)
      .catch((e) => onError((e as Error).message))
      .finally(() => setLoading(false));
  }, [form, onError]);

  if (!form) return null;

  return (
    <Modal open={!!form} onClose={onClose} size="xl" title="表单提交" description={form.name}>
      {loading ? (
        <Spinner />
      ) : subs.length === 0 ? (
        <EmptyState title="还没有提交" hint="对外表单收到提交后会出现在这里。" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-text-soft">
                <th className="px-3 py-2 font-medium">时间</th>
                {form.fields.map((f) => (
                  <th key={f.key} className="px-3 py-2 font-medium">
                    {f.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id} className="border-b border-border align-top">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-text-soft">
                    {new Date(s.createdAt).toLocaleString()}
                  </td>
                  {form.fields.map((f) => (
                    <td key={f.key} className="px-3 py-2 text-text">
                      {s.data[f.key] ?? <span className="text-text-soft">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
