"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Button, Input, Field, Select, Badge, Modal } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { PlatformAdminDto, CreatePlatformAdminDto, PlatformRole } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

const ROLE_LABEL: Record<PlatformRole, string> = {
  SUPER_ADMIN: "超级管理员",
  SALES: "销售",
  SUPPORT: "客服",
  BILLING: "计费",
};

const ROLE_TONE: Record<PlatformRole, BadgeTone> = {
  SUPER_ADMIN: "brand",
  SALES: "success",
  SUPPORT: "info",
  BILLING: "warning",
};

// Role options offered when creating staff. SALES is the common case (default).
const ROLE_OPTIONS: PlatformRole[] = ["SALES", "SUPPORT", "BILLING", "SUPER_ADMIN"];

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

export default function PlatformStaffPage() {
  const { platformRole, ready, user } = useAuth();
  const router = useRouter();

  // Page-level guard: only SUPER_ADMIN may manage staff. A non-super platform
  // role (e.g. SALES) that reaches this URL is bounced back to /platform.
  useEffect(() => {
    if (!ready) return;
    if (platformRole !== "SUPER_ADMIN") router.replace("/platform");
  }, [ready, platformRole, router]);

  const [admins, setAdmins] = useState<PlatformAdminDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<PlatformAdminDto | null>(null);
  const [deleteFor, setDeleteFor] = useState<PlatformAdminDto | null>(null);
  const { toast, flash } = useToast();

  // Match the logged-in super-admin by email so we can hint "can't delete self".
  const selfEmail = user?.email?.toLowerCase() ?? "";

  async function removeAdmin(admin: PlatformAdminDto) {
    setBusyId(admin.id);
    try {
      await api.deletePlatformAdmin(admin.id);
      setAdmins((prev) => prev.filter((a) => a.id !== admin.id));
      flash("员工已删除");
    } catch (err) {
      // 400 删自己 / 删最后一个超管 -> surface verbatim.
      flash(err instanceof Error ? err.message : "删除失败", "err");
    } finally {
      setBusyId(null);
      setDeleteFor(null);
    }
  }

  async function load() {
    setError(null);
    try {
      const list = await api.listPlatformAdmins();
      setAdmins(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载员工失败");
    }
  }

  useEffect(() => {
    if (platformRole !== "SUPER_ADMIN") return;
    load().finally(() => setLoading(false));
  }, [platformRole]);

  if (!ready || platformRole !== "SUPER_ADMIN") {
    return <Spinner />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Toast toast={toast} />

      <PageHeader
        title="员工管理"
        subtitle="为销售 / 客服 / 计费开设平台账号，并指定平台角色。"
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            新增员工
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
      ) : admins.length === 0 ? (
        <EmptyState title="还没有平台员工" hint="点击右上角「新增员工」创建第一个。" />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-text-soft">
                  <th className="px-4 py-3 font-medium">员工</th>
                  <th className="px-4 py-3 font-medium">角色</th>
                  <th className="px-4 py-3 font-medium">创建时间</th>
                  <th className="px-4 py-3 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((a) => {
                  const isSelf = a.email.toLowerCase() === selfEmail;
                  return (
                    <tr key={a.id} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-3">
                        <div className="font-medium text-text">{a.name || a.email}</div>
                        <div className="font-mono text-[11px] text-text-soft">{a.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={ROLE_TONE[a.role]}>{ROLE_LABEL[a.role]}</Badge>
                      </td>
                      <td className="px-4 py-3 text-text-soft">{fmtDate(a.createdAt)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busyId === a.id}
                            onClick={() => setResetFor(a)}
                          >
                            重置密码
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            loading={busyId === a.id && deleteFor?.id === a.id}
                            disabled={isSelf}
                            title={isSelf ? "不能删除自己" : undefined}
                            onClick={() => setDeleteFor(a)}
                          >
                            删除
                          </Button>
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

      <CreateStaffModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={async (msg) => {
          setCreateOpen(false);
          await load();
          flash(msg);
        }}
        onError={(msg) => flash(msg, "err")}
      />

      <ResetStaffPasswordModal
        admin={resetFor}
        onClose={() => setResetFor(null)}
        onDone={(msg) => {
          setResetFor(null);
          flash(msg);
        }}
        onError={(msg) => flash(msg, "err")}
      />

      <Modal
        open={!!deleteFor}
        onClose={() => setDeleteFor(null)}
        size="md"
        title="删除员工"
        description={deleteFor ? `删除平台员工「${deleteFor.name || deleteFor.email}」。` : undefined}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteFor(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="danger"
              loading={!!deleteFor && busyId === deleteFor.id}
              onClick={() => deleteFor && removeAdmin(deleteFor)}
            >
              确认删除
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-soft">该员工将立即失去平台后台访问权限。</p>
      </Modal>
    </div>
  );
}

function ResetStaffPasswordModal({
  admin,
  onClose,
  onDone,
  onError,
}: {
  admin: PlatformAdminDto | null;
  onClose: () => void;
  onDone: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [pw, setPw] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!admin) return;
    if (pw.length < 10) {
      onError("新密码至少 10 位");
      return;
    }
    setSubmitting(true);
    try {
      await api.resetPlatformAdminPassword(admin.id, { newPassword: pw });
      setPw("");
      onDone("密码已重置");
    } catch (err) {
      onError(err instanceof Error ? err.message : "重置失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={!!admin}
      onClose={() => {
        if (!submitting) {
          setPw("");
          onClose();
        }
      }}
      title="重置员工密码"
      description={admin ? `为「${admin.name || admin.email}」设置新密码。` : undefined}
      size="md"
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="新密码" htmlFor="sp-pass">
          <Input
            id="sp-pass"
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
            重置
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CreateStaffModal({
  open,
  onClose,
  onCreated,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (msg: string) => void | Promise<void>;
  onError: (msg: string) => void;
}) {
  const [form, setForm] = useState<CreatePlatformAdminDto>({
    email: "",
    password: "",
    name: "",
    role: "SALES",
  });
  const [submitting, setSubmitting] = useState(false);

  function set<K extends keyof CreatePlatformAdminDto>(key: K, value: CreatePlatformAdminDto[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function reset() {
    setForm({ email: "", password: "", name: "", role: "SALES" });
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = form.email.trim();
    if (!email) {
      onError("请填写邮箱");
      return;
    }
    if (form.password.length < 10) {
      onError("初始密码至少 10 位");
      return;
    }
    setSubmitting(true);
    try {
      await api.createPlatformAdmin({
        email,
        password: form.password,
        name: form.name?.trim() || undefined,
        role: form.role,
      });
      reset();
      await onCreated("员工已创建");
    } catch (err) {
      // Backend: 409 邮箱已存在 / 400 密码<10 — surface the message verbatim.
      onError(err instanceof Error ? err.message : "创建失败");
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
      title="新增员工"
      description="创建平台员工账号，密码至少 10 位。"
      size="md"
    >
      <form id="create-staff" onSubmit={submit} className="space-y-4">
        <Field label="邮箱" htmlFor="s-email">
          <Input
            id="s-email"
            type="email"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            placeholder="sales@company.com"
            autoComplete="off"
            required
          />
        </Field>
        <Field label="初始密码" htmlFor="s-pass">
          <Input
            id="s-pass"
            type="text"
            value={form.password}
            onChange={(e) => set("password", e.target.value)}
            placeholder="至少 10 位"
            autoComplete="new-password"
            required
            minLength={10}
          />
        </Field>
        <Field label="姓名（可选）" htmlFor="s-name">
          <Input
            id="s-name"
            value={form.name ?? ""}
            onChange={(e) => set("name", e.target.value)}
            placeholder="张三"
            autoComplete="off"
          />
        </Field>
        <Field label="平台角色" htmlFor="s-role">
          <Select
            id="s-role"
            value={form.role}
            onChange={(e) => set("role", e.target.value as PlatformRole)}
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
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
            创建
          </Button>
        </div>
      </form>
    </Modal>
  );
}
