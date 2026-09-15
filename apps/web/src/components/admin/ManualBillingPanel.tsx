"use client";

import { useRef, useState } from "react";
import { Button, Card, Field, Input } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { SubscriptionDto, ManualBillingInput } from "@contracts/tenant.contract";

const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export function ManualBillingRecords({ subscription }: { subscription: SubscriptionDto }) {
  return <div className="space-y-3">
    <p className="text-sm text-text-soft">服务期限：{subscription.currentPeriodEnd ? new Date(subscription.currentPeriodEnd).toLocaleDateString() : "尚未登记"}；{subscription.cancelAtPeriodEnd ? "到期取消" : "续费由人工确认，不自动扣款"}。</p>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm">
      <caption className="pb-2 text-left font-semibold">人工收款与服务记录（最近100条）</caption>
      <thead><tr><th>时间</th><th>事项</th><th>金额</th><th>流水号 / 说明</th></tr></thead>
      <tbody>{subscription.manualRecords?.map((row) => <tr key={row.id} className="border-t border-border">
        <td className="py-3 pr-3 whitespace-nowrap">{new Date(row.occurredAt).toLocaleDateString()}</td>
        <td className="pr-3">{{ RECEIPT: "收款", REFUND: "退款", CANCEL: "取消" }[row.action]}</td>
        <td className="pr-3 whitespace-nowrap">{row.amountMinor ? `${row.currency} ${(row.amountMinor / 100).toFixed(2)}` : "—"}</td>
        <td><p>{row.reference}</p><p className="text-xs text-text-soft">{row.reason}</p></td>
      </tr>)}</tbody>
    </table></div>
    {!subscription.manualRecords?.length && <p className="text-sm text-text-soft">尚无人工收款记录。AI 积分充值记录请查看 AI 额度页。</p>}
  </div>;
}

