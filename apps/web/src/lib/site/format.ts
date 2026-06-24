import type { ProductDto } from "@/lib/api";

// Lowest variant basePrice (string Decimal) -> formatted "起订价". Returns null
// when a product has no numeric price so the UI can hide the line.
export function priceFrom(p: Pick<ProductDto, "variants">): number | null {
  const prices = p.variants
    .map((v) => Number(v.basePrice))
    .filter((n) => !Number.isNaN(n));
  if (!prices.length) return null;
  return Math.min(...prices);
}

export function formatPrice(n: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

export function formatDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
}
