"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, Button, Badge, Modal, Field, Input, Select, Textarea } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { SignupApplicationDto, SignupApplicationStatus, TenantPlan } from "@/lib/api";
import { TENANT_PLANS } from "@/lib/api";
import { SITE_PLANS } from "@contracts/commercial-pricing";
import { INDUSTRIES } from "@/lib/showcase/catalog";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

const STATUS_LABEL: Record<SignupApplicationStatus, string> = {
  PENDING: "待处理",
  CONTACTED: "已联系",
  ACTIVATED: "已开通",
  REJECTED: "已拒绝",
};
const STATUS_TONE: Record<SignupApplicationStatus, BadgeTone> = {
  PENDING: "warning",
  CONTACTED: "info",
  ACTIVATED: "success",
  REJECTED: "danger",
};

// 过滤页签: 默认只看待处理。
const FILTERS: { key: SignupApplicationStatus | "ALL"; label: string }[] = [
  { key: "PENDING", label: "待处理" },
  { key: "CONTACTED", label: "已联系" },
  { key: "ACTIVATED", label: "已开通" },
  { key: "REJECTED", label: "已拒绝" },
  { key: "ALL", label: "全部" },
];

const SLUG_RE = /^[a-z0-9-]{1,63}$/;
const PLAN_OPTIONS = [...TENANT_PLANS];

function fmtDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function industryLabel(slug: string): string {
  if (slug === "other") return "其他";
  return INDUSTRIES.find((d) => d.slug === slug)?.label ?? slug;
}

function planLabel(key: string | null): string {
  if (!key) return "先咨询";
  return SITE_PLANS.find((p) => p.key === key)?.name ?? key;
}

function isTenantPlan(v: string | null): v is TenantPlan {
  return v != null && (TENANT_PLANS as readonly string[]).includes(v);
}

// 邮箱 @ 前部分做 slug 化: 小写、非 [a-z0-9-] 转 -、去首尾 -、截 63。
function slugFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  return local
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63)
    .replace(/-+$/g, "");
}

