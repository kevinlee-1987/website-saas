import type { BlockNode } from "@/lib/api";
import { mediaSrc } from "@/lib/api";
import { DEFAULT_LAYOUT } from "@/lib/api";
import type { ResolvedLayout } from "@/lib/theme/layout";
import { Markdown } from "@/components/site/Markdown";
import { Reveal } from "@/components/site/Reveal";
import { SiteCTA } from "@/components/site/SiteCTA";
import { BlockProductGrid } from "./BlockProductGrid";
import { BlockContactForm } from "./BlockContactForm";
import { BlockBlogList } from "./BlockBlogList";
import { BlockCarousel } from "./BlockCarousel";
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
  safeHref,
} from "./types";
// 静态区块(含变体)抽到共享 sections,站点与编辑器预览共用一份。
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
} from "./sections";

// 前台区块渲染入口(server component)。按 block.type 分派到各区块组件,
// 套站点主题 token(继承 SiteShell 注入的 CSS 变量:text/surface/brand 等)。
// Soft Structuralism: 品牌色派生柔和阴影 + 克制 mesh 渐变 + squircle + 滚动入场。
// productGrid/contactForm 需异步拉数据,故整个分派函数 async。
export async function BlockRenderer({
  blocks,
  tenantSlug,
  lang,
  layout,
}: {
  blocks: BlockNode[];
  tenantSlug?: string;
  lang?: string;
  /** 站点结构变体(hero/card)。不传 = DEFAULT_LAYOUT,向后兼容。 */
  layout?: ResolvedLayout;
}) {
  const lay = layout ?? DEFAULT_LAYOUT;
  return (
    <>
      {blocks.map((b) => (
        <BlockSwitch key={b.id} block={b} tenantSlug={tenantSlug} lang={lang} layout={lay} />
      ))}
    </>
  );
}

async function BlockSwitch({
  block,
  tenantSlug,
  lang,
  layout,
}: {
  block: BlockNode;
  tenantSlug?: string;
  lang?: string;
  layout: ResolvedLayout;
}) {
  const p = block.props ?? {};
  switch (block.type) {
    case "hero":
      return <HeroBlock {...asHero(p)} variant={block.variant ?? layout.hero} />;
    case "richText":
      return <RichTextBlock {...asRichText(p)} />;
    case "imageText":
      return <ImageTextBlock {...asImageText(p)} variant={block.variant} card={layout.card} />;
    case "features":
      return <FeaturesBlock {...asFeatures(p)} variant={block.variant} card={layout.card} />;
    case "gallery":
      return <GalleryBlock {...asGallery(p)} variant={block.variant} card={layout.card} />;
    case "cta":
      return <CtaBlock {...asCta(p)} variant={block.variant} />;
    case "video":
      return <VideoBlock {...asVideo(p)} />;
    case "productGrid":
      return <BlockProductGrid props={asProductGrid(p)} variant={block.variant} tenantSlug={tenantSlug} lang={lang} />;
    case "contactForm":
      return <BlockContactForm props={asContactForm(p)} tenantSlug={tenantSlug} />;
    case "blogList":
      return <BlockBlogList props={asBlogList(p)} variant={block.variant} tenantSlug={tenantSlug} lang={lang} />;
    case "carousel":
      return <BlockCarousel {...asCarousel(p)} />;
    case "testimonials":
      return <TestimonialsBlock {...asTestimonials(p)} variant={block.variant} card={layout.card} />;
    case "faq":
      return <FaqBlock {...asFaq(p)} variant={block.variant} card={layout.card} />;
    case "pricing":
      return <PricingBlock {...asPricing(p)} variant={block.variant} card={layout.card} />;
    case "team":
      return <TeamBlock {...asTeam(p)} variant={block.variant} card={layout.card} />;
    case "logoWall":
      return <LogoWallBlock {...asLogoWall(p)} variant={block.variant} />;
    case "stats":
      return <StatsBlock {...asStats(p)} variant={block.variant} card={layout.card} />;
    case "banner":
      return <BannerBlock {...asBanner(p)} variant={block.variant} />;
    case "steps":
      return <StepsBlock {...asSteps(p)} variant={block.variant} card={layout.card} />;
    case "bento":
      return <BentoBlock {...asBento(p)} variant={block.variant} card={layout.card} />;
    default:
      return null;
  }
}

// ---------- 静态区块(纯展示,server-render)----------

function RichTextBlock({ markdown }: ReturnType<typeof asRichText>) {
  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:py-20">
      <Reveal>
        <Markdown content={markdown} />
      </Reveal>
    </section>
  );
}

// 视频区块:仅渲染已解析的已知源(youtube/vimeo iframe、mp4 <video>)。
// iframe 显式 sandbox + allow,只允许播放所需能力;无效/不支持的源给占位,绝不嵌入任意 URL。
function VideoBlock({ url, caption }: ReturnType<typeof asVideo>) {
  const v = resolveVideo(url);
  return (
    <section className="mx-auto max-w-4xl px-4 py-16 sm:py-20">
      <Reveal>
        <div
          className="overflow-hidden bg-black"
          style={{ borderRadius: "var(--site-r-lg)", boxShadow: "var(--site-shadow)" }}
        >
          {v?.kind === "iframe" ? (
            <iframe
              src={v.src}
              title={caption ?? "video"}
              className="aspect-video w-full"
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : v?.kind === "file" ? (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video src={mediaSrc(v.src)} controls preload="metadata" className="aspect-video w-full bg-black" />
          ) : (
            <div className="grid aspect-video w-full place-items-center bg-surface-2 text-sm text-text-soft">
              不支持的视频源（仅支持 YouTube / Vimeo / .mp4）
            </div>
          )}
        </div>
        {caption && <p className="mt-3 text-center text-sm text-text-soft">{caption}</p>}
      </Reveal>
    </section>
  );
}

