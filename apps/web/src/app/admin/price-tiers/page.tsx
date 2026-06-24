"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, Button, Field, Input, Select } from "@site-builder/ui";
import { api } from "@/lib/api";
import type {
  CustomerGroupDto,
  ProductDto,
  PriceTier,
  EffectivePriceDto,
} from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";

type Row = { minQty: string; price: string };

export default function PriceTiersPage() {
  const { toast, flash } = useToast();
  const [groups, setGroups] = useState<CustomerGroupDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [groupId, setGroupId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [basePrice, setBasePrice] = useState<string | undefined>();
  const [rows, setRows] = useState<Row[]>([]);
  const [tiersLoading, setTiersLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // effective 预览
  const [previewQty, setPreviewQty] = useState("100");
  const [preview, setPreview] = useState<EffectivePriceDto | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.listCustomerGroups(), api.getProducts()])
      .then(([gs, ps]) => {
        setGroups(gs);
        setProducts(ps);
      })
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  // 选了分组 + 变体 -> 拉该 (group,variant) 当前阶梯。
  const loadTiers = useCallback(async () => {
    if (!groupId || !variantId) {
      setRows([]);
      setBasePrice(undefined);
      setPreview(null);
      return;
    }
    setTiersLoading(true);
    setPreview(null);
    try {
      const dto = await api.getVariantPriceTiers(groupId, variantId);
      setBasePrice(dto.basePrice);
      setRows(dto.tiers.map((t) => ({ minQty: String(t.minQty), price: t.price })));
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setTiersLoading(false);
    }
  }, [groupId, variantId, flash]);

  useEffect(() => {
    loadTiers();
  }, [loadTiers]);

  function buildTiers(): PriceTier[] {
    return rows
      .map((r) => ({ minQty: Number(r.minQty), price: r.price.trim() }))
      .filter((t) => t.minQty > 0 && t.price !== "");
  }

  function validate(tiers: PriceTier[]): string | null {
    const seen = new Set<number>();
    for (const t of tiers) {
      if (!Number.isInteger(t.minQty) || t.minQty < 1) return "起订量须为 >=1 的整数";
      if (seen.has(t.minQty)) return `起订量 ${t.minQty} 重复`;
      seen.add(t.minQty);
      if (!(Number(t.price) > 0)) return "单价须为正数";
    }
    return null;
  }

  async function save() {
    const tiers = buildTiers().sort((a, b) => a.minQty - b.minQty);
    const err = validate(tiers);
    if (err) return flash(err, "err");
    setSaving(true);
    try {
      const dto = await api.setVariantPriceTiers({ groupId, variantId, tiers });
      setBasePrice(dto.basePrice);
      setRows(dto.tiers.map((t) => ({ minQty: String(t.minQty), price: t.price })));
      flash(tiers.length ? "阶梯价已保存（覆盖）" : "阶梯价已清除");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setSaving(false);
    }
  }

  async function runPreview() {
    const qty = Number(previewQty);
    if (!groupId || !variantId) return flash("先选分组与变体", "err");
    if (!(qty > 0)) return flash("预览数量须为正数", "err");
    setPreviewBusy(true);
    try {
      setPreview(await api.getEffectivePrice(variantId, qty, groupId));
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setPreviewBusy(false);
    }
  }

  const variantOptions = products.flatMap((p) =>
    p.variants.map((v) => ({
      id: v.id ?? "",
      label: `${p.title} · ${v.sku}`,
    })),
  );
  const ready = !!groupId && !!variantId;

  return (
    <RoleGate minRoles={["OWNER", "ADMIN"]}>
      <div className="mx-auto max-w-3xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="阶梯价目表"
          subtitle="为某分组的某产品变体设阶梯价：qty 命中 minQty<=qty 的最高档；无匹配回退基础价。MOQ = 最小阶梯起订量。"
        />

        {loading ? (
          <Spinner />
        ) : groups.length === 0 || variantOptions.length === 0 ? (
          <EmptyState
            title="缺少前置数据"
            hint={
              groups.length === 0
                ? "请先到「客户分组」创建分组。"
                : "请先到「产品」创建带变体 SKU 的产品。"
            }
          />
        ) : (
          <>
            <Card inset className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="客户分组">
                  <Select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                    <option value="">选择分组…</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="产品变体">
                  <Select value={variantId} onChange={(e) => setVariantId(e.target.value)}>
                    <option value="">选择变体…</option>
                    {variantOptions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              {ready && basePrice !== undefined && (
                <p className="text-xs text-text-soft">
                  该变体基础价 <span className="font-mono text-text">{basePrice}</span> · MOQ ={" "}
                  {buildTiers().length
                    ? Math.min(...buildTiers().map((t) => t.minQty))
                    : "基础（产品 MOQ / 1）"}
                </p>
              )}
            </Card>

            {ready &&
              (tiersLoading ? (
                <Spinner />
              ) : (
                <Card className="space-y-4 p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-text">阶梯（按起订量升序）</h3>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setRows((r) => [...r, { minQty: "", price: "" }])}
                    >
                      + 添加阶梯
                    </Button>
                  </div>

                  {rows.length === 0 ? (
                    <p className="text-sm text-text-soft">
                      暂无阶梯，该分组对此变体将使用基础价。添加阶梯后保存即生效。
                    </p>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-[1fr_1fr_auto] gap-3 text-xs text-text-soft">
                        <span>起订量 minQty</span>
                        <span>单价 price</span>
                        <span />
                      </div>
                      {rows.map((r, i) => (
                        <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-3">
                          <Input
                            type="number"
                            min={1}
                            placeholder="100"
                            value={r.minQty}
                            onChange={(e) =>
                              setRows((rs) => rs.map((x, j) => (j === i ? { ...x, minQty: e.target.value } : x)))
                            }
                          />
                          <Input
                            placeholder="11.80"
                            value={r.price}
                            onChange={(e) =>
                              setRows((rs) => rs.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))
                            }
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                          >
                            删除
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 border-t border-border pt-3">
                    <Button onClick={save} loading={saving}>
                      保存（覆盖该分组×变体）
                    </Button>
                    <span className="text-xs text-text-soft">空阶梯保存 = 清除，回退基础价。</span>
                  </div>
                </Card>
              ))}

            {ready && (
              <Card inset className="space-y-3">
                <h3 className="text-sm font-semibold text-text">有效价预览</h3>
                <div className="flex flex-wrap items-end gap-3">
                  <Field label="数量">
                    <Input
                      type="number"
                      min={1}
                      value={previewQty}
                      onChange={(e) => setPreviewQty(e.target.value)}
                      className="w-32"
                    />
                  </Field>
                  <Button variant="secondary" onClick={runPreview} loading={previewBusy}>
                    计算有效价
                  </Button>
                </div>
                {preview && (
                  <div className="rounded-xl border border-border bg-surface-2 p-3 text-sm">
                    <div className="flex justify-between text-text-soft">
                      <span>qty {preview.qty} 有效单价</span>
                      <span className="font-mono text-text">{preview.unitPrice}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-text-soft">
                      基础价 {preview.basePrice}
                      {preview.tierApplied
                        ? ` · 命中阶梯 minQty≥${preview.tierApplied.minQty} → ${preview.tierApplied.price}`
                        : " · 未命中阶梯（用基础价）"}
                    </p>
                  </div>
                )}
              </Card>
            )}
          </>
        )}
      </div>
    </RoleGate>
  );
}
