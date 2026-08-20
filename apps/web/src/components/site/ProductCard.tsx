"use client";

import Link from "next/link";
import { Badge } from "@site-builder/ui";
import { mediaSrc, mediaSrcSet } from "@/lib/api";
import type { ProductDto } from "@/lib/api";
import { priceFrom, formatPrice } from "@/lib/site/format";
import { useT } from "@/components/site/SiteLangProvider";

export function ProductCard({ product }: { product: ProductDto }) {
  const t = useT();
  const from = priceFrom(product);
  const cover = product.images?.[0];
  // 节点 7.3:同下标的响应式 srcset(无派生图时为空 → 回退原图)。
  const coverSrcset = product.imageSrcset?.[0];
  return (
    <Link href={`/site/products/${product.slug}`} className="group block h-full">
      <div className="site-card site-lift flex h-full flex-col overflow-hidden">
        <div className="relative overflow-hidden bg-surface-2">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={mediaSrc(cover)}
              srcSet={mediaSrcSet(coverSrcset)}
              sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 25vw"
              loading="lazy"
              alt={product.title}
              className="aspect-[4/3] w-full object-cover transition-transform duration-500 [transition-timing-function:var(--site-ease)] group-hover:scale-[1.035]"
            />
          ) : (
            <div className="site-mesh grid aspect-[4/3] place-items-center bg-canvas">
              <span className="text-3xl font-bold text-brand">
                {product.title.slice(0, 1)}
              </span>
            </div>
          )}
          <div className="absolute inset-x-3 bottom-3 flex justify-end">
            <span className="rounded-full border border-[var(--site-ring)] bg-surface/90 px-3 py-1 text-[11px] font-semibold text-text shadow-[0_12px_32px_-18px_rgb(15_23_42/0.7)]">
              {t("product.detail")}
            </span>
          </div>
        </div>
        <div className="flex flex-1 flex-col space-y-2 p-4">
          <h3 className="line-clamp-2 font-semibold text-text transition-colors group-hover:text-brand">
            {product.title}
          </h3>
          {product.description && (
            <p className="line-clamp-2 text-xs text-text-soft">{product.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {product.moq != null && <Badge tone="neutral">{t("product.moq")} {product.moq}</Badge>}
            {product.leadTime && (
              <Badge tone="neutral">{t("product.leadTime")} {product.leadTime}</Badge>
            )}
          </div>
          {from != null && (
            <p className="mt-auto pt-2 text-sm font-semibold text-text">
              {t("product.priceFrom")} {formatPrice(from)}
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}
