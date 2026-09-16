"use client";

import { useEffect, useState } from "react";
import { Card, Button, Input, Field, Badge, Modal } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { DomainDto, DomainStatus, DomainDnsRecordDto } from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

// 措辞按"老板看到这四个字后知道该干嘛"来定,不用技术黑话。
const STATUS_LABEL: Record<DomainStatus, string> = {
  PENDING: "等你添加验证记录",
  READY: "可以切换了",
  ACTIVE: "已生效",
  ERROR: "出了问题",
};

const STATUS_TONE: Record<DomainStatus, BadgeTone> = {
  PENDING: "warning",
  // 用 brand 而不是 success:它是"该你行动了",不是"完成了"。
  READY: "brand",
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
          // 根域接不上时的一键改绑。刻意**不删掉原来那条** ——
          // 客户的服务商可能其实支持展平,只是他还没试;
          // 删了就得重走一遍验证,而 www 这条本来就该单独绑。
          onUseWww={async (host) => {
            if (existingHosts.includes(host)) {
              onError("该域名已绑定");
              return;
            }
            setSubmitting(true);
            try {
              const dto = await api.addDomain({ hostname: host });
              onAdded(dto);
              setCreated(dto);
            } catch (err) {
              onError(err instanceof Error ? err.message : "添加失败");
            } finally {
              setSubmitting(false);
            }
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

// 接入指引。**分两步是这整块的意义所在**:
//
// 以前一上来就让客户加 CNAME —— 而他的域名多半正跑着老网站,
// CNAME 一改流量立刻过来、证书还没签出,访客看到满屏证书错误。
// 现在第一步只给 TXT(不影响任何现有解析),证书在后台签好之后,
// 第二步才给 CNAME,切换是瞬时无中断的。
//
// 措辞上要把这两步的"危险程度"区分开:TXT 那步要让人放心大胆加,
// CNAME 那步要让人知道这一下就切走了。两步一个语气,客户会随手一起加上。
function DnsGuidance({
  domain,
  onDone,
  onUseWww,
}: {
  domain: DomainDto;
  onDone: () => void;
  onUseWww?: (host: string) => void;
}) {
  const records = domain.records ?? [];
  const routing = records.filter((r) => r.purpose === "ROUTING");
  const verification = records.filter((r) => r.purpose !== "ROUTING");
  const step = domain.certReady ? 2 : 1;

  // 实践中最常见的卡点:老板找不到域名注册商的密码,域名是五年前代理商买的。
  // 所以给一段能整段转发的文字,而不是指望他自己去操作 DNS 面板。
  const forwardText = [
    `请为域名 ${domain.hostname} 添加以下 DNS 记录：`,
    "",
    ...records.map(
      (r, i) => `${i + 1}. 类型：${r.type}\n   主机记录：${r.name}\n   记录值：${r.value}`,
    ),
    "",
    "添加后请回复我。谢谢！",
  ].join("\n");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        <StepDot n={1} active={step === 1} done={step > 1} label="验证域名" />
        <span className="h-px w-6 bg-border" />
        <StepDot n={2} active={step === 2} done={domain.status === "ACTIVE"} label="切换网站" />
      </div>

      {/* 根域限制要在**第一步就说**,而不是等他到了切换那步才发现加不上。
          很多老板名片和展会资料上印的就是不带 www 的域名,
          直接告诉他"用不了"没有意义,得给出路。 */}
      {domain.isApex && domain.status !== "ACTIVE" && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
          <p className="text-sm font-medium text-text">
            <span className="font-mono">{domain.hostname}</span> 是根域名
          </p>
          <p className="mt-1 text-xs leading-relaxed text-text-soft">
            根域名（不带 www 的那种）按 DNS 规范不能用普通 CNAME，很多服务商的面板会直接拒绝。
            两条出路：
          </p>
          <ul className="mt-2 space-y-1 pl-4 text-xs text-text-soft">
            <li className="list-disc">
              服务商支持「CNAME 展平」「ALIAS」或「ANAME」的（Cloudflare、DNSPod 等），
              按下面的记录正常添加即可。
            </li>
            <li className="list-disc">
              面板不让加的，改用{" "}
              <span className="font-mono text-text">{domain.wwwAlternative}</span> 绑定。
            </li>
          </ul>
          {onUseWww && domain.wwwAlternative && (
            <div className="mt-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onUseWww(domain.wwwAlternative!)}
              >
                改用 {domain.wwwAlternative}
              </Button>
            </div>
          )}
        </div>
      )}

      {domain.status === "ACTIVE" ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <p className="text-sm text-text">
            已经生效了，<span className="font-mono">{domain.hostname}</span> 现在指向你的新网站。
          </p>
        </div>
      ) : step === 1 ? (
        <>
          <div className="rounded-xl border border-brand/30 bg-brand/10 p-4">
            <p className="text-sm font-medium text-text">
              第一步：在你的域名服务商处添加下面的记录
            </p>
            <p className="mt-1 text-xs text-text-soft">
              这几条只用来证明域名是你的、并申请 HTTPS 证书。
              <strong className="text-text">现在的网站和邮箱完全不受影响</strong>，可以放心添加。
            </p>
            {verification.length === 0 ? (
              <p className="mt-3 text-xs text-amber-400">
                正在向证书服务商申请记录，稍等片刻后刷新本页。
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {verification.map((r) => (
                  <RecordBlock key={`${r.type}-${r.name}`} record={r} />
                ))}
              </div>
            )}
          </div>
          <CopyBlock text={forwardText} disabled={verification.length === 0} />
          <p className="text-xs text-text-soft">
            记录生效后我们会自动检测（通常几分钟到几小时，取决于你的服务商），
            证书准备好之后这里会提示你做第二步。
            <strong className="text-text">在那之前不要改动 CNAME</strong>，否则网站会短暂打不开。
          </p>
        </>
      ) : (
        <>
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
            <p className="text-sm font-medium text-text">第二步：把网站切过来</p>
            <p className="mt-1 text-xs text-text-soft">
              证书已经准备好了。添加下面这条记录后，
              <strong className="text-text">访问者看到的就是新网站，原来的网站会停止显示</strong>
              。确认新网站内容没问题再做这一步。
            </p>
            <div className="mt-3 space-y-3">
              {routing.map((r) => (
                <RecordBlock key={`${r.type}-${r.name}`} record={r} />
              ))}
            </div>
          </div>
          <CopyBlock text={forwardText} disabled={routing.length === 0} />
        </>
      )}

      <div className="flex justify-end pt-1">
        <Button size="sm" onClick={onDone}>
          知道了
        </Button>
      </div>
    </div>
  );
}

