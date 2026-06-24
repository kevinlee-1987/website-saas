"use client";

import Link from "next/link";
import { Badge } from "@site-builder/ui";
import { mediaSrc } from "@/lib/api";
import type { ProductDto } from "@/lib/api";
import { priceFrom, formatPrice } from "@/lib/site/format";
import { useT } from "@/components/site/SiteLangProvider";

export function ProductCard({ product }: { product: ProductDto }) {
  const t = useT();
  const from = priceFrom(product);
  const cover = product.images?.[0];
  return (
    <Link href={`/site/products/${product.slug}`} className="group block">
      <div className="site-card site-lift h-full overflow-hidden">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={mediaSrc(cover)}
            alt={product.title}
            className="aspect-[4/3] w-full object-cover"
          />
        ) : (
          <div
            className="grid aspect-[4/3] place-items-center"
            style={{ background: "rgb(var(--brand) / 0.08)" }}
          >
            <span className="text-3xl font-bold" style={{ color: "rgb(var(--brand))" }}>
              {product.title.slice(0, 1)}
            </span>
          </div>
        )}
        <div className="space-y-2 p-4">
          <h3 className="line-clamp-2 font-medium text-text group-hover:text-brand">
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
            <p className="pt-1 text-sm font-semibold text-text">
              {t("product.priceFrom")} {formatPrice(from)}
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}