export function ManualBillingPanel({ subscription, onUpdated }: { subscription: SubscriptionDto; onUpdated: (value: SubscriptionDto) => void }) {
  const [action, setAction] = useState<ManualBillingInput['action']>('RECEIPT');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'CNY' | 'USD'>('CNY');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [occurredAt, setOccurredAt] = useState(localToday);
  const [periodStart, setPeriodStart] = useState(localToday);
  const [periodEnd, setPeriodEnd] = useState('');
  const [receiptId, setReceiptId] = useState('');
  const [cancelAtEnd, setCancelAtEnd] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const replay = useRef({ fingerprint: '', key: '' });
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busyRef.current || !confirmed) return;
    setError('');
    if (action !== 'CANCEL' && !/^\d+(\.\d{1,2})?$/.test(amount)) { setError('金额最多两位小数'); return; }
    const [whole, cents = ''] = amount.split('.');
    const amountMinor = Number(whole) * 100 + Number(cents.padEnd(2, '0'));
    if (action !== 'CANCEL' && (!Number.isSafeInteger(amountMinor) || amountMinor <= 0)) { setError('请输入有效的正数金额'); return; }
    const dates = [occurredAt, ...(action === 'RECEIPT' ? [periodStart, periodEnd] : [])];
    if (dates.some(value => !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(new Date(`${value}T00:00:00`).getTime()))) { setError('请填写有效日期'); return; }
    const manual: ManualBillingInput = {
      action, occurredAt: new Date(`${occurredAt}T00:00:00`).toISOString(), reason: reason.trim(),
      ...(action !== 'CANCEL' && { amountMinor, currency, reference: reference.trim() }),
      ...(action === 'REFUND' && { receiptId }),
      ...(action === 'RECEIPT' && { periodStart: new Date(`${periodStart}T00:00:00`).toISOString(), periodEnd: new Date(`${periodEnd}T00:00:00`).toISOString() }),
    };
    const patch = { manual, ...(action === 'CANCEL' && { cancelAtPeriodEnd: cancelAtEnd }) };
    const fingerprint = JSON.stringify(patch);
    if (replay.current.fingerprint !== fingerprint) replay.current = { fingerprint, key: crypto.randomUUID() };
    busyRef.current = true; setBusy(true);
    try {
      onUpdated(await api.updatePlatformSubscription(subscription.tenantId, { ...patch, idempotencyKey: replay.current.key }));
      setConfirmed(false); setAmount(''); setReference(''); setReason('');
      replay.current = { fingerprint: '', key: '' };
    } catch (cause) { setError(cause instanceof Error ? cause.message : '登记失败，请重试'); }
    finally { busyRef.current = false; setBusy(false); }
  }

  return <Card inset className="space-y-5">
    <ManualBillingRecords subscription={subscription} />
    <form onSubmit={submit} className="space-y-4">
      <h3 className="font-semibold">登记已核实的线下业务</h3>
      <p className="text-sm text-text-soft">这里仅登记结果，不会转账。确认收款会激活当前套餐并设置服务期限；退款登记不自动取消服务，需要另行登记取消。日期按当前设备时区的零时记录。</p>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <Field label="事项" htmlFor="manual-action"><select id="manual-action" className="rounded border border-border bg-surface p-2" value={action} onChange={e => { setAction(e.target.value as typeof action); setConfirmed(false); }}><option value="RECEIPT">收款 / 续费</option><option value="REFUND">退款</option><option value="CANCEL">取消服务</option></select></Field>
        <Field label="实际发生日期" htmlFor="manual-date"><Input id="manual-date" type="date" required value={occurredAt} onChange={e => setOccurredAt(e.target.value)} /></Field>
        {action !== 'CANCEL' && <>
          <Field label="已收/退金额" htmlFor="manual-amount"><Input id="manual-amount" inputMode="decimal" required value={amount} onChange={e => setAmount(e.target.value)} /></Field>
          <Field label="币种" htmlFor="manual-currency"><select id="manual-currency" className="rounded border border-border bg-surface p-2" value={currency} onChange={e => setCurrency(e.target.value as typeof currency)}><option>CNY</option><option>USD</option></select></Field>
          <Field label="外部收/退款流水号" htmlFor="manual-ref"><Input id="manual-ref" required maxLength={120} value={reference} onChange={e => setReference(e.target.value)} /></Field>
        </>}
        {action === 'RECEIPT' && <>
          <Field label="服务开始日期" htmlFor="manual-start"><Input id="manual-start" type="date" required value={periodStart} onChange={e => setPeriodStart(e.target.value)} /></Field>
          <Field label="服务结束日期（当日零时到期）" htmlFor="manual-end"><Input id="manual-end" type="date" required value={periodEnd} onChange={e => setPeriodEnd(e.target.value)} /></Field>
        </>}
        {action === 'REFUND' && <Field label="原收款" htmlFor="manual-receipt"><select id="manual-receipt" className="rounded border border-border bg-surface p-2" required value={receiptId} onChange={e => setReceiptId(e.target.value)}><option value="">选择原收款记录</option>{subscription.manualRecords?.filter(row => row.action === 'RECEIPT').map(row => <option key={row.id} value={row.id}>{row.reference} · {row.currency} {(row.amountMinor! / 100).toFixed(2)}</option>)}</select></Field>}
        {action === 'CANCEL' && <label className="text-sm"><input type="checkbox" checked={cancelAtEnd} onChange={e => setCancelAtEnd(e.target.checked)} /> 在已登记服务期结束时取消（不勾选则立即取消）</label>}
        <Field label="原因 / 商务说明（勿填写银行账号等敏感信息）" htmlFor="manual-reason"><Input id="manual-reason" required minLength={2} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></Field>
      </fieldset>
      <label className="block text-sm"><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> 已核对真实到账/退款或客户取消要求，以及当前套餐与服务期限</label>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <Button type="submit" loading={busy} disabled={!confirmed}>确认登记</Button>
    </form>
  </Card>;
}
