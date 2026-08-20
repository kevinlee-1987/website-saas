"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card, Field, Input } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { CreateResellerDto, ResellerDto, ResellerStatus } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { EmptyState, PageHeader, Spinner } from "@/components/admin/PageHeader";

const EMPTY_FORM: CreateResellerDto = {
  slug: "",
  name: "",
  ownerEmail: "",
  ownerPassword: "",
};

export default function PlatformResellersPage() {
  const { platformRole } = useAuth();
  const canManage = platformRole === "SUPER_ADMIN" || platformRole === "SALES";
  const [items, setItems] = useState<ResellerDto[]>([]);
  const [form, setForm] = useState<CreateResellerDto>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listResellers()
      .then(setItems)
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : "经销商加载失败");
      })
      .finally(() => setLoading(false));
  }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await api.createReseller(form);
      setItems((current) => [created, ...current]);
      setForm(EMPTY_FORM);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "经销商创建失败");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(item: ResellerDto, status: ResellerStatus) {
    setBusyId(item.id);
    setError(null);
    try {
      const updated = await api.updateResellerStatus(item.id, status);
      setItems((current) => current.map((row) => (row.id === item.id ? updated : row)));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "状态更新失败");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(item: ResellerDto) {
    if (!window.confirm(`确认删除经销商「${item.name}」？`)) return;
    setBusyId(item.id);
    setError(null);
    try {
      await api.deleteReseller(item.id);
      setItems((current) => current.filter((row) => row.id !== item.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "删除失败");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="经销商" subtitle="管理渠道主体、登录负责人，以及其名下工作区的归属边界。" />

      {canManage && (
        <Card inset>
          <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-5" onSubmit={create}>
            <Field label="名称" htmlFor="reseller-name">
              <Input id="reseller-name" value={form.name} required onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </Field>
            <Field label="唯一标识" htmlFor="reseller-slug">
              <Input id="reseller-slug" value={form.slug} required pattern="[a-z0-9-]+" onChange={(event) => setForm({ ...form, slug: event.target.value.toLowerCase() })} />
            </Field>
            <Field label="负责人邮箱" htmlFor="reseller-owner-email">
              <Input id="reseller-owner-email" type="email" value={form.ownerEmail} required onChange={(event) => setForm({ ...form, ownerEmail: event.target.value })} />
            </Field>
            <Field label="初始密码" htmlFor="reseller-owner-password">
              <Input id="reseller-owner-password" type="password" minLength={10} value={form.ownerPassword} required onChange={(event) => setForm({ ...form, ownerPassword: event.target.value })} />
            </Field>
            <div className="flex items-end"><Button type="submit" loading={saving} className="w-full">开通经销商</Button></div>
          </form>
        </Card>
      )}

      {error && <Card inset><p className="text-sm text-red-400">{error}</p></Card>}
      {loading ? <Spinner /> : items.length === 0 ? (
        <EmptyState title="暂无经销商" hint="创建后，经销商负责人可以登录独立工作台开通工作区。" />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-text-soft">
                <th className="px-4 py-3">经销商</th><th className="px-4 py-3">状态</th>
                <th className="px-4 py-3">成员</th><th className="px-4 py-3">工作区</th>
                <th className="px-4 py-3 text-right">操作</th>
              </tr></thead>
              <tbody>{items.map((item) => (
                <tr key={item.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3"><div className="font-medium text-text">{item.name}</div><div className="font-mono text-xs text-text-soft">{item.slug}</div></td>
                  <td className="px-4 py-3"><Badge tone={item.status === "ACTIVE" ? "success" : "danger"}>{item.status === "ACTIVE" ? "正常" : "已停用"}</Badge></td>
                  <td className="px-4 py-3 text-text-soft">{item.memberCount}</td>
                  <td className="px-4 py-3 text-text-soft">{item.workspaceCount}</td>
                  <td className="px-4 py-3"><div className="flex justify-end gap-2">
                    {canManage && <Button size="sm" variant={item.status === "ACTIVE" ? "danger" : "secondary"} loading={busyId === item.id} onClick={() => changeStatus(item, item.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE")}>{item.status === "ACTIVE" ? "停用" : "恢复"}</Button>}
                    {platformRole === "SUPER_ADMIN" && <Button size="sm" variant="secondary" disabled={item.workspaceCount > 0} onClick={() => remove(item)}>删除</Button>}
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
