"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card, Field, Input } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { CreateTenantDto, TenantListItem } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { EmptyState, PageHeader, Spinner } from "@/components/admin/PageHeader";

const EMPTY_FORM: CreateTenantDto = { slug: "", name: "", ownerEmail: "", ownerPassword: "", plan: "free" };

export default function ResellerWorkspacesPage() {
  const { resellerRole } = useAuth();
  const canCreate = resellerRole === "OWNER" || resellerRole === "ADMIN";
  const [items, setItems] = useState<TenantListItem[]>([]);
  const [form, setForm] = useState<CreateTenantDto>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listResellerWorkspaces()
      .then(setItems)
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : "工作区加载失败");
      })
      .finally(() => setLoading(false));
  }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await api.createResellerWorkspace(form);
      setItems((current) => [created, ...current]);
      setForm(EMPTY_FORM);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "工作区创建失败");
    } finally { setSaving(false); }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="工作区" subtitle="这里只展示并管理当前经销商名下的客户工作区。" />
      {canCreate && <Card inset><form className="grid gap-4 md:grid-cols-2 xl:grid-cols-5" onSubmit={create}>
        <Field label="客户名称" htmlFor="workspace-name"><Input id="workspace-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
        <Field label="站点标识" htmlFor="workspace-slug"><Input id="workspace-slug" required pattern="[a-z0-9-]+" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value.toLowerCase() })} /></Field>
        <Field label="客户管理员邮箱" htmlFor="workspace-email"><Input id="workspace-email" type="email" required value={form.ownerEmail} onChange={(event) => setForm({ ...form, ownerEmail: event.target.value })} /></Field>
        <Field label="初始密码" htmlFor="workspace-password"><Input id="workspace-password" type="password" minLength={10} required value={form.ownerPassword} onChange={(event) => setForm({ ...form, ownerPassword: event.target.value })} /></Field>
        <div className="flex items-end"><Button type="submit" loading={saving} className="w-full">开通工作区</Button></div>
      </form></Card>}
      {error && <Card inset><p className="text-sm text-red-400">{error}</p></Card>}
      {loading ? <Spinner /> : items.length === 0 ? <EmptyState title="暂无工作区" hint="开通第一个客户工作区后会显示在这里。" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.map((item) => <Card key={item.id} inset className="space-y-3">
          <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold text-text">{item.name}</h2><p className="font-mono text-xs text-text-soft">{item.slug}</p></div><Badge tone={item.status === "ACTIVE" ? "success" : item.status === "SUSPENDED" ? "danger" : "info"}>{item.status}</Badge></div>
          <div className="flex gap-4 text-xs text-text-soft"><span>{item.memberCount} 位成员</span><span>{item.siteCount} 个站点</span><span>{item.plan}</span></div>
        </Card>)}</div>
      )}
    </div>
  );
}
