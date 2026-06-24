"use client";

import { useEffect, useState } from "react";
import { Card, Button, Input, Field, Select, Badge, Modal } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import { TENANT_PLANS } from "@/lib/api";
import type {
  TenantListItem,
  TenantStatus,
  CreateTenantDto,
  TenantDetailDto,
  UpdateTenantDto,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

const STATUS_LABEL: Record<TenantStatus, string> = {
  TRIAL: "试用",
  ACTIVE: "正常",
  SUSPENDED: "已封禁",
  CANCELLED: "已注销",
};

const STATUS_TONE: Record<TenantStatus, BadgeTone> = {
  TRIAL: "info",
  ACTIVE: "success",
  SUSPENDED: "danger",
  CANCELLED: "neutral",
};

// plan options offered when opening / editing a tenant. Source of truth is the
// frozen contract's TENANT_PLANS so create + edit dropdowns stay in lockstep.
const PLAN_OPTIONS = [...TENANT_PLANS];

function fmtDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function PlatformTenantsPage() {
  const { platformRole } = useAuth();
  const isSuper = platformRole === "SUPER_ADMIN";
  // 编辑用户(name/套餐/联系资料)按平台角色门控: SUPER_ADMIN / SALES 可编辑,
  // BILLING / SUPPORT 只读查看。
  const canEdit = platformRole === "SUPER_ADMIN" || platformRole === "SALES";

  const [tenants, setTenants] = useState<TenantListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { toast, flash } = useToast();

  const [createOpen, setCreateOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ tenant: TenantListItem; next: TenantStatus } | null>(
    null,
  );
  // SUPER_ADMIN-only dangerous ops.
  const [ownerPwFor, setOwnerPwFor] = useState<TenantListItem | null>(null);
  const [deleteFor, setDeleteFor] = useState<TenantListItem | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  // AI 额度充值 (SUPER_ADMIN / SALES)。
  const [creditFor, setCreditFor] = useState<TenantListItem | null>(null);
  // 用户详情/编辑面板: 打开时按 id 拉详情。
  const [detailFor, setDetailFor] = useState<TenantListItem | null>(null);

  async function deleteTenant(tenant: TenantListItem) {
    setBusyId(tenant.id);
    try {
      await api.deleteTenant(tenant.id);
      setTenants((prev) => prev.filter((t) => t.id !== tenant.id));
      flash("用户已删除");
    } catch (err) {
      flash(err instanceof Error ? err.message : "删除失败", "err");
    } finally {
      setBusyId(null);
      setDeleteFor(null);
      setDeleteConfirmText("");
    }
  }

  async function load() {
    setError(null);
    try {
      const list = await api.listTenants();
      setTenants(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载用户失败");
    }
  }

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, []);

  async function applyStatus(tenant: TenantListItem, next: TenantStatus) {
    setBusyId(tenant.id);
    try {
      const updated = await api.updateTenantStatus(tenant.id, next);
      setTenants((prev) => prev.map((t) => (t.id === tenant.id ? { ...t, ...updated } : t)));
      flash(next === "SUSPENDED" ? "用户已封禁" : "用户已恢复");
    } catch (err) {
      flash(err instanceof Error ? err.message : "操作失败", "err");
    } finally {
      setBusyId(null);
      setConfirm(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Toast toast={toast} />

      <PageHeader
        title="用户管理"
        subtitle="开通、封禁与恢复用户;点「详情」查看账户明细，并可编辑套餐与联系资料。"
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            开通用户
          </Button>
        }
      />

      {loading ? (
        <Spinner />
      ) : error ? (
        <Card inset className="space-y-3 text-center">
          <p className="text-sm text-red-400">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => load()}>
            重试
          </Button>
        </Card>
      ) : tenants.length === 0 ? (
        <EmptyState title="还没有用户" hint="点击右上角「开通用户」创建第一个。" />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-text-soft">
                  <th className="px-4 py-3 font-medium">用户</th>
                  <th className="px-4 py-3 font-medium">状态</th>
                  <th className="px-4 py-3 font-medium">套餐</th>
                  <th className="px-4 py-3 font-medium">成员</th>
                  <th className="px-4 py-3 font-medium">站点</th>
                  <th className="px-4 py-3 font-medium">创建时间</th>
                  <th className="px-4 py-3 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t) => {
                  const suspended = t.status === "SUSPENDED";
                  const next: TenantStatus = suspended ? "ACTIVE" : "SUSPENDED";
                  return (
                    <tr key={t.id} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-3">
                        <div className="font-medium text-text">{t.name}</div>
                        <div className="font-mono text-[11px] text-text-soft">{t.slug}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md border border-border bg-surface-2 px-2 py-0.5 text-[11px] uppercase text-text-soft">
                          {t.plan}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-text-soft">{t.memberCount}</td>
                      <td className="px-4 py-3 text-text-soft">{t.siteCount}</td>
                      <td className="px-4 py-3 text-text-soft">{fmtDate(t.createdAt)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setDetailFor(t)}
                          >
                            详情
                          </Button>
                          <Button
                            size="sm"
                            variant={suspended ? "primary" : "danger"}
                            loading={busyId === t.id && !deleteFor}
                            onClick={() => setConfirm({ tenant: t, next })}
                          >
                            {suspended ? "恢复" : "封禁"}
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => setCreditFor(t)}>
                            充值 AI 额度
                          </Button>
                          {isSuper && (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setOwnerPwFor(t)}
                              >
                                重置管理密码
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => {
                                  setDeleteConfirmText("");
                                  setDeleteFor(t);
                                }}
                              >
                                删除用户
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <CreateTenantModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        existingSlugs={tenants.map((t) => t.slug)}
        onCreated={async (msg) => {
          setCreateOpen(false);
          await load();
          flash(msg);
        }}
        onError={(msg) => flash(msg, "err")}
      />

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        size="md"
        title={confirm?.next === "SUSPENDED" ? "封禁用户" : "恢复用户"}
        description={
          confirm
            ? confirm.next === "SUSPENDED"
              ? `封禁后「${confirm.tenant.name}」的所有成员将无法登录后台。`
              : `恢复后「${confirm.tenant.name}」将重新可用。`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setConfirm(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant={confirm?.next === "SUSPENDED" ? "danger" : "primary"}
              loading={!!confirm && busyId === confirm.tenant.id}
              onClick={() => confirm && applyStatus(confirm.tenant, confirm.next)}
            >
              确认{confirm?.next === "SUSPENDED" ? "封禁" : "恢复"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-soft">此操作可随时切换回来。</p>
      </Modal>

      <ResetOwnerPasswordModal
        tenant={ownerPwFor}
        onClose={() => setOwnerPwFor(null)}
        onDone={(msg) => {
          setOwnerPwFor(null);
          flash(msg);
        }}
        onError={(msg) => flash(msg, "err")}
      />

      <Modal
        open={!!deleteFor}
        onClose={() => {
          setDeleteFor(null);
          setDeleteConfirmText("");
        }}
        size="md"
        title="删除用户（危险操作）"
        description={
          deleteFor
            ? `这将永久删除「${deleteFor.name}」及其下全部站点、产品、文章、订单与成员，且不可恢复。`
            : undefined
        }
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setDeleteFor(null);
                setDeleteConfirmText("");
              }}
            >
              取消
            </Button>
            <Button
              size="sm"
              variant="danger"
              loading={!!deleteFor && busyId === deleteFor.id}
              disabled={!deleteFor || deleteConfirmText.trim() !== deleteFor.slug}
              onClick={() => deleteFor && deleteTenant(deleteFor)}
            >
              永久删除
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-text-soft">
            级联删除该用户的所有数据，操作不可逆。请输入用户 slug{" "}
            <span className="font-mono text-text">{deleteFor?.slug}</span> 以确认。
          </p>
          <Input
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder={deleteFor?.slug}
            autoComplete="off"
          />
        </div>
      </Modal>

      <GrantCreditsModal
        tenant={creditFor}
        onClose={() => setCreditFor(null)}
        onDone={(msg) => {
          setCreditFor(null);
          flash(msg);
        }}
        onError={(msg) => flash(msg, "err")}
      />

      <TenantDetailModal
        tenant={detailFor}
        canEdit={canEdit}
        onClose={() => setDetailFor(null)}
        onSaved={async (msg) => {
          await load();
          flash(msg);
        }}
        onError={(msg) => flash(msg, "err")}
      />
    </div>
  );
}

function TenantDetailModal({
  tenant,
  canEdit,
  onClose,
  onSaved,
  onError,
}: {
  tenant: TenantListItem | null;
  canEdit: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void | Promise<void>;
  onError: (msg: string) => void;
}) {
  const [detail, setDetail] = useState<TenantDetailDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  // 编辑表单(name/plan/contact);slug 只读不进表单。
  const [form, setForm] = useState<UpdateTenantDto>({});

  // 打开/换用户时拉详情;关闭时复位。
  useEffect(() => {
    if (!tenant) {
      setDetail(null);
      setEditing(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setEditing(false);
    api
      .getTenantDetail(tenant.id)
      .then((d) => {
        if (alive) setDetail(d);
      })
      .catch((err) => {
        if (alive) onError(err instanceof Error ? err.message : "加载详情失败");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // onError 来自父级 flash, 稳定; 仅 tenant 变化时重新拉取。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant]);

  function startEdit() {
    if (!detail) return;
    setForm({
      name: detail.name,
      plan: detail.plan,
      contactName: detail.contactName ?? "",
      contactPhone: detail.contactPhone ?? "",
      contactEmail: detail.contactEmail ?? "",
    });
    setEditing(true);
  }

  function set<K extends keyof UpdateTenantDto>(key: K, value: UpdateTenantDto[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!tenant) return;
    if (!form.name || !form.name.trim()) {
      onError("用户名称不能为空");
      return;
    }
    setSaving(true);
    try {
      const updated = await api.updateTenant(tenant.id, {
        name: form.name.trim(),
        plan: form.plan,
        contactName: form.contactName?.trim() || undefined,
        contactPhone: form.contactPhone?.trim() || undefined,
        contactEmail: form.contactEmail?.trim() || undefined,
      });
      setDetail(updated);
      setEditing(false);
      await onSaved("用户已更新");
    } catch (err) {
      onError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={!!tenant}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="用户详情"
      description={tenant ? tenant.name : undefined}
      size="lg"
    >
      {loading || !detail ? (
        <div className="py-8">
          <Spinner />
        </div>
      ) : editing ? (
        <form onSubmit={save} className="space-y-4">
          <Field label="用户名称" htmlFor="ed-name">
            <Input
              id="ed-name"
              value={form.name ?? ""}
              onChange={(e) => set("name", e.target.value)}
              required
            />
          </Field>
          <Field label="子域名 slug" htmlFor="ed-slug" hint="slug 不可修改。">
            <Input id="ed-slug" value={detail.slug} disabled readOnly />
          </Field>
          <Field label="套餐" htmlFor="ed-plan">
            <Select id="ed-plan" value={form.plan} onChange={(e) => set("plan", e.target.value)}>
              {PLAN_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="联系人" htmlFor="ed-cname">
            <Input
              id="ed-cname"
              value={form.contactName ?? ""}
              onChange={(e) => set("contactName", e.target.value)}
              placeholder="联系人姓名"
              autoComplete="off"
            />
          </Field>
          <Field label="手机号" htmlFor="ed-cphone">
            <Input
              id="ed-cphone"
              value={form.contactPhone ?? ""}
              onChange={(e) => set("contactPhone", e.target.value)}
              placeholder="如 13800138000"
              autoComplete="off"
            />
          </Field>
          <Field label="联系邮箱" htmlFor="ed-cemail">
            <Input
              id="ed-cemail"
              type="email"
              value={form.contactEmail ?? ""}
              onChange={(e) => set("contactEmail", e.target.value)}
              placeholder="contact@tenant.com"
              autoComplete="off"
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={saving}
              onClick={() => setEditing(false)}
            >
              取消
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              保存
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-5">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
            <DetailRow label="账户名" value={detail.name} />
            <DetailRow label="slug" value={detail.slug} mono />
            <DetailRow
              label="状态"
              value={<Badge tone={STATUS_TONE[detail.status]}>{STATUS_LABEL[detail.status]}</Badge>}
            />
            <DetailRow
              label="套餐"
              value={
                <span className="rounded-md border border-border bg-surface-2 px-2 py-0.5 text-[11px] uppercase text-text-soft">
                  {detail.plan}
                </span>
              }
            />
            <DetailRow label="联系人" value={detail.contactName || "—"} />
            <DetailRow label="手机号" value={detail.contactPhone || "—"} />
            <DetailRow label="联系邮箱" value={detail.contactEmail || "—"} />
            <DetailRow label="AI 余额" value={String(detail.aiCredits)} />
            <DetailRow label="成员数" value={String(detail.memberCount)} />
            <DetailRow label="站点数" value={String(detail.siteCount)} />
            <DetailRow label="创建时间" value={fmtDate(detail.createdAt)} />
          </dl>

          <div>
            <div className="mb-2 text-xs font-medium text-text-soft">管理账号</div>
            {detail.owners.length === 0 ? (
              <p className="text-sm text-text-soft">暂无</p>
            ) : (
              <ul className="space-y-1.5">
                {detail.owners.map((o) => (
                  <li
                    key={o.email}
                    className="flex items-center justify-between rounded-md border border-border bg-surface-2 px-3 py-2 text-sm"
                  >
                    <div>
                      <div className="text-text">{o.email}</div>
                      {o.name && <div className="text-[11px] text-text-soft">{o.name}</div>}
                    </div>
                    <span className="rounded border border-border px-2 py-0.5 text-[11px] text-text-soft">
                      {TENANT_ROLE_LABEL[o.role] ?? o.role}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-1">
            <Button variant="secondary" size="sm" onClick={onClose}>
              关闭
            </Button>
            {canEdit && (
              <Button size="sm" onClick={startEdit}>
                编辑
              </Button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

function DetailRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-[11px] text-text-soft">{label}</dt>
      <dd className={`mt-0.5 text-text ${mono ? "font-mono text-[13px]" : ""}`}>{value}</dd>
    </div>
  );
}

function GrantCreditsModal({
  tenant,
  onClose,
  onDone,
  onError,
}: {
  tenant: TenantListItem | null;
  onClose: () => void;
  onDone: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function reset() {
    setAmount("");
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!tenant) return;
    const n = Number(amount);
    if (!Number.isInteger(n) || n <= 0) {
      onError("请输入正整数额度");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.grantAiCredits(tenant.id, n);
      reset();
      onDone(`已充值 ${n} 额度，当前余额 ${res.aiCredits}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "充值失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={!!tenant}
      onClose={() => {
        if (!submitting) {
          reset();
          onClose();
        }
      }}
      title="充值 AI 额度"
      description={tenant ? `为用户「${tenant.name}」充值 AI 额度。` : undefined}
      size="md"
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="充值额度" htmlFor="ai-amount" hint="正整数，立即生效。">
          <Input
            id="ai-amount"
            type="number"
            min={1}
            step={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="如 1000"
            autoComplete="off"
            required
          />
        </Field>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" size="sm" disabled={submitting} onClick={onClose}>
            取消
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            充值
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// 租户角色 → 中文标签(平台侧展示)。
const TENANT_ROLE_LABEL: Record<string, string> = {
  OWNER: "管理",
  ADMIN: "管理员",
  EDITOR: "编辑",
  VIEWER: "查看",
};

function ResetOwnerPasswordModal({
  tenant,
  onClose,
  onDone,
  onError,
}: {
  tenant: TenantListItem | null;
  onClose: () => void;
  onDone: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [ownerEmail, setOwnerEmail] = useState("");
  const [pw, setPw] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);

  // 打开时拉租户详情,自动带出当前 OWNER(管理)邮箱,免去手填。
  useEffect(() => {
    let alive = true;
    if (!tenant) return;
    setLoading(true);
    setOwnerEmail("");
    api
      .getTenantDetail(tenant.id)
      .then((d) => {
        if (!alive) return;
        const owner = d.owners.find((o) => o.role === "OWNER") ?? d.owners[0];
        if (owner) setOwnerEmail(owner.email);
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tenant]);

  function reset() {
    setOwnerEmail("");
    setPw("");
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!tenant) return;
    if (!ownerEmail.trim()) {
      onError("未找到管理账号邮箱");
      return;
    }
    if (pw.length < 10) {
      onError("新密码至少 10 位");
      return;
    }
    setSubmitting(true);
    try {
      await api.resetTenantOwnerPassword(tenant.id, {
        ownerEmail: ownerEmail.trim(),
        newPassword: pw,
      });
      reset();
      onDone("管理密码已重置");
    } catch (err) {
      // 404 -> 该邮箱不是此用户 OWNER；surface verbatim.
      onError(err instanceof Error ? err.message : "重置失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={!!tenant}
      onClose={() => {
        if (!submitting) {
          reset();
          onClose();
        }
      }}
      title="重置管理密码"
      description={tenant ? `为用户「${tenant.name}」重置管理账号密码。` : undefined}
      size="md"
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="管理账号邮箱" htmlFor="ro-email" hint={loading ? "正在读取管理账号…" : "已自动带出当前管理账号;若有多个可修改。"}>
          <Input
            id="ro-email"
            type="email"
            value={ownerEmail}
            onChange={(e) => setOwnerEmail(e.target.value)}
            placeholder={loading ? "读取中…" : "owner@tenant.com"}
            autoComplete="off"
            required
          />
        </Field>
        <Field label="新密码" htmlFor="ro-pass">
          <Input
            id="ro-pass"
            type="text"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            placeholder="至少 10 位"
            autoComplete="new-password"
            minLength={10}
            required
          />
        </Field>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" size="sm" disabled={submitting} onClick={onClose}>
            取消
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            重置密码
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CreateTenantModal({
  open,
  onClose,
  existingSlugs,
  onCreated,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  existingSlugs: string[];
  onCreated: (msg: string) => void | Promise<void>;
  onError: (msg: string) => void;
}) {
  const [form, setForm] = useState<CreateTenantDto>({
    slug: "",
    name: "",
    ownerEmail: "",
    ownerPassword: "",
    plan: "free",
    contactName: "",
    contactPhone: "",
    contactEmail: "",
  });
  const [submitting, setSubmitting] = useState(false);

  function set<K extends keyof CreateTenantDto>(key: K, value: CreateTenantDto[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function reset() {
    setForm({
      slug: "",
      name: "",
      ownerEmail: "",
      ownerPassword: "",
      plan: "free",
      contactName: "",
      contactPhone: "",
      contactEmail: "",
    });
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const slug = form.slug.trim().toLowerCase();
    if (!/^[a-z0-9-]+$/.test(slug)) {
      onError("slug 仅允许小写字母、数字和连字符");
      return;
    }
    if (existingSlugs.includes(slug)) {
      onError("slug 已被占用");
      return;
    }
    setSubmitting(true);
    try {
      await api.createTenant({
        ...form,
        slug,
        // 联系资料可选: 空串归一为 undefined, 不污染后端。
        contactName: form.contactName?.trim() || undefined,
        contactPhone: form.contactPhone?.trim() || undefined,
        contactEmail: form.contactEmail?.trim() || undefined,
      });
      reset();
      await onCreated("用户已开通");
    } catch (err) {
      onError(err instanceof Error ? err.message : "开通失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="开通用户"
      description="创建用户并自动建立管理账号。"
      size="md"
    >
      <form id="create-tenant" onSubmit={submit} className="space-y-4">
        <Field label="子域名 slug" htmlFor="t-slug">
          <Input
            id="t-slug"
            value={form.slug}
            onChange={(e) => set("slug", e.target.value)}
            placeholder="acme"
            autoComplete="off"
            required
          />
        </Field>
        <Field label="用户名称" htmlFor="t-name">
          <Input
            id="t-name"
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder="Acme Industrial"
            required
          />
        </Field>
        <Field label="管理账号邮箱" htmlFor="t-email">
          <Input
            id="t-email"
            type="email"
            value={form.ownerEmail}
            onChange={(e) => set("ownerEmail", e.target.value)}
            placeholder="owner@acme.com"
            autoComplete="off"
            required
          />
        </Field>
        <Field label="管理账号初始密码" htmlFor="t-pass">
          <Input
            id="t-pass"
            type="text"
            value={form.ownerPassword}
            onChange={(e) => set("ownerPassword", e.target.value)}
            placeholder="至少 8 位"
            autoComplete="new-password"
            required
            minLength={6}
          />
        </Field>
        <Field label="套餐" htmlFor="t-plan">
          <Select
            id="t-plan"
            value={form.plan}
            onChange={(e) => set("plan", e.target.value)}
          >
            {PLAN_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="联系人" htmlFor="t-cname" hint="可选,销售/客服记录。">
          <Input
            id="t-cname"
            value={form.contactName ?? ""}
            onChange={(e) => set("contactName", e.target.value)}
            placeholder="联系人姓名"
            autoComplete="off"
          />
        </Field>
        <Field label="手机号" htmlFor="t-cphone" hint="可选。">
          <Input
            id="t-cphone"
            value={form.contactPhone ?? ""}
            onChange={(e) => set("contactPhone", e.target.value)}
            placeholder="如 13800138000"
            autoComplete="off"
          />
        </Field>
        <Field label="联系邮箱" htmlFor="t-cemail" hint="可选,可与管理账号邮箱不同。">
          <Input
            id="t-cemail"
            type="email"
            value={form.contactEmail ?? ""}
            onChange={(e) => set("contactEmail", e.target.value)}
            placeholder="contact@acme.com"
            autoComplete="off"
          />
        </Field>

        <div className="flex justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={onClose}
          >
            取消
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            开通
          </Button>
        </div>
      </form>
    </Modal>
  );
}
