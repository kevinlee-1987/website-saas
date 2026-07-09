"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, Button, Badge } from "@site-builder/ui";
import { api, NotFoundError } from "@/lib/api";
import type { PortalQuoteDto } from "@/lib/api";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { Spinner, EmptyState } from "@/components/admin/PageHeader";
import { portalQuoteTone, portalQuoteLabel } from "@/components/portal/status";

export default function PortalQuoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { toast, flash } = useToast();
  const router = useRouter();
  const [quote, setQuote] = useState<PortalQuoteDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .portalQuote(id)
      .then(setQuote)
      .catch((e) => {
        if (e instanceof NotFoundError) setNotFound(true);
        else flash((e as Error).message, "err");
      })
      .finally(() => setLoading(false));
  }, [id, flash]);

  async function reorder() {
    if (!quote) return;
    setBusy(true);
    try {
      const created = await api.reorderPortalQuote(quote.id);
      flash("已生成新报价");
      router.push(`/site/portal/quotes/${created.id}`);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner />;
  if (notFound || !quote) {
    return (
      <EmptyState
        title="报价不存在"
        hint="该报价可能不属于当前账号。"
      />
    );
  }

  return (
    <div className="space-y-5">
      <Toast toast={toast} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/site/portal/quotes" className="text-xs text-text-soft hover:text-text">
            ← 返回列表
          </Link>
          <div className="mt-1 flex items-center gap-2">
            <h1 className="font-mono text-lg font-semibold text-text">{quote.id}</h1>
            <Badge tone={portalQuoteTone(quote.status)}>{portalQuoteLabel(quote.status)}</Badge>
            {quote.orderStatus && <Badge tone="info">订单 {quote.orderStatus}</Badge>}
          </div>
          <p className="mt-1 text-xs text-text-soft">
            {quote.incoterm} · {quote.currency} · {new Date(quote.createdAt).toLocaleString()}
          </p>
        </div>
        <Button onClick={reorder} loading={busy}>
          快速复购
        </Button>
      </div>

      <Card className="divide-y divide-border">
        {quote.items.map((it, i) => (
          <div key={i} className="flex flex-wrap items-center gap-4 p-4">
            <div className="min-w-0 flex-1">
              <span className="text-sm text-text">{it.productTitle ?? it.productId}</span>
              <p className="mt-0.5 text-xs text-text-soft">
                单价 <span className="font-mono">{it.unitPrice}</span> × {it.qty}
              </p>
            </div>
            <span className="font-mono text-sm text-text">
              {(Number(it.unitPrice) * it.qty).toFixed(2)}
            </span>
          </div>
        ))}
        {quote.total && (
          <div className="flex items-center justify-between p-4">
            <span className="text-sm font-medium text-text">合计</span>
            <span className="font-mono text-sm font-semibold text-text">
              {quote.currency} {quote.total}
            </span>
          </div>
        )}
      </Card>
    </div>
  );
}