// 16 位随机强口令: 大写 + 小写 + 数字各至少一位, 去掉易混淆字符 (0O1lI)。
function generateInitialPassword(length = 16): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const all = upper + lower + digits;
  const rnd = new Uint32Array(length * 2);
  crypto.getRandomValues(rnd);
  const chars = Array.from({ length }, (_, i) => {
    const pool = i === 0 ? upper : i === 1 ? lower : i === 2 ? digits : all;
    return pool[rnd[i] % pool.length];
  });
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rnd[length + i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

interface ActivateForm {
  slug: string;
  name: string;
  ownerPassword: string;
  plan: TenantPlan;
  contactName: string;
  contactPhone: string;
  note: string;
}

export default function PlatformApplicationsPage() {
  const { platformRole, ready } = useAuth();
  const router = useRouter();
  const { toast, flash } = useToast();

  // 页面级门控: 后端 GET/PATCH 允许 SUPER_ADMIN / SALES / BILLING; 开通只给 SUPER_ADMIN / SALES。
  const allowed =
    platformRole === "SUPER_ADMIN" || platformRole === "SALES" || platformRole === "BILLING";
  const canActivate = platformRole === "SUPER_ADMIN" || platformRole === "SALES";
  useEffect(() => {
    if (!ready) return;
    if (!allowed) router.replace("/platform");
  }, [ready, allowed, router]);

  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("PENDING");
  const [rows, setRows] = useState<SignupApplicationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // 三个弹窗: 标记已联系(备注可选) / 拒绝(备注必填) / 开通(建租户)。
  const [contactFor, setContactFor] = useState<SignupApplicationDto | null>(null);
  const [contactNote, setContactNote] = useState("");
  const [rejectFor, setRejectFor] = useState<SignupApplicationDto | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [activateFor, setActivateFor] = useState<SignupApplicationDto | null>(null);
  const [activateForm, setActivateForm] = useState<ActivateForm | null>(null);

  async function load() {
    setError(null);
    try {
      const status: SignupApplicationStatus | undefined = filter === "ALL" ? undefined : filter;
      setRows(await api.listSignupApplications(status));
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载失败");
    }
  }

  useEffect(() => {
    if (!allowed) return;
    setLoading(true);
    load().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, filter]);

  function openContact(r: SignupApplicationDto) {
    setContactFor(r);
    setContactNote(r.note ?? "");
  }

  async function confirmContact() {
    if (!contactFor) return;
    setBusyId(contactFor.id);
    try {
      const note = contactNote.trim();
      await api.updateSignupApplication(contactFor.id, {
        status: "CONTACTED",
        ...(note ? { note } : {}),
      });
      flash("已标记为已联系");
      setContactFor(null);
      await load();
    } catch (err) {
      flash(err instanceof Error ? err.message : "操作失败", "err");
    } finally {
      setBusyId(null);
    }
  }

  function openReject(r: SignupApplicationDto) {
    setRejectFor(r);
    setRejectNote("");
  }

  async function confirmReject() {
    if (!rejectFor) return;
    const note = rejectNote.trim();
    if (note.length < 2) {
      flash("拒绝原因至少 2 个字", "err");
      return;
    }
    setBusyId(rejectFor.id);
    try {
      await api.updateSignupApplication(rejectFor.id, { status: "REJECTED", note });
      flash("已拒绝该申请");
      setRejectFor(null);
      await load();
    } catch (err) {
      flash(err instanceof Error ? err.message : "操作失败", "err");
    } finally {
      setBusyId(null);
    }
  }

  function openActivate(r: SignupApplicationDto) {
    setActivateFor(r);
    setActivateForm({
      slug: slugFromEmail(r.email),
      name: r.companyName,
      ownerPassword: generateInitialPassword(),
      plan: isTenantPlan(r.planIntent) ? r.planIntent : "free",
      contactName: r.contactName,
      contactPhone: r.phone ?? "",
      note: "",
    });
  }

  function setActivate<K extends keyof ActivateForm>(key: K, value: ActivateForm[K]) {
    setActivateForm((f) => (f ? { ...f, [key]: value } : f));
  }

  async function copyPassword() {
    if (!activateForm) return;
    try {
      await navigator.clipboard.writeText(activateForm.ownerPassword);
      flash("初始口令已复制");
    } catch {
      flash("复制失败，请手动选中复制", "err");
    }
  }

  async function confirmActivate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!activateFor || !activateForm) return;
    const slug = activateForm.slug.trim().toLowerCase();
    if (!SLUG_RE.test(slug)) {
      flash("slug 仅允许小写字母、数字和连字符，1–63 位", "err");
      return;
    }
    if (!activateForm.name.trim()) {
      flash("请填写用户名称", "err");
      return;
    }
    if (activateForm.ownerPassword.length < 10) {
      flash("初始口令至少 10 位", "err");
      return;
    }
    setBusyId(activateFor.id);
    try {
      await api.activateSignupApplication(activateFor.id, {
        slug,
        name: activateForm.name.trim(),
        ownerPassword: activateForm.ownerPassword,
        plan: activateForm.plan,
        contactName: activateForm.contactName.trim() || undefined,
        contactPhone: activateForm.contactPhone.trim() || undefined,
        note: activateForm.note.trim() || undefined,
      });
      flash(`已开通，租户 ${slug}`);
      setActivateFor(null);
      setActivateForm(null);
      await load();
    } catch (err) {
      flash(err instanceof Error ? err.message : "开通失败", "err");
    } finally {
      setBusyId(null);
    }
  }

  if (!ready || !allowed) return <Spinner />;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="开通申请"
        subtitle="处理从官网提交的开通申请。先联系确认套餐与服务时间，收款核实后再开通；系统不会自动扣款。"
        actions={
          <Button size="sm" variant="secondary" onClick={() => load()} disabled={loading}>
            刷新
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={
              "rounded-lg border px-3 py-1.5 text-sm transition-colors " +
              (filter === f.key
                ? "border-brand bg-brand/10 text-text"
                : "border-border bg-surface-2 text-text-soft hover:border-brand hover:text-text")
            }
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Spinner />
      ) : error ? (
        <Card inset className="space-y-3 text-center">
          <p className="text-sm text-red-400">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => load()}>
            重试
          </Button>
        </Card>
      ) : rows.length === 0 ? (
        <Card inset>
          <p className="py-8 text-center text-sm text-text-soft">
            {filter === "PENDING" ? "暂无待处理的开通申请。" : "暂无符合条件的申请。"}
          </p>
        </Card>
      ) : (
        <Card inset className="space-y-0 p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-text-soft">
                  <th className="px-4 py-3 font-medium">提交时间</th>
                  <th className="px-4 py-3 font-medium">公司</th>
                  <th className="px-4 py-3 font-medium">行业</th>
                  <th className="px-4 py-3 font-medium">联系人</th>
                  <th className="px-4 py-3 font-medium">套餐意向</th>
                  <th className="px-4 py-3 font-medium">来源经销商</th>
                  <th className="px-4 py-3 font-medium">状态</th>
                  <th className="px-4 py-3 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const open = r.status === "PENDING" || r.status === "CONTACTED";
                  return (
                    <tr key={r.id} className="border-b border-border/60 align-top last:border-0">
                      <td className="whitespace-nowrap px-4 py-3 text-text-soft">{fmtDateTime(r.createdAt)}</td>
                      <td className="px-4 py-3">
                        <p className="text-text">{r.companyName}</p>
                        {r.businessDesc && (
                          <p className="mt-0.5 max-w-[16rem] truncate text-xs text-text-soft" title={r.businessDesc}>
                            {r.businessDesc}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-text-soft">{industryLabel(r.industry)}</td>
                      <td className="px-4 py-3">
                        <p className="text-text">{r.contactName}</p>
                        <p className="font-mono text-xs text-text-soft">{r.email}</p>
                        {r.phone && <p className="font-mono text-xs text-text-soft">{r.phone}</p>}
                        {r.wechat && <p className="text-xs text-text-soft">微信 {r.wechat}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-text-soft">{planLabel(r.planIntent)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-text-soft">
                        {r.reseller ? (
                          <span title={r.reseller.slug}>{r.reseller.name}</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                        {r.status === "ACTIVATED" && r.tenantSlug && (
                          <p className="mt-1 font-mono text-xs">
                            <Link href="/platform" className="text-brand underline underline-offset-2">
                              {r.tenantSlug}
                            </Link>
                          </p>
                        )}
                        {r.status === "REJECTED" && r.note && (
                          <p className="mt-1 max-w-[12rem] truncate text-xs text-text-soft" title={r.note}>
                            {r.note}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {open ? (
                          <div className="flex flex-wrap justify-end gap-2">
                            {r.status === "PENDING" && (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={busyId === r.id}
                                onClick={() => openContact(r)}
                              >
                                标记已联系
                              </Button>
                            )}
                            {canActivate && (
                              <Button size="sm" loading={busyId === r.id} onClick={() => openActivate(r)}>
                                开通
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={busyId === r.id}
                              onClick={() => openReject(r)}
                            >
                              拒绝
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-text-soft">
                            {r.reviewedAt ? fmtDateTime(r.reviewedAt) : "已处理"}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 标记已联系 */}
      <Modal
        open={contactFor != null}
        onClose={() => setContactFor(null)}
        title="标记为已联系"
        description={contactFor ? `${contactFor.companyName} · ${contactFor.contactName}` : undefined}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setContactFor(null)}>
              取消
            </Button>
            <Button size="sm" loading={contactFor != null && busyId === contactFor.id} onClick={confirmContact}>
              确认
            </Button>
          </div>
        }
      >
        <Field label="备注" hint="可选。记录沟通结果、约定的套餐或下一步。">
          <Textarea rows={3} value={contactNote} onChange={(e) => setContactNote(e.target.value)} />
        </Field>
      </Modal>

      {/* 拒绝 */}
      <Modal
        open={rejectFor != null}
        onClose={() => setRejectFor(null)}
        title="拒绝申请"
        description={rejectFor ? `${rejectFor.companyName} · ${rejectFor.contactName}` : undefined}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setRejectFor(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="danger"
              loading={rejectFor != null && busyId === rejectFor.id}
              onClick={confirmReject}
            >
              确认拒绝
            </Button>
          </div>
        }
      >
        <Field label="拒绝原因" hint="必填，至少 2 个字，仅平台内部可见。">
          <Textarea rows={3} value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} />
        </Field>
      </Modal>

      {/* 开通: 建租户 + 回写 ACTIVATED */}
      <Modal
        open={activateFor != null && activateForm != null}
        onClose={() => {
          if (busyId == null) {
            setActivateFor(null);
            setActivateForm(null);
          }
        }}
        title="开通用户"
        description="按申请资料建立用户与管理账号。管理账号邮箱固定为申请邮箱。"
        size="md"
      >
        {activateFor && activateForm && (
          <form id="activate-application" onSubmit={confirmActivate} className="space-y-4">
            <Field label="子域名 slug" htmlFor="a-slug" hint="小写字母、数字和连字符，1–63 位。">
              <Input
                id="a-slug"
                value={activateForm.slug}
                onChange={(e) => setActivate("slug", e.target.value)}
                autoComplete="off"
                required
              />
            </Field>
            <Field label="用户名称" htmlFor="a-name">
              <Input
                id="a-name"
                value={activateForm.name}
                onChange={(e) => setActivate("name", e.target.value)}
                required
              />
            </Field>
            <Field label="管理账号邮箱" htmlFor="a-email" hint="取自申请，不可修改。">
              <Input id="a-email" value={activateFor.email} readOnly className="opacity-70" />
            </Field>
            <Field label="管理账号初始口令" htmlFor="a-pass">
              <div className="flex gap-2">
                <Input
                  id="a-pass"
                  type="text"
                  value={activateForm.ownerPassword}
                  onChange={(e) => setActivate("ownerPassword", e.target.value)}
                  autoComplete="new-password"
                  className="font-mono"
                  required
                  minLength={10}
                />
                <Button type="button" size="md" variant="secondary" onClick={copyPassword}>
                  复制
                </Button>
                <Button
                  type="button"
                  size="md"
                  variant="ghost"
                  onClick={() => setActivate("ownerPassword", generateInitialPassword())}
                >
                  重新生成
                </Button>
              </div>
            </Field>
            <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs leading-6 text-text-soft">
              请通过安全渠道把初始口令交给客户，并提醒登录后修改。
            </p>
            <Field label="套餐" htmlFor="a-plan" hint="默认取申请的套餐意向。">
              <Select
                id="a-plan"
                value={activateForm.plan}
                onChange={(e) => setActivate("plan", e.target.value as TenantPlan)}
              >
                {PLAN_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {planLabel(p)} ({p})
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="联系人" htmlFor="a-cname" hint="可选。">
                <Input
                  id="a-cname"
                  value={activateForm.contactName}
                  onChange={(e) => setActivate("contactName", e.target.value)}
                  autoComplete="off"
                />
              </Field>
              <Field label="手机号" htmlFor="a-cphone" hint="可选。">
                <Input
                  id="a-cphone"
                  value={activateForm.contactPhone}
                  onChange={(e) => setActivate("contactPhone", e.target.value)}
                  autoComplete="off"
                />
              </Field>
            </div>
            <Field label="备注" htmlFor="a-note" hint="可选。如收款流水号、约定的服务起止时间。">
              <Textarea
                id="a-note"
                rows={2}
                value={activateForm.note}
                onChange={(e) => setActivate("note", e.target.value)}
              />
            </Field>
            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busyId != null}
                onClick={() => {
                  setActivateFor(null);
                  setActivateForm(null);
                }}
              >
                取消
              </Button>
              <Button type="submit" size="sm" loading={busyId === activateFor.id}>
                确认开通
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Toast toast={toast} />
    </div>
  );
}
