"use client";

import { useEffect, useState } from "react";
import { Card, Button, Input, Field, Badge, Modal } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { DomainDto, DomainStatus } from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

const STATUS_LABEL: Record<DomainStatus, string> = {
  PENDING: "待验证",
  ACTIVE: "已生效",
  ERROR: "错误",
};

const STATUS_TONE: Record<DomainStatus, BadgeTone> = {
  PENDING: "warning",
  ACTIVE: "success",
  ERROR: "danger",
};

// Loose FQDN guard for the add form. The backend (and CF) validate authoritatively;
// this just blocks obvious typos (missing dot, spaces, scheme/path) before the POST.
function isFqdn(host: string): boolean {
  return /^(?=.{1,253}$)(?!-)([a-z0-9-]{1,63})(\.[a-z0-9-]{1,63})+$/i.test(host) && !host.endsWith("-");
}

export default function DomainsPage() {
  return (
    <RoleGate minRoles={["OWNER", "ADMIN"]}>
      <DomainsInner />
    </RoleGate>
  );
}

function DomainsInner() {
  const [domains, setDomains] = useState<DomainDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { toast, flash } = useToast();

  const [addOpen, setAddOpen] = useState(false);
  const [deleteFor, setDeleteFor] = useState<DomainDto | null>(null);

  async function load() {
    setError(null);
    try {
      setDomains(await api.listDomains());
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载域名失败");
    }
  }

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, []);

  async function refresh(domain: DomainDto) {
    setBusyId(domain.id);
    try {
      const updated = await api.refreshDomain(domain.id);
      setDomains((prev) => prev.map((d) => (d.id === domain.id ? updated : d)));
      flash(`状态已刷新：${STATUS_LABEL[updated.status]}`);
    } catch (err) {
      flash(err instanceof Error ? err.message : "刷新失败", "err");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(domain: DomainDto) {
    setBusyId(domain.id);
    try {
      await api.deleteDomain(domain.id);
      setDomains((prev) => prev.filter((d) => d.id !== domain.id));
      flash("域名已删除");
    } catch (err) {
      flash(err instanceof Error ? err.message : "删除失败", "err");
    } finally {
      setBusyId(null);
      setDeleteFor(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Toast toast={toast} />

      <PageHeader
        title="域名"
        subtitle="绑定自定义域名，将访客流量指向你的站点。"
        actions={
          <Button size="sm" onClick={() => setAddOpen(true)}>
            添加域名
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
      ) : domains.length === 0 ? (
        <EmptyState title="还没有自定义域名" hint="点击右上角「添加域名」绑定第一个。" />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-text-soft">
                  <th className="px-4 py-3 font-medium">域名</th>
                  <th className="px-4 py-3 font-medium">状态</th>
                  <th className="px-4 py-3 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {domains.map((d) => {
                  const busy = busyId === d.id;
                  return (
                    <tr key={d.id} className="border-b border-border/60 last:border-0 align-top">
                      <td className="px-4 py-3">
                        <div className="font-medium text-text">{d.hostname}</div>
                        {d.cnameTarget && (
                          <div className="mt-0.5 font-mono text-[11px] text-text-soft">
                            CNAME → {d.cnameTarget}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <Badge tone={STATUS_TONE[d.status]}>{STATUS_LABEL[d.status]}</Badge>
                          {d.sslStatus && (
                            <span className="font-mono text-[10px] text-text-soft">
                              SSL: {d.sslStatus}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busy && deleteFor?.id !== d.id}
                            disabled={busy}
                            onClick={() => refresh(d)}
                          >
                            刷新状态
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busy}
                            onClick={() => setDeleteFor(d)}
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

      <AddDomainModal
        open={addOpen}
        existingHosts={domains.map((d) => d.hostname.toLowerCase())}
        onClose={() => setAddOpen(false)}
        onAdded={(created) => {
          setDomains((prev) => [created, ...prev]);
          flash("域名已添加，请按引导配置 DNS");
        }}
        onError={(msg) => flash(msg, "err")}
      />

      <Modal
        open={!!deleteFor}
        onClose={() => setDeleteFor(null)}
        size="md"
        title="删除域名"
        description={deleteFor ? `将解绑「${deleteFor.hostname}」。` : undefined}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteFor(null)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="danger"
              loading={!!deleteFor && busyId === deleteFor.id}
              onClick={() => deleteFor && remove(deleteFor)}
            >
              确认删除
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-soft">
          删除后该域名将不再指向你的站点，证书也会一并注销。此操作不可撤销。
        </p>
      </Modal>
    </div>
  );
}

function AddDomainModal({
  open,
  existingHosts,
  onClose,
  onAdded,
  onError,
}: {
  open: boolean;
  existingHosts: string[];
  onClose: () => void;
  onAdded: (created: DomainDto) => void;
  onError: (msg: string) => void;
}) {
  const [hostname, setHostname] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // After a successful POST we keep the created domain in-modal to surface the
  // DNS (CNAME) setup guidance prominently before the operator closes it.
  const [created, setCreated] = useState<DomainDto | null>(null);

  function reset() {
    setHostname("");
    setCreated(null);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const host = hostname.trim().toLowerCase();
    if (!isFqdn(host)) {
      onError("请输入合法的域名（如 www.acme.com，不含 http:// 或路径）");
      return;
    }
    if (existingHosts.includes(host)) {
      onError("该域名已绑定");
      return;
    }
    setSubmitting(true);
    try {
      const dto = await api.addDomain({ hostname: host });
      onAdded(dto);
      setCreated(dto); // 显示 DNS 引导，先不关闭弹窗
    } catch (err) {
      // 409 域名已占用 / 400 非法域名 -> surface verbatim.
      onError(err instanceof Error ? err.message : "添加失败");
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
      title={created ? "配置 DNS" : "添加域名"}
      description={
        created
          ? "域名已创建，按以下步骤在你的 DNS 服务商处完成解析。"
          : "输入要绑定的完整域名（FQDN）。"
      }
      size="md"
    >
      {created ? (
        <DnsGuidance
          domain={created}
          onDone={() => {
            reset();
            onClose();
          }}
        />
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="域名" htmlFor="d-host" hint="例如 www.acme.com 或 shop.acme.com。">
            <Input
              id="d-host"
              type="text"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              placeholder="www.acme.com"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" size="sm" disabled={submitting} onClick={onClose}>
              取消
            </Button>
            <Button type="submit" size="sm" loading={submitting}>
              添加
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// Prominent DNS setup card shown right after a domain is created. Tells the
// customer to point a CNAME at our CF fallback origin. cnameTarget may be empty
// on the local stub backend — fall back to an explanatory placeholder.
function DnsGuidance({ domain, onDone }: { domain: DomainDto; onDone: () => void }) {
  const hasTarget = !!domain.cnameTarget;
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-brand/30 bg-brand/10 p-4">
        <p className="text-sm font-medium text-text">
          在你的 DNS 服务商处为 <span className="font-mono">{domain.hostname}</span> 添加一条 CNAME 记录：
        </p>
        <dl className="mt-3 space-y-2 text-sm">
          <Row label="类型" value="CNAME" />
          <Row label="主机记录" value={domain.hostname} mono />
          {hasTarget ? (
            <Row label="目标值" value={domain.cnameTarget!} mono />
          ) : (
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-text-soft">目标值</span>
              <span className="text-xs text-amber-400">
                生产环境将在此显示 CNAME 目标（本地 stub 暂未返回）。
              </span>
            </div>
          )}
        </dl>
      </div>
      <p className="text-xs text-text-soft">
        DNS 生效后，回到列表点击「刷新状态」。验证通过后状态会变为「已生效」，并自动签发 SSL 证书。
      </p>
      <div className="flex justify-end pt-1">
        <Button size="sm" onClick={onDone}>
          我已记录，关闭
        </Button>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-xs text-text-soft">{label}</dt>
      <dd className={mono ? "font-mono text-text" : "text-text"}>{value}</dd>
    </div>
  );
}
