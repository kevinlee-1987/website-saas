"use client";

import { useState } from "react";
import type { BlockNode } from "@/lib/api";
import { mediaSrc } from "@/lib/api";
import { Markdown } from "@/components/site/Markdown";
import {
  FeaturesBlock,
  CtaBlock,
  FaqBlock,
  TestimonialsBlock,
  GalleryBlock,
  ImageTextBlock,
  PricingBlock,
  TeamBlock,
  LogoWallBlock,
  StatsBlock,
  BannerBlock,
  StepsBlock,
  BentoBlock,
  HeroBlock,
} from "@/components/site/blocks/sections";
import {
  asHero,
  asRichText,
  asImageText,
  asFeatures,
  asProductGrid,
  asGallery,
  asCta,
  asContactForm,
  asVideo,
  asCarousel,
  asBlogList,
  asTestimonials,
  asFaq,
  asPricing,
  asTeam,
  asLogoWall,
  asStats,
  asBanner,
  asSteps,
  asBento,
  resolveVideo,
} from "@/components/site/blocks/types";

// 编辑器中栏实时预览(client)。静态区块与前台渲染视觉一致;
// productGrid/contactForm 需服务端数据,这里渲染占位说明(发布后前台拉真数据)。
// 点击区块预览块即选中(onSelect),选中块描边高亮。
export function BlockPreview({
  blocks,
  selectedId,
  onSelect,
  onMove,
  onDuplicate,
  onRemove,
  onReorder,
  readOnly = false,
  style,
}: {
  blocks: BlockNode[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMove?: (id: string, dir: -1 | 1) => void;
  onDuplicate?: (id: string) => void;
  onRemove?: (id: string) => void;
  /** 拖拽排序:把 fromId 移到 toId 之前。 */
  onReorder?: (fromId: string, toId: string) => void;
  readOnly?: boolean;
  style?: React.CSSProperties;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  if (blocks.length === 0) {
    return (
      <div className="grid h-full place-items-center p-10 text-center text-sm text-text-soft">
        从左侧添加区块，这里会实时预览。
      </div>
    );
  }
  return (
    <div data-skin-root style={style} className="bg-canvas text-text" onClickCapture={readOnly ? (event) => {
      if ((event.target as HTMLElement).closest('a')) event.preventDefault();
    } : undefined}>
      {blocks.map((b, i) => {
        const selected = selectedId === b.id;
        // 阻止冒泡:工具条操作不应再触发选中/取消。
        const act = (fn: () => void) => (e: React.MouseEvent) => {
          e.stopPropagation();
          fn();
        };
        const showDropLine = !!dragId && overId === b.id && dragId !== b.id;
        return (
          <div
            key={b.id}
            onClick={() => onSelect(b.id)}
            onDragOver={(e) => {
              if (!dragId) return;
              e.preventDefault();
              if (overId !== b.id) setOverId(b.id);
            }}
            onDrop={(e) => {
              if (!dragId) return;
              e.preventDefault();
              if (dragId !== b.id) onReorder?.(dragId, b.id);
              setDragId(null);
              setOverId(null);
            }}
            className={`group relative cursor-pointer transition-shadow ${
              selected ? "ring-2 ring-brand ring-inset" : "hover:ring-1 hover:ring-border"
            } ${dragId === b.id ? "opacity-50" : ""}`}
          >
            {/* 拖放位置指示线 */}
            {showDropLine && (
              <div className="absolute inset-x-0 top-0 z-20 h-1 bg-brand" aria-hidden />
            )}
            {/* 悬浮工具条:hover 或选中时显示。拖动手柄 + 上移/下移/复制/删除。 */}
            {!readOnly && <div
              className={`absolute right-2 top-2 z-10 flex items-center gap-0.5 rounded-lg border border-border bg-surface/95 p-0.5 shadow-card backdrop-blur transition-opacity ${
                selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              }`}
            >
              <button
                type="button"
                aria-label="拖动排序"
                title="拖动排序"
                draggable
                onClick={(e) => e.stopPropagation()}
                onDragStart={(e) => {
                  e.stopPropagation();
                  setDragId(b.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", b.id);
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setOverId(null);
                }}
                className="grid h-7 w-7 cursor-grab place-items-center rounded text-sm text-text-soft hover:bg-surface-2 hover:text-text active:cursor-grabbing"
              >
                ⠿
              </button>
              <ToolBtn label="上移" disabled={i === 0} onClick={act(() => onMove?.(b.id, -1))}>
                ↑
              </ToolBtn>
              <ToolBtn
                label="下移"
                disabled={i === blocks.length - 1}
                onClick={act(() => onMove?.(b.id, 1))}
              >
                ↓
              </ToolBtn>
              <ToolBtn label="复制" onClick={act(() => onDuplicate?.(b.id))}>
                ⧉
              </ToolBtn>
              <ToolBtn label="删除" danger onClick={act(() => onRemove?.(b.id))}>
                ✕
              </ToolBtn>
            </div>}
            <BlockPreviewBody block={b} />
          </div>
        );
      })}
    </div>
  );
}

function ToolBtn({
  children,
  label,
  onClick,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  label: string;
  onClick: (e: React.MouseEvent) => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid h-7 w-7 place-items-center rounded text-sm transition-colors disabled:opacity-30 ${
        danger
          ? "text-red-500 hover:bg-red-500/10"
          : "text-text-soft hover:bg-surface-2 hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}

function BlockPreviewBody({ block }: { block: BlockNode }) {
  const p = block.props ?? {};
  switch (block.type) {
    case "hero":
      // 编辑器预览直接复用站点 HeroBlock(含全部变体),bleed=false 避免横向溢出。
      return <HeroBlock {...asHero(p)} variant={block.variant} bleed={false} />;
    case "richText":
      return (
        <section className="mx-auto max-w-3xl px-4 py-8">
          <Markdown content={asRichText(p).markdown || "_（富文本为空）_"} />
        </section>
      );
    case "imageText":
      return <ImageTextBlock {...asImageText(p)} variant={block.variant} card="soft" preview />;
    case "features":
      // 编辑器预览直接复用站点 sections 组件(含变体),真正所见即所得。
      return <FeaturesBlock {...asFeatures(p)} variant={block.variant} card="soft" />;
    case "gallery":
      return <GalleryBlock {...asGallery(p)} variant={block.variant} card="soft" preview />;
    case "cta":
      return <CtaBlock {...asCta(p)} variant={block.variant} />;
    case "productGrid": {
      const v = asProductGrid(p);
      return (
        <section className="mx-auto max-w-5xl px-4 py-10">
          {v.heading && <h2 className="mb-4 text-xl font-bold text-text">{v.heading}</h2>}
          <div className="rounded-xl border border-dashed border-border bg-surface-2 p-6 text-center text-sm text-text-soft">
            产品网格 · 分类「{v.categorySlug || "全部"}」· 最多 {v.limit ?? 8} 个
            <br />
            发布后前台拉取真实已发布产品。
          </div>
        </section>
      );
    }
    case "contactForm": {
      const v = asContactForm(p);
      return (
        <section className="mx-auto max-w-2xl px-4 py-10">
          {v.heading && <h2 className="mb-4 text-xl font-bold text-text">{v.heading}</h2>}
          <div className="rounded-xl border border-dashed border-border bg-surface-2 p-6 text-center text-sm text-text-soft">
            嵌入表单 · slug「{v.formSlug || "（未填）"}」
            <br />
            发布后前台按 slug 渲染表单并接收提交。
          </div>
        </section>
      );
    }
    case "video": {
      const v = asVideo(p);
      const ok = !!resolveVideo(v.url);
      // 预览给占位(不实际拉外部 iframe,保持编辑器轻量);标注源是否被识别。
      return (
        <section className="mx-auto max-w-3xl px-4 py-10">
          <div className="grid aspect-video w-full place-items-center rounded-xl border border-dashed border-border bg-surface-2 text-center text-sm text-text-soft">
            <div>
              <div className="text-2xl">▶</div>
              <p className="mt-1">
                {v.url
                  ? ok
                    ? "视频区块 · 已识别来源，发布后前台播放"
                    : "视频区块 · 暂不支持的来源（仅 YouTube / Vimeo / .mp4）"
                  : "视频区块 · 填写链接后这里预览"}
              </p>
            </div>
          </div>
          {v.caption && <p className="mt-2 text-center text-xs text-text-soft">{v.caption}</p>}
        </section>
      );
    }
    case "carousel": {
      const v = asCarousel(p);
      const first = v.slides[0];
      return (
        <section>
          {first?.image ? (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaSrc(first.image)} alt="" className="aspect-[21/9] w-full object-cover" />
              {first.caption && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-4">
                  <p className="font-semibold text-white">{first.caption}</p>
                </div>
              )}
              {v.slides.length > 1 && (
                <span className="absolute right-3 top-3 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white">
                  轮播 {v.slides.length} 张
                </span>
              )}
            </div>
          ) : (
            <div className="grid aspect-[21/9] place-items-center bg-surface-2 text-sm text-text-soft">
              轮播 · 添加幻灯片图片
            </div>
          )}
        </section>
      );
    }
    case "blogList": {
      const v = asBlogList(p);
      return (
        <section className="mx-auto max-w-5xl px-4 py-10">
          {v.heading && <h2 className="mb-4 text-xl font-bold text-text">{v.heading}</h2>}
          <div className="rounded-xl border border-dashed border-border bg-surface-2 p-6 text-center text-sm text-text-soft">
            文章列表 · 最多 {v.limit ?? 6} 篇
            <br />
            发布后前台拉取真实已发布文章。
          </div>
        </section>
      );
    }
    case "testimonials":
      return <TestimonialsBlock {...asTestimonials(p)} variant={block.variant} card="soft" />;
    case "faq":
      return <FaqBlock {...asFaq(p)} variant={block.variant} card="soft" />;
    case "pricing":
      return <PricingBlock {...asPricing(p)} variant={block.variant} card="soft" />;
    case "team":
      return <TeamBlock {...asTeam(p)} variant={block.variant} card="soft" />;
    case "logoWall":
      return <LogoWallBlock {...asLogoWall(p)} variant={block.variant} />;
    case "stats":
      return <StatsBlock {...asStats(p)} variant={block.variant} card="soft" />;
    case "banner":
      return <BannerBlock {...asBanner(p)} variant={block.variant} />;
    case "steps":
      return <StepsBlock {...asSteps(p)} variant={block.variant} card="soft" />;
    case "bento":
      return <BentoBlock {...asBento(p)} variant={block.variant} card="soft" />;
    default:
      return null;
  }
}
