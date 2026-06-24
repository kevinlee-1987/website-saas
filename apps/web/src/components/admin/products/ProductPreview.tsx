"use client";

import { Badge } from "@site-builder/ui";
import { mediaSrc } from "@/lib/api";
import type { BlockNode, ProductSpec, ProductDocument } from "@/lib/api";
import { BlockPreview } from "@/components/admin/blocks/BlockPreview";

// 后台产品预览(client):按前台产品页大致排布展示草稿内容。
// 主图 + 图集缩略 / 标题 / 价格区间 + MOQ + 交期 / 富详情区块(复用 BlockPreview 视觉)。
// 富详情为空时回退 description 纯文本。纯展示,不发请求。
export function ProductPreview({
  title,
  description,
  images,
  blocks,
  specs,
  documents,
  moq,
  leadTime,
  variants,
}: {
  title: string;
  description?: string;
  images: string[];
  blocks: BlockNode[];
  specs?: ProductSpec[];
  documents?: ProductDocument[];
  moq?: number;
  leadTime?: string;
  variants: { basePrice: string }[];
}) {
  // 预览也按提交规则过滤空行,所见即所得。
  const specRows = (specs ?? []).filter((s) => s.label.trim() || s.value.trim());
  const docRows = (documents ?? []).filter((d) => d.url.trim());
  const prices = variants
    .map((v) => Number(v.basePrice))
    .filter((n) => !Number.isNaN(n) && n > 0)
    .sort((a, b) => a - b);
  const from = prices[0];
  const to = prices[prices.length - 1];
  const priceLabel =
    from === undefined
      ? null
      : from === to
        ? `¥${from}`
        : `¥${from} – ¥${to}`;

  return (
    <div data-skin-root className="space-y-8 rounded-xl bg-canvas p-4 text-text">
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        {/* 主图 + 图集 */}
        {images.length > 0 ? (
          <div className="space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={mediaSrc(images[0])}
              alt={title}
              className="aspect-square w-full rounded-2xl border border-border object-cover"
            />
            {images.length > 1 && (
              <div className="grid grid-cols-5 gap-2">
                {images.slice(1).map((img, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={i}
                    src={mediaSrc(img)}
                    alt={`${title} ${i + 2}`}
                    className="aspect-square w-full rounded-lg border border-border object-cover"
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div
            className="grid aspect-square place-items-center rounded-2xl border border-border"
            style={{ background: "rgb(var(--brand) / 0.08)" }}
          >
            <span className="text-6xl font-bold" style={{ color: "rgb(var(--brand))" }}>
              {(title || "P").slice(0, 1)}
            </span>
          </div>
        )}

        {/* 信息 */}
        <div className="space-y-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text">{title || "（未命名产品）"}</h1>
            {description && <p className="mt-2 leading-relaxed text-text-soft">{description}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {moq != null && <Badge tone="info">MOQ {moq}</Badge>}
            {leadTime && <Badge tone="neutral">交期 {leadTime}</Badge>}
            {priceLabel && <Badge tone="brand">{priceLabel}</Badge>}
          </div>

          {/* 规格参数表 */}
          {specRows.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-border">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  {specRows.map((s, i) => (
                    <tr key={i}>
                      <th className="w-1/3 bg-surface-2 px-3 py-2 text-left font-medium text-text-soft">
                        {s.label || "—"}
                      </th>
                      <td className="px-3 py-2 text-text">{s.value || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 文档 / 规格书下载 */}
          {docRows.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-text">文档 / 规格书</p>
              <ul className="space-y-1">
                {docRows.map((d, i) => (
                  <li key={i}>
                    <a
                      href={mediaSrc(d.url)}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-brand hover:underline"
                    >
                      <span aria-hidden>↓</span>
                      {d.name || d.url}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* 富详情 */}
      {blocks.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-border">
          <BlockPreview blocks={blocks} selectedId={null} onSelect={() => {}} />
        </div>
      ) : description ? (
        <p className="whitespace-pre-line leading-relaxed text-text-soft">{description}</p>
      ) : (
        <p className="text-sm text-text-soft">暂无富详情区块（前台将回退「描述」纯文本）。</p>
      )}
    </div>
  );
}
