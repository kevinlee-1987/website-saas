"use client";

import { useEffect, useState } from "react";
import { Card, Button, Input, Field, Select, Badge, Modal, Table, TableHead, TableBody, Th, Tr, Td, Skeleton } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { MemberDto, TenantRole, InviteMemberDto } from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { PageHeader, EmptyState } from "@/components/admin/PageHeader";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

const ROLE_LABEL: Record<TenantRole, string> = {
  OWNER: "所有者",
  ADMIN: "管理员",
  EDITOR: "编辑",
  VIEWER: "访客",
};

const ROLE_TONE: Record<TenantRole, BadgeTone> = {
  OWNER: "brand",
  ADMIN: "info",
  EDITOR: "success",
  VIEWER: "neutral",
};

// Roles assignable via invite / role-change. OWNER is intentionally excluded —
// the backend rejects setting OWNER through these endpoints.
const ASSIGNABLE: TenantRole[] = ["ADMIN", "EDITOR", "VIEWER"];

export default function MembersPage() {
  return (
    <RoleGate minRoles={["OWNER"]}>
      <MembersInner />
    </RoleGate>
  );
}

function MembersInner() {
  const [members, setMembers] = useState<MemberDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { toast, flash } = useToast();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [resetFor, setResetFor] = useState<MemberDto | null>(null);
  const [removeFor, setRemoveFor] = useState<MemberDto | null>(null);

  async function load() {
    setError(null);
    try {
      setMembers(await api.listMembers());
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载成员失败");
    }
  }

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, []);

  async function changeRole(member: MemberDto, role: TenantRole) {
    if (role === member.role) return;
    setBusyId(member.membershipId);
    try {
      // Backend may return a partial member (membershipId + role only); merge it
      // onto the existing row so email/name aren't dropped from the table.
      const updated = await api.updateMemberRole({ membershipId: member.membershipId, role });
      setMembers((prev) =>
        prev.map((m) => (m.membershipId === member.membershipId ? { ...m, ...updated } : m)),
      );
      flash("角色已更新");
    } catch (err) {
      flash(err instanceof Error ? err.message : "更新失败", "err");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(member: MemberDto) {
    setBusyId(member.membershipId);
    try {
      await api.removeMember(member.membershipId);
      setMembers((prev) => prev.filter((m) => m.membershipId !== member.membershipId));
      flash("成员已移除");
    } catch (err) {
      // 移除最后一个 OWNER -> backend 400, surfaced verbatim.
      flash(err instanceof Error ? err.message : "移除失败", "err");
    } finally {
      setBusyId(null);
      setRemoveFor(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Toast toast={toast} />

      <PageHeader
        title="成员"
        subtitle="邀请成员、调整角色、重置密码或移除成员。"
        actions={
          <Button size="sm" onClick={() => setInviteOpen(true)}>
            邀请成员
          </Button>
        }
      />

      {loading ? (
        <Card className="space-y-3 p-5">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-48" />
              </div>
              <Skeleton className="h-8 w-32" />
              <Skeleton className="h-8 w-40" />
            </div>
          ))}
        </Card>
      ) : error ? (
        <Card inset className="space-y-3 text-center">
          <p className="text-sm text-red-400">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => load()}>
            重试
          </Button>
        </Card>
      ) : members.length === 0 ? (
        <EmptyState title="还没有成员" hint="点击右上角「邀请成员」添加第一个。" />
      ) : (
        <Card className="overflow-hidden p-0">
          <Table>
            <TableHead>
              <Th>成员</Th>
              <Th>角色</Th>
              <Th align="right">操作</Th>
            </TableHead>
            <TableBody>
              {members.map((m) => {
                const isOwner = m.role === "OWNER";
                const busy = busyId === m.membershipId;
                return (
                  <Tr key={m.membershipId}>
                    <Td>
                      <div className="font-medium text-text">{m.name || m.email}</div>
                      <div className="font-mono text-[11px] text-text-soft">{m.email}</div>
                    </Td>
                    <Td>
                      {isOwner ? (
                        <Badge tone={ROLE_TONE.OWNER}>{ROLE_LABEL.OWNER}</Badge>
                      ) : (
                        <Select
                          value={m.role}
                          disabled={busy}
                          onChange={(e) => changeRole(m, e.target.value as TenantRole)}
                          className="h-8 w-32 text-xs"
                        >
                          {ASSIGNABLE.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABEL[r]}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => setResetFor(m)}
                        >
                          重置密码
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          loading={busy && removeFor?.membershipId === m.membershipId}
                          disabled={isOwner}
                          title={isOwner ? "不可移除所有者" : undefined}
                          onClick={() => setRemoveFor(m)}
                        >
                          移除
                        </Button>
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      <ComplianceCard onError={(m) => flash(m, "err")} onDone={(m) => flash(m)} />

      <InviteModal
        open={inviteOpen}
        existingEmails={members.map((m) => m.email.toLowerCase())}
        onClose={() => setInviteOpen(false)}
        onInvited={async (msg) => {
          setInviteOpen(false);
          await load();
          flash(msg);
        }}
        onError={(msg) => flash(msg, "err")}
      />

      <ResetPasswordModal
        member={resetFor}
        onClose={() => setResetFor(null)}
        onDone={(msg) => {
          setResetFor(null);
          flash(msg);
        }}
        onError={(msg) => flash(msg, "err")}
      />

      <Modal
        open={!!removeFor}
        onClose={() => setRemoveFor(null)}
        size="md"
        title="移除成员"
        description={removeFor ? `将「${removeFor.name || removeFor.email}」移出该租户。` : undefined}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setRemoveFor(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="danger"
              loading={!!removeFor && busyId === removeFor.membershipId}
              onClick={() => removeFor && remove(removeFor)}
            >
              确认移除
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-soft">该成员将立即失去对此租户的访问权限。</p>
      </Modal>
    </div>
  );
}

function InviteModal({
  open,
  existingEmails,
  onClose,
  onInvited,
  onError,
}: {
  open: boolean;
  existingEmails: string[];
  onClose: () => void;
  onInvited: (msg: string) => void | Promise<void>;
  onError: (msg: string) => void;
}) {
  const [form, setForm] = useState<InviteMemberDto>({ email: "", role: "EDITOR", initialPassword: "" });
  const [submitting, setSubmitting] = useState(false);

  function set<K extends keyof InviteMemberDto>(key: K, value: InviteMemberDto[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function reset() {
    setForm({ email: "", role: "EDITOR", initialPassword: "" });
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = form.email.trim();
    if (!email) {
      onError("请填写邮箱");
      return;
    }
    if (existingEmails.includes(email.toLowerCase())) {
      onError("该邮箱已是成员");
      return;
    }
    // 新用户必填初始密码 (>=10) —— 后端会对新用户 400 校验，这里前置拦一道。
    if ((form.initialPassword ?? "").length < 10) {
      onError("新用户初始密码至少 10 位");
      return;
    }
    setSubmitting(true);
    try {
      await api.inviteMember({ email, role: form.role, initialPassword: form.initialPassword });
      reset();
      await onInvited("成员已邀请");
    } catch (err) {
      // 409 邮箱已存在 / 400 密码校验 -> surface verbatim.
      onError(err instanceof Error ? err.message : "邀请失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) {
          reset();
          onClose();
        }
      }}
      title="邀请成员"
      description="为新成员设置邮箱、角色与初始密码。"
      size="md"
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="邮箱" htmlFor="m-email">
          <Input
            id="m-email"
            type="email"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            placeholder="member@company.com"
            autoComplete="off"
            required
          />
        </Field>
        <Field label="角色" htmlFor="m-role">
          <Select id="m-role" value={form.role} onChange={(e) => set("role", e.target.value as TenantRole)}>
            {ASSIGNABLE.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="初始密码"
          htmlFor="m-pass"
          hint="新用户必填，至少 10 位；成员可登录后自行修改。已存在的用户将忽略此项。"
        >
          <Input
            id="m-pass"
            type="text"
            value={form.initialPassword ?? ""}
            onChange={(e) => set("initialPassword", e.target.value)}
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
            邀请
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({
  member,
  onClose,
  onDone,
  onError,
}: {
  member: MemberDto | null;
  onClose: () => void;
  onDone: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [pw, setPw] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!member) return;
    if (pw.length < 10) {
      onError("新密码至少 10 位");
      return;
    }
    setSubmitting(true);
    try {
      await api.resetMemberPassword({ membershipId: member.membershipId, newPassword: pw });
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
      open={!!member}
      onClose={() => {
        if (!submitting) {
          setPw("");
          onClose();
        }
      }}
      title="重置成员密码"
      description={member ? `为「${member.name || member.email}」设置新密码。` : undefined}
      size="md"
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="新密码" htmlFor="rp-pass">
          <Input
            id="rp-pass"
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

// 数据与合规:租户数据导出(OWNER)。买家删除在「买家账号」页。
function ComplianceCard({
  onError,
  onDone,
}: {
  onError: (m: string) => void;
  onDone: (m: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  async function exportData() {
    setBusy(true);
    try {
      const data = await api.exportTenantData();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tenant-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onDone("数据已导出");
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card inset className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-text">数据与合规</h3>
        <p className="mt-0.5 text-xs text-text-soft">
          导出本站持有的个人数据（成员、买家账号、询价、表单提交）为 JSON，用于数据访问 /
          可携带权。买家账号的删除（被遗忘权）在「买家账号」页操作。
        </p>
      </div>
      <Button size="sm" variant="secondary" loading={busy} onClick={exportData}>
        导出本站数据（JSON）
      </Button>
    </Card>
  );
}
