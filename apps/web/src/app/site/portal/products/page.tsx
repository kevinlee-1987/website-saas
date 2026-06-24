"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Button, Badge, Input } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { PortalProductPriceDto, PortalVariantPriceDto, CreatePortalQuoteDto } from "@/lib/api";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { Spinner, EmptyState } from "@/components/admin/PageHeader";

// 解析阶梯有效单价(前端预览;最终以下单后端为准)。
function tierUnitPrice(v: PortalVariantPriceDto, qty: number): { unit: string; tierMin?: number } {
  const sorted = [...v.tiers].sort((a, b) => a.minQty - b.minQty);
  let chosen: { minQty: number; price: string } | undefined;
  for (const t of sorted) if (t.minQty <= qty) chosen = t;
  return chosen ? { unit: chosen.price, tierMin: chosen.minQty } : { unit: v.basePrice };
}

export default function PortalProductsPage() {
  const { toast, flash } = useToast();
  const router = useRouter();
  const [products, setProducts] = useState<PortalProductPriceDto[]>([]);
  const [loading, setLoading] = useState(true);
  // 购物草稿: variantId -> { productId, qty }
  const [cart, setCart] = useState<Record<string, { productId: string; qty: number }>>({});
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    api
      .portalProducts()
      .then(setProducts)
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  const variantById = useMemo(() => {
    const m = new Map<string, { product: PortalProductPriceDto; variant: PortalVariantPriceDto }>();
    for (const p of products) for (const v of p.variants) m.set(v.variantId, { product: p, variant: v });
    return m;
  }, [products]);

  function setQty(variantId: string, productId: string, qty: number) {
    setCart((c) => {
      const next = { ...c };
      if (qty > 0) next[variantId] = { productId, qty };
      else delete next[variantId];
      return next;
    });
  }

  const lines = Object.entries(cart);
  const cartTotal = lines.reduce((sum, [vid, { qty }]) => {
    const entry = variantById.get(vid);
    if (!entry) return sum;
    return sum + qty * Number(tierUnitPrice(entry.variant, qty).unit);
  }, 0);

  // MOQ 校验: 任一行 qty < 该变体 moq -> 阻止下单。
  const moqError = lines.find(([vid, { qty }]) => {
    const entry = variantById.get(vid);
    return entry && qty < entry.variant.moq;
  });

  async function placeOrder() {
    if (lines.length === 0) return;
    if (moqError) {
      const e = variantById.get(moqError[0]);
      return flash(`${e?.product.title} 未达起订量 ${e?.variant.moq}`, "err");
    }
    const dto: CreatePortalQuoteDto = {
      items: lines.map(([variantId, { productId, qty }]) => ({ productId, variantId, qty })),
    };
    setPlacing(true);
    try {
      const q = await api.createPortalQuote(dto);
      flash(`报价已提交（${q.currency} ${q.total}）`);
      setCart({});
      router.push(`/site/portal/quotes/${q.id}`);
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setPlacing(false);
    }
  }

  return (
    <div className="space-y-5">
      <Toast toast={toast} />
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text">产品报价</h1>
        <p className="mt-1 text-sm text-text-soft">价格已按您的分组阶梯展示。填写数量加入下单，下单时校验起订量。</p>
      </div>

      {loading ? (
        <Spinner />
      ) : products.length === 0 ? (
        <EmptyState title="暂无可订购产品" hint="供应商尚未发布产品，或您的分组暂无报价。" />
      ) : (
        <div className="space-y-4">
          {products.map((p) => (
            <Card key={p.productId} className="p-4">
              <p className="font-medium text-text">{p.title}</p>
              <div className="mt-3 space-y-3">
                {p.variants.map((v) => {
                  const qty = cart[v.variantId]?.qty ?? 0;
                  const { unit, tierMin } = tierUnitPrice(v, qty || v.moq);
                  const belowMoq = qty > 0 && qty < v.moq;
                  return (
                    <div key={v.variantId} className="rounded-xl border border-border bg-surface-2 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-sm text-text">{v.sku}</span>
                          {Object.entries(v.attrs).length > 0 && (
                            <span className="ml-2 text-xs text-text-soft">
                              {Object.entries(v.attrs)
                                .map(([k, val]) => `${k}:${val}`)
                                .join(" · ")}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone="brand">分组价 {v.groupPrice}</Badge>
                          <Badge tone="neutral">基础价 {v.basePrice}</Badge>
                          <Badge tone="info">MOQ {v.moq}</Badge>
                        </div>
                      </div>

                      {v.tiers.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {[...v.tiers]
                            .sort((a, b) => a.minQty - b.minQty)
                            .map((t) => (
                              <span
                                key={t.minQty}
                                className="rounded-md border border-border px-2 py-0.5 text-[11px] text-text-soft"
                              >
                                ≥{t.minQty} → {t.price}
                              </span>
                            ))}
                        </div>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <Input
                          type="number"
                          min={0}
                          placeholder={`数量（≥${v.moq}）`}
                          value={qty || ""}
                          onChange={(e) => setQty(v.variantId, p.productId, Number(e.target.value) || 0)}
                          className="w-40"
                        />
                        {qty > 0 && (
                          <span className="text-xs text-text-soft">
                            单价 <span className="font-mono text-text">{unit}</span>
                            {tierMin ? `（命中 ≥${tierMin}）` : "（基础价）"} · 小计{" "}
                            <span className="font-mono text-text">{(qty * Number(unit)).toFixed(2)}</span>
                          </span>
                        )}
                        {belowMoq && (
                          <span className="text-xs text-red-400">未达起订量 {v.moq}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}

      {lines.length > 0 && (
        <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
          <div className="text-sm text-text">
            已选 {lines.length} 项 · 预估合计{" "}
            <span className="font-mono">{cartTotal.toFixed(2)}</span>
            <span className="ml-1 text-xs text-text-soft">（最终价以下单后端为准）</span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => setCart({})}>
              清空
            </Button>
            <Button onClick={placeOrder} loading={placing} disabled={!!moqError}>
              提交报价
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
