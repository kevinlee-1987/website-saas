"use client";

import { useEffect, useState } from "react";
import { Card, Button, Badge, Modal, Field, Input, Select } from "@site-builder/ui";
import { api } from "@/lib/api";
import type {
  CustomerDto,
  CustomerGroupDto,
  CreateCustomerDto,
  UpdateCustomerDto,
  CustomerStatus,
} from "@/lib/api";
import type { BadgeTone } from "@site-builder/ui";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";

const STATUS_LABEL: Record<CustomerStatus, string> = { ACTIVE: "启用", DISABLED: "停用" };
const STATUS_TONE: Record<CustomerStatus, BadgeTone> = { ACTIVE: "success", DISABLED: "neutral" };

export default function CustomersPage() {
  const { toast, flash } = useToast();
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [groups, setGroups] = useState<CustomerGroupDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editFor, setEditFor] = useState<CustomerDto | null>(null);
  const [eraseFor, setEraseFor] = useState<CustomerDto | null>(null);
  const [erasing, setErasing] = useState(false);

  async function load() {
    const [cs, gs] = await Promise.all([api.listCustomers(), api.listCustomerGroups()]);
    setCustomers(cs);
    setGroups(gs);
  }

  useEffect(() => {
    load()
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  return (
    <RoleGate minRoles={["OWNER", "ADMIN"]}>
      <div className="mx-auto max-w-4xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="买家账号"
          subtitle="后台创建买家（无公开注册）。买家用邮箱 + 密码登录采购门户。"
          actions={<Button onClick={() => setCreateOpen(true)}>+ 新建买家</Button>}
        />

        {loading ? (
          <Spinner />
        ) : customers.length === 0 ? (
          <EmptyState title="还没有买家" hint="点击右上角创建第一个买家账号。" />
        ) : (
          <Card className="divide-y divide-border">
            {customers.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-text">{c.name || c.email}</span>
                    <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
                    {c.groupName && <Badge tone="brand">{c.groupName}</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-text-soft">
                    {c.email} · 创建于 {new Date(c.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setEditFor(c)}>
                  编辑
                </Button>
                <Button size="sm" variant="danger" onClick={() => setEraseFor(c)}>
                  抹除
                </Button>
              </div>
            ))}
          </Card>
        )}
      </div>

      <Modal
        open={!!eraseFor}
        onClose={() => setEraseFor(null)}
        size="md"
        title="抹除买家账号"
        description="不可逆:删除该买家账号,并抹除其历史询价中的姓名/邮箱(GDPR/PIPL 删除权)。"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setEraseFor(null)}>
              取消
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={erasing}
              onClick={async () => {
                if (!eraseFor) return;
                setErasing(true);
                try {
                  await api.eraseCustomer(eraseFor.id);
                  setCustomers((cs) => cs.filter((x) => x.id !== eraseFor.id));
                  flash("买家已抹除,历史询价个人数据已清除");
                  setEraseFor(null);
                } catch (e) {
                  flash((e as Error).message, "err");
                } finally {
                  setErasing(false);
                }
              }}
            >
              确认抹除
            </Button>
          </>
        }
      >
        <p className="text-sm text-text">
          将永久删除买家 <span className="font-medium">{eraseFor?.name || eraseFor?.email}</span>
          (<span className="font-mono text-xs">{eraseFor?.email}</span>)。此操作不可撤销。
        </p>
      </Modal>

      <CreateModal
        open={createOpen}
        groups={groups}
        onClose={() => setCreateOpen(false)}
        onCreated={(c) => {
          setCustomers((cs) => [c, ...cs]);
          setCreateOpen(false);
          flash("买家已创建");
        }}
        onError={(m) => flash(m, "err")}
      />

      <EditModal
        customer={editFor}
        groups={groups}
        onClose={() => setEditFor(null)}
        onSaved={(c, msg) => {
          setCustomers((cs) => cs.map((x) => (x.id === c.id ? c : x)));
          setEditFor(null);
          flash(msg);
        }}
        onError={(m) => flash(m, "err")}
      />
    </RoleGate>
  );
}

function CreateModal({
  open,
  groups,
  onClose,
  onCreated,
  onError,
}: {
  open: boolean;
  groups: CustomerGroupDto[];
  onClose: () => void;
  onCreated: (c: CustomerDto) => void;
  onError: (m: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [groupId, setGroupId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setEmail("");
      setName("");
      setPassword("");
      setGroupId("");
    }
  }, [open]);

  async function create() {
    if (!email.trim()) return onError("邮箱必填");
    if (password.length < 8) return onError("密码至少 8 位");
    const dto: CreateCustomerDto = {
      email: email.trim(),
      name: name.trim() || undefined,
      password,
      groupId: groupId || undefined,
    };
    setBusy(true);
    try {
      onCreated(await api.createCustomer(dto));
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="新建买家"
      description="买家凭此邮箱与密码登录采购门户。"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button onClick={create} loading={busy}>
            创建
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="邮箱">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="buyer@acme.com" />
          </Field>
          <Field label="名称">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme 采购部" />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="初始密码" hint="至少 8 位">
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </Field>
          <Field label="分组">
            <Select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">不分组（基础价）</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function EditModal({
  customer,
  groups,
  onClose,
  onSaved,
  onError,
}: {
  customer: CustomerDto | null;
  groups: CustomerGroupDto[];
  onClose: () => void;
  onSaved: (c: CustomerDto, msg: string) => void;
  onError: (m: string) => void;
}) {
  const [name, setName] = useState("");
  const [groupId, setGroupId] = useState("");
  const [status, setStatus] = useState<CustomerStatus>("ACTIVE");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (customer) {
      setName(customer.name ?? "");
      setGroupId(customer.groupId ?? "");
      setStatus(customer.status);
      setNewPassword("");
    }
  }, [customer]);

  if (!customer) return null;

  async function save() {
    if (!customer) return;
    if (newPassword && newPassword.length < 8) return onError("新密码至少 8 位");
    const dto: UpdateCustomerDto = {
      name: name.trim() || undefined,
      // groupId: null 显式移出分组;有值则切组。
      groupId: groupId ? groupId : null,
      status,
    };
    if (newPassword) dto.password = newPassword;
    setBusy(true);
    try {
      const u = await api.updateCustomer(customer.id, dto);
      onSaved(u, newPassword ? "买家已更新，密码已重置" : "买家已更新");
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={!!customer}
      onClose={onClose}
      title="编辑买家"
      description={customer.email}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button onClick={save} loading={busy}>
            保存
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="名称">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="分组">
            <Select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">不分组（基础价）</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="状态">
            <Select value={status} onChange={(e) => setStatus(e.target.value as CustomerStatus)}>
              <option value="ACTIVE">启用</option>
              <option value="DISABLED">停用</option>
            </Select>
          </Field>
          <Field label="重置密码" hint="留空则不修改，至少 8 位">
            <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••••" />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
