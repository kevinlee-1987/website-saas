"use client";

import { useState } from "react";
import { useT } from "@/components/site/SiteLangProvider";

// 前台产品图廊 + SKU 变体切图。
// 主图状态由点击驱动:点产品缩略图 → 显示该图;点变体图 → 显示该 SKU 图并在主图上标出规格名。
// 所有 src 由 server 端用 mediaSrc() 预解析后传入(避免相对路径跨端口破图)。
export type GalleryVariantItem = { sku: string; label: string; src: string };

export function ProductGallery({
  title,
  productImages,
  productImageSrcsets,
  variants,
}: {
  title: string;
  productImages: string[];
  // 节点 7.3:与 productImages 同下标的 srcset(server 端已过 mediaSrcSet);
  // 缺省或该位为空 → 该图无派生图,回退用原图。变体图暂不进管线(常是外链)。
  productImageSrcsets?: (string | undefined)[];
  variants: GalleryVariantItem[];
}) {
  const t = useT();
  // 默认主图:首张产品图 → 退而求其次首个有图变体 → 无图占位
  const initial = productImages[0] ?? variants[0]?.src ?? null;
  const [activeSrc, setActiveSrc] = useState<string | null>(initial);
  // 主图 srcset 跟着主图走:按当前 src 在产品图里的下标取。
  const activeSrcset =
    activeSrc != null
      ? productImageSrcsets?.[productImages.indexOf(activeSrc)] || undefined
      : undefined;
  // 当前是否选中了某个变体(用于主图角标 + 高亮),null 表示选的是产品图
  const [activeLabel, setActiveLabel] = useState<string | null>(
    productImages.length > 0 ? null : variants[0]?.label ?? null,
  );

  if (!activeSrc) {
    return (
      <div
        className="grid aspect-square place-items-center rounded-2xl border border-border"
        style={{ background: "rgb(var(--brand) / 0.08)" }}
      >
        <span className="text-6xl font-bold" style={{ color: "rgb(var(--brand))" }}>
          {title.slice(0, 1)}
        </span>
      </div>
    );
  }

  const pickProduct = (src: string) => {
    setActiveSrc(src);
    setActiveLabel(null);
  };
  const pickVariant = (v: GalleryVariantItem) => {
    setActiveSrc(v.src);
    setActiveLabel(v.label);
  };

  return (
    <div className="space-y-3">
      {/* 主图 */}
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={activeSrc}
          srcSet={activeSrcset}
          sizes="(max-width: 1024px) 100vw, 45vw"
          alt={activeLabel ? `${title} · ${activeLabel}` : title}
          className="aspect-square w-full rounded-2xl border border-border object-cover"
        />
        {activeLabel && (
          <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
            {activeLabel}
          </span>
        )}
      </div>

      {/* 产品图缩略条(>1 张才显示) */}
      {productImages.length > 1 && (
        <div className="grid grid-cols-5 gap-2">
          {productImages.map((src, i) => {
            const selected = activeSrc === src && activeLabel === null;
            return (
              <button
                key={`p${i}`}
                type="button"
                onClick={() => pickProduct(src)}
                aria-pressed={selected}
                className={`overflow-hidden rounded-lg transition ${
                  selected ? "ring-2 ring-brand" : "border border-border hover:border-brand/50"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`${title} ${i + 1}`} className="aspect-square w-full object-cover" />
              </button>
            );
          })}
        </div>
      )}

      {/* 按规格查看:每个有图的 SKU 一个带规格名的图块 */}
      {variants.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium text-text-soft">{t("gallery.byVariant")}</p>
          <div className="flex flex-wrap gap-2">
            {variants.map((v, i) => {
              const selected = activeSrc === v.src && activeLabel === v.label;
              return (
                <button
                  key={v.sku || `v${i}`}
                  type="button"
                  onClick={() => pickVariant(v)}
                  aria-pressed={selected}
                  title={v.sku ? `${v.label}（${v.sku}）` : v.label}
                  className={`flex items-center gap-2 rounded-xl p-1 pr-2.5 text-xs transition ${
                    selected
                      ? "bg-brand/5 ring-2 ring-brand"
                      : "border border-border hover:border-brand/50"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={v.src} alt={v.label} className="h-9 w-9 rounded-lg object-cover" />
                  <span className="max-w-[10rem] truncate text-text">{v.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
