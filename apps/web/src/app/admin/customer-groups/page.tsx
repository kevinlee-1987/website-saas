"use client";

import { useEffect, useState } from "react";
import { Card, Button, Badge, Modal, Field, Input, Textarea } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { CustomerGroupDto, UpsertCustomerGroupDto } from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";

type Draft = UpsertCustomerGroupDto & { id?: string };
const emptyDraft = (): Draft => ({ name: "", slug: "", note: "" });

export default function CustomerGroupsPage() {
  const { toast, flash } = useToast();
  const [groups, setGroups] = useState<CustomerGroupDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [delFor, setDelFor] = useState<CustomerGroupDto | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    api
      .listCustomerGroups()
      .then(setGroups)
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  function openCreate() {
    setDraft(emptyDraft());
    setEditorOpen(true);
  }
  function openEdit(g: CustomerGroupDto) {
    setDraft({ id: g.id, name: g.name, slug: g.slug, note: g.note ?? "" });
    setEditorOpen(true);
  }

  async function save() {
    if (!draft.name.trim() || !draft.slug.trim()) {
      flash("名称与 slug 必填", "err");
      return;
    }
    const dto: UpsertCustomerGroupDto = {
      name: draft.name.trim(),
      slug: draft.slug.trim(),
      note: draft.note?.trim() || undefined,
    };
    setSaving(true);
    try {
      if (draft.id) {
        const u = await api.updateCustomerGroup(draft.id, dto);
        setGroups((gs) => gs.map((g) => (g.id === u.id ? u : g)));
        flash("分组已更新");
      } else {
        const c = await api.createCustomerGroup(dto);
        setGroups((gs) => [...gs, c]);
        flash("分组已创建");
      }
      setEditorOpen(false);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setSaving(false);
    }
  }

  async function remove(g: CustomerGroupDto) {
    setBusyId(g.id);
    try {
      await api.deleteCustomerGroup(g.id);
      setGroups((gs) => gs.filter((x) => x.id !== g.id));
      flash("分组已删除，买家已移出该组");
      setDelFor(null);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN"]}>
      <div className="mx-auto max-w-4xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="客户分组"
          subtitle="按分组管理 B2B 买家与差异化价目表。删除分组会把买家移出该组。"
          actions={<Button onClick={openCreate}>+ 新建分组</Button>}
        />

        {loading ? (
          <Spinner />
        ) : groups.length === 0 ? (
          <EmptyState title="还没有分组" hint="先建分组，再把买家分配进来并设阶梯价。" />
        ) : (
          <Card className="divide-y divide-border">
            {groups.map((g) => (
              <div key={g.id} className="flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-text">{g.name}</span>
                    <Badge tone="brand">{g.customerCount ?? 0} 买家</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-text-soft">
                    /{g.slug}
                    {g.note ? ` · ${g.note}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => openEdit(g)}>
                    编辑
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={busyId === g.id}
                    onClick={() => setDelFor(g)}
                  >
                    删除
                  </Button>
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={draft.id ? "编辑分组" : "新建分组"}
        description="slug 仅限小写字母 / 数字 / 连字符，租户内唯一。"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditorOpen(false)}>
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
            <Field label="分组名称">
              <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </Field>
            <Field label="Slug" hint="如 wholesale / vip">
              <Input value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} />
            </Field>
          </div>
          <Field label="备注">
            <Textarea
              rows={2}
              value={draft.note}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!delFor}
        onClose={() => setDelFor(null)}
        title="删除分组"
        description={delFor?.name}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDelFor(null)}>
              取消
            </Button>
            <Button variant="danger" loading={busyId === delFor?.id} onClick={() => delFor && remove(delFor)}>
              确认删除
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-soft">
          删除后该组下 {delFor?.customerCount ?? 0} 个买家将被移出分组（回退基础价），该组的阶梯价也会清除。此操作不可撤销。
        </p>
      </Modal>
    </RoleGate>
  );
}
