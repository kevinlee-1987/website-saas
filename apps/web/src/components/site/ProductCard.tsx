"use client";

import Link from "next/link";
import { mediaSrc, mediaSrcSet } from "@/lib/api";
import type { ProductDto } from "@/lib/api";
import { priceFrom, formatPrice } from "@/lib/site/format";
import { SiteImage } from "@/components/site/SiteImage";
import { useT } from "@/components/site/SiteLangProvider";

export function ProductCard({ product }: { product: ProductDto }) {
  const t = useT();
  const from = priceFrom(product);
  const cover = product.images?.[0];
  // 节点 7.3:同下标的响应式 srcset(无派生图时为空 → 回退原图)。
  const coverSrcset = product.imageSrcset?.[0];

  // 图挂了/没图都落到同一个占位:首字母色块。
  // 关键是**不要**让浏览器显示 alt 原文 —— 详见 SiteImage 的注释。
  const placeholder = (
    <div className="site-mesh grid aspect-[4/3] place-items-center bg-canvas">
      <span className="text-3xl font-bold text-brand">{product.title.slice(0, 1)}</span>
    </div>
  );

  // 采购方扫一张产品卡的顺序是:这是什么 → 多少钱 → 起订多少 → 多久能到。
  // 改前 MOQ / 交期 / 起订价 三样挤成一行同款灰底 Badge,加上标签和数值连写("MOQ 50"),
  // 既分不出主次,跨卡片也对不齐。改成"小标签在上、数值在下"的规格行:
  // 数值用等宽数字,不同卡片之间列对列,可以竖着扫。
  const specs = [
    from != null ? { label: t("product.priceFrom"), value: formatPrice(from), strong: true } : null,
    product.moq != null ? { label: t("product.moq"), value: String(product.moq), strong: false } : null,
    product.leadTime ? { label: t("product.leadTime"), value: product.leadTime, strong: false } : null,
  ].filter((s): s is { label: string; value: string; strong: boolean } => s !== null);

  return (
    <Link href={`/site/products/${product.slug}`} className="group block h-full">
      <div className="site-card site-lift flex h-full flex-col overflow-hidden">
        <div className="relative overflow-hidden bg-surface-2">
          {cover ? (
            <SiteImage
              src={mediaSrc(cover)}
              srcSet={mediaSrcSet(coverSrcset)}
              sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 25vw"
              alt={product.title}
              fallback={placeholder}
              className="aspect-[4/3] w-full object-cover transition-transform duration-500 [transition-timing-function:var(--site-ease)] group-hover:scale-[1.035]"
            />
          ) : (
            placeholder
          )}
        </div>

        <div className="flex flex-1 flex-col p-4">
          <h3 className="line-clamp-2 font-semibold leading-snug text-text transition-colors group-hover:text-brand">
            {product.title}
          </h3>
          {product.description && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-text-soft">
              {product.description}
            </p>
          )}
          {specs.length > 0 && (
            // mt-auto:规格行始终贴卡片底部,同一行的卡片高度不齐时也能横向对齐。
            <dl className="mt-auto flex flex-wrap gap-x-6 gap-y-2 border-t border-[var(--site-ring)] pt-3">
              {specs.map((s) => (
                <div key={s.label}>
                  <dt className="text-[10px] uppercase tracking-[0.12em] text-text-soft">{s.label}</dt>
                  <dd
                    className={`mt-0.5 tabular-nums ${
                      s.strong ? "text-sm font-semibold text-text" : "text-sm text-text-soft"
                    }`}
                  >
                    {s.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </Link>
  );
}
