"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, Button, Badge } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { PortalQuoteDto } from "@/lib/api";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { Spinner, EmptyState } from "@/components/admin/PageHeader";
import { portalQuoteTone, portalQuoteLabel } from "@/components/portal/status";

export default function PortalQuotesPage() {
  const { toast, flash } = useToast();
  const [quotes, setQuotes] = useState<PortalQuoteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    api
      .portalQuotes()
      .then(setQuotes)
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  async function reorder(q: PortalQuoteDto) {
    setBusyId(q.id);
    try {
      const created = await api.reorderPortalQuote(q.id);
      setQuotes((qs) => [created, ...qs]);
      flash("已按原报价生成新报价");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <Toast toast={toast} />
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text">我的报价 / 订单</h1>
        <p className="mt-1 text-sm text-text-soft">查看历史报价与订单状态，一键快速复购生成新报价。</p>
      </div>

      {loading ? (
        <Spinner />
      ) : quotes.length === 0 ? (
        <EmptyState title="还没有报价" hint="到「产品报价」选品下单，生成第一笔报价。" />
      ) : (
        <Card className="divide-y divide-border">
          {quotes.map((q) => (
            <div key={q.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Link href={`/site/portal/quotes/${q.id}`} className="font-mono text-sm text-text hover:text-brand">
                    {q.id}
                  </Link>
                  <Badge tone={portalQuoteTone(q.status)}>{portalQuoteLabel(q.status)}</Badge>
                  <Badge tone="neutral">{q.incoterm}</Badge>
                  {q.orderStatus && <Badge tone="info">订单 {q.orderStatus}</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-text-soft">
                  {q.items.map((it) => `${it.productTitle ?? it.productId}×${it.qty}`).join("，")}
                  {q.total ? ` · 合计 ${q.currency} ${q.total}` : ""} ·{" "}
                  {new Date(q.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link href={`/site/portal/quotes/${q.id}`}>
                  <Button size="sm" variant="secondary">
                    详情
                  </Button>
                </Link>
                <Button size="sm" loading={busyId === q.id} onClick={() => reorder(q)}>
                  快速复购
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