function StepDot({
  n,
  active,
  done,
  label,
}: {
  n: number;
  active: boolean;
  done: boolean;
  label: string;
}) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${
          done
            ? "bg-emerald-500/15 text-emerald-400"
            : active
              ? "bg-brand/15 text-brand"
              : "bg-surface-2 text-text-soft"
        }`}
      >
        {done ? "✓" : n}
      </span>
      <span className={active || done ? "text-text" : "text-text-soft"}>{label}</span>
    </span>
  );
}

function RecordBlock({ record }: { record: DomainDnsRecordDto }) {
  return (
    <div className="rounded-lg bg-surface-2 px-3 py-2">
      <dl className="space-y-1.5 text-sm">
        <Row label="类型" value={record.type} />
        <Row label="主机记录" value={record.name} mono />
        <Row label="记录值" value={record.value} mono />
      </dl>
      <p className="mt-2 text-xs text-text-soft">{record.hint}</p>
    </div>
  );
}

// 可整段复制转发。最常见的接入卡点不是"看不懂",是"域名不在我手上" ——
// 老板需要的是一段能直接发给代理商/IT 的话,而不是一份操作教程。
function CopyBlock({ text, disabled }: { text: string; disabled?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-border px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-text-soft">域名不在你手上？把下面这段发给代理商或 IT。</p>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              /* 剪贴板不可用时下面的文本框仍可手动选中复制 */
            }
          }}
        >
          {copied ? "已复制" : "复制"}
        </Button>
      </div>
      <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-surface-2 px-3 py-2 text-xs text-text-soft">
        {text}
      </pre>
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
