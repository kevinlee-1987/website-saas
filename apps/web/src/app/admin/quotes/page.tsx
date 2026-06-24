"use client";

import { useEffect, useState } from "react";
import { Card, Button, Badge, Modal, Field, Input } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { QuoteDto, OrderDto, ProductDto, OrderStatus } from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import {
  QUOTE_LABEL,
  QUOTE_TONE,
  ORDER_LABEL,
  ORDER_TONE,
  nextOrderStatus,
} from "@/components/admin/status";

export default function QuotesPage() {
  const { toast, flash } = useToast();
  const [quotes, setQuotes] = useState<QuoteDto[]>([]);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [priceFor, setPriceFor] = useState<QuoteDto | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    const [q, o, p] = await Promise.all([api.getQuotes(), api.getOrders(), api.getProducts()]);
    setQuotes(q);
    setOrders(o);
    setProducts(p);
  }

  useEffect(() => {
    load()
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  function productName(id: string) {
    return products.find((p) => p.id === id)?.title ?? id;
  }

  async function toOrder(q: QuoteDto) {
    setBusyId(q.id);
    try {
      const order = await api.quoteToOrder(q.id);
      setOrders((os) => [order, ...os]);
      // reflect quote status change (mock sets ACCEPTED)
      await load();
      flash("已转订单");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusyId(null);
    }
  }

  async function advance(o: OrderDto) {
    const next = nextOrderStatus(o.status);
    if (!next) return;
    setBusyId(o.id);
    try {
      const u = await api.updateOrderStatus(o.id, next);
      setOrders((os) => os.map((x) => (x.id === u.id ? u : x)));
      flash(`订单 → ${ORDER_LABEL[next]}`);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN"]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <Toast toast={toast} />
        <PageHeader title="询价订单" subtitle="收询价、出报价、转订单、状态流转。" />

        {loading ? (
          <Spinner />
        ) : (
          <>
            {/* quotes */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-text-soft">询价</h3>
              {quotes.length === 0 ? (
                <EmptyState title="暂无询价" />
              ) : (
                <Card className="divide-y divide-border">
                  {quotes.map((q) => (
                    <div key={q.id} className="flex flex-wrap items-center gap-4 p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-text">{q.buyerName}</span>
                          <Badge tone={QUOTE_TONE[q.status]}>{QUOTE_LABEL[q.status]}</Badge>
                          <Badge tone="neutral">{q.incoterm}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-text-soft">
                          {q.buyerEmail} ·{" "}
                          {q.items.map((it) => `${productName(it.productId)}×${it.qty}`).join("，")}
                          {q.total ? ` · 总价 ${q.currency} ${q.total}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={q.status !== "PENDING" && q.status !== "QUOTED"}
                          onClick={() => setPriceFor(q)}
                        >
                          出报价
                        </Button>
                        <Button
                          size="sm"
                          loading={busyId === q.id}
                          disabled={q.status !== "QUOTED"}
                          onClick={() => toOrder(q)}
                        >
                          转订单
                        </Button>
                      </div>
                    </div>
                  ))}
                </Card>
              )}
            </section>

            {/* orders */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-text-soft">订单</h3>
              {orders.length === 0 ? (
                <EmptyState title="暂无订单" hint="把已报价的询价转为订单。" />
              ) : (
                <Card className="divide-y divide-border">
                  {orders.map((o) => {
                    const next = nextOrderStatus(o.status);
                    return (
                      <div key={o.id} className="flex flex-wrap items-center gap-4 p-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm text-text">{o.id}</span>
                            <Badge tone={ORDER_TONE[o.status]}>{ORDER_LABEL[o.status]}</Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-text-soft">
                            来源询价 {o.quoteId} · 总价 {o.total} ·{" "}
                            {new Date(o.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busyId === o.id}
                          disabled={!next}
                          onClick={() => advance(o)}
                        >
                          {next ? `→ ${ORDER_LABEL[next]}` : "已完成"}
                        </Button>
                      </div>
                    );
                  })}
                </Card>
              )}
            </section>
          </>
        )}
      </div>

      <PriceModal
        quote={priceFor}
        productName={productName}
        onClose={() => setPriceFor(null)}
        onPriced={(u) => {
          setQuotes((qs) => qs.map((q) => (q.id === u.id ? u : q)));
          setPriceFor(null);
          flash(`报价完成，总价 ${u.currency} ${u.total}`);
        }}
        onError={(m) => flash(m, "err")}
      />
    </RoleGate>
  );
}

function PriceModal({
  quote,
  productName,
  onClose,
  onPriced,
  onError,
}: {
  quote: QuoteDto | null;
  productName: (id: string) => string;
  onClose: () => void;
  onPriced: (q: QuoteDto) => void;
  onError: (m: string) => void;
}) {
  const [units, setUnits] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (quote) {
      const init: Record<string, string> = {};
      quote.items.forEach((it) => {
        init[it.productId] = it.unitPrice && it.unitPrice !== "0" ? it.unitPrice : "";
      });
      setUnits(init);
    }
  }, [quote]);

  if (!quote) return null;

  // local preview only — authoritative total comes from backend on submit.
  const previewGoods = quote.items.reduce(
    (sum, it) => sum + it.qty * Number(units[it.productId] || "0"),
    0,
  );

  async function submit() {
    if (!quote) return;
    if (quote.items.some((it) => !units[it.productId] || Number(units[it.productId]) <= 0)) {
      onError("每行需填有效单价");
      return;
    }
    setBusy(true);
    try {
      const priced = await api.priceQuote(quote.id, {
        items: quote.items.map((it) => ({ productId: it.productId, unitPrice: units[it.productId] })),
      });
      onPriced(priced);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={!!quote}
      onClose={onClose}
      title="出报价"
      description={`${quote.buyerName} · ${quote.incoterm} · ${quote.currency}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button onClick={submit} loading={busy}>
            提交报价
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-text-soft">
          填写每个产品的单价（字符串传输）。最终含 Incoterm 费用的 total 由后端 Decimal 计算后返回。
        </p>
        <div className="space-y-2">
          {quote.items.map((it) => (
            <div key={it.productId} className="grid grid-cols-[1fr_auto_8rem] items-center gap-3">
              <span className="truncate text-sm text-text">{productName(it.productId)}</span>
              <span className="text-xs text-text-soft">× {it.qty}</span>
              <Input
                placeholder="单价"
                value={units[it.productId] ?? ""}
                onChange={(e) => setUnits((u) => ({ ...u, [it.productId]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-border bg-surface-2 p-3 text-sm">
          <div className="flex justify-between text-text-soft">
            <span>货值小计（本地预估）</span>
            <span className="font-mono">
              {quote.currency} {previewGoods.toFixed(2)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-text-soft">
            实际总价（含运费 / 保险 / 关税 / 税费按 Incoterm 计）以提交后后端返回为准。
          </p>
        </div>
      </div>
    </Modal>
  );
}
