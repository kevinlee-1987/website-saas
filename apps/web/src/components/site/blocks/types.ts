import type {
  BlockNode,
  HeroProps,
  RichTextProps,
  ImageTextProps,
  FeaturesProps,
  ProductGridProps,
  GalleryProps,
  CtaProps,
  ContactFormProps,
  VideoProps,
  CarouselProps,
  BlogListProps,
  TestimonialsProps,
  FaqProps,
  PricingProps,
  TeamProps,
  LogoWallProps,
  StatsProps,
  BannerProps,
  StepsProps,
  BentoProps,
} from "@/lib/api";

// 区块 props 是 Record<string, unknown>(契约不强约束运行时形态)。
// 渲染前用这些 narrow 帮手把 props 收成各区块的强类型,缺失字段给安全缺省。
export function asHero(p: Record<string, unknown>): HeroProps {
  return {
    heading: str(p.heading),
    subheading: optStr(p.subheading),
    ctaLabel: optStr(p.ctaLabel),
    ctaUrl: optStr(p.ctaUrl),
    bgImage: optStr(p.bgImage),
  };
}
export function asRichText(p: Record<string, unknown>): RichTextProps {
  return { markdown: str(p.markdown) };
}
export function asImageText(p: Record<string, unknown>): ImageTextProps {
  return {
    image: optStr(p.image),
    heading: optStr(p.heading),
    body: optStr(p.body),
    imageSide: p.imageSide === "right" ? "right" : "left",
  };
}
export function asFeatures(p: Record<string, unknown>): FeaturesProps {
  const items = Array.isArray(p.items) ? p.items : [];
  return {
    heading: optStr(p.heading),
    items: items
      .filter((it): it is Record<string, unknown> => !!it && typeof it === "object")
      .map((it) => ({ title: str(it.title), desc: optStr(it.desc) })),
  };
}
export function asProductGrid(p: Record<string, unknown>): ProductGridProps {
  return {
    heading: optStr(p.heading),
    categorySlug: optStr(p.categorySlug),
    limit: typeof p.limit === "number" && p.limit > 0 ? p.limit : undefined,
  };
}
export function asGallery(p: Record<string, unknown>): GalleryProps {
  const raw = Array.isArray(p.images) ? p.images : [];
  // 编辑器 list+itemFields 存为 [{url}],也兼容裸字符串数组。
  const images = raw
    .map((it) => (typeof it === "string" ? it : it && typeof it === "object" ? str((it as Record<string, unknown>).url) : ""))
    .filter(Boolean);
  return { images };
}
export function asCta(p: Record<string, unknown>): CtaProps {
  return {
    heading: str(p.heading),
    body: optStr(p.body),
    buttonLabel: optStr(p.buttonLabel),
    buttonUrl: optStr(p.buttonUrl),
    image: optStr(p.image),
  };
}
export function asContactForm(p: Record<string, unknown>): ContactFormProps {
  return { formSlug: str(p.formSlug), heading: optStr(p.heading) };
}
export function asVideo(p: Record<string, unknown>): VideoProps {
  return { url: str(p.url), caption: optStr(p.caption) };
}
function rows(v: unknown): Record<string, unknown>[] {
  return (Array.isArray(v) ? v : []).filter(
    (it): it is Record<string, unknown> => !!it && typeof it === "object",
  );
}
export function asCarousel(p: Record<string, unknown>): CarouselProps {
  return {
    slides: rows(p.slides)
      .map((it) => ({
        image: str(it.image),
        caption: optStr(it.caption),
        ctaLabel: optStr(it.ctaLabel),
        ctaUrl: optStr(it.ctaUrl),
      }))
      .filter((s) => s.image),
  };
}
export function asBlogList(p: Record<string, unknown>): BlogListProps {
  return {
    heading: optStr(p.heading),
    limit: typeof p.limit === "number" && p.limit > 0 ? p.limit : undefined,
  };
}
export function asTestimonials(p: Record<string, unknown>): TestimonialsProps {
  return {
    heading: optStr(p.heading),
    items: rows(p.items)
      .map((it) => ({
        quote: str(it.quote),
        author: str(it.author),
        role: optStr(it.role),
        avatar: optStr(it.avatar),
      }))
      .filter((t) => t.quote),
  };
}
export function asFaq(p: Record<string, unknown>): FaqProps {
  return {
    heading: optStr(p.heading),
    items: rows(p.items)
      .map((it) => ({ q: str(it.q), a: str(it.a) }))
      .filter((f) => f.q),
  };
}
export function asPricing(p: Record<string, unknown>): PricingProps {
  return {
    heading: optStr(p.heading),
    plans: rows(p.plans)
      .map((it) => ({
        name: str(it.name),
        price: str(it.price),
        period: optStr(it.period),
        features: optStr(it.features),
        ctaLabel: optStr(it.ctaLabel),
        ctaUrl: optStr(it.ctaUrl),
        highlighted: it.highlighted === "yes" ? "yes" : "no",
      }))
      .filter((pl) => pl.name),
  };
}
export function asTeam(p: Record<string, unknown>): TeamProps {
  return {
    heading: optStr(p.heading),
    members: rows(p.members)
      .map((it) => ({
        name: str(it.name),
        role: optStr(it.role),
        avatar: optStr(it.avatar),
        bio: optStr(it.bio),
      }))
      .filter((m) => m.name),
  };
}
export function asLogoWall(p: Record<string, unknown>): LogoWallProps {
  return {
    heading: optStr(p.heading),
    logos: rows(p.logos)
      .map((it) => ({ image: str(it.image), name: optStr(it.name), url: optStr(it.url) }))
      .filter((l) => l.image),
  };
}
export function asStats(p: Record<string, unknown>): StatsProps {
  return {
    heading: optStr(p.heading),
    items: rows(p.items)
      .map((it) => ({ value: str(it.value), label: str(it.label) }))
      .filter((s) => s.value || s.label),
  };
}
export function asBanner(p: Record<string, unknown>): BannerProps {
  return {
    heading: str(p.heading),
    body: optStr(p.body),
    ctaLabel: optStr(p.ctaLabel),
    ctaUrl: optStr(p.ctaUrl),
    bgImage: optStr(p.bgImage),
  };
}
export function asSteps(p: Record<string, unknown>): StepsProps {
  return {
    heading: optStr(p.heading),
    items: rows(p.items)
      .map((it) => ({ title: str(it.title), desc: optStr(it.desc) }))
      .filter((s) => s.title),
  };
}
export function asBento(p: Record<string, unknown>): BentoProps {
  return {
    heading: optStr(p.heading),
    items: rows(p.items)
      .map((it) => ({ title: str(it.title), desc: optStr(it.desc), image: optStr(it.image) }))
      .filter((s) => s.title || s.image),
  };
}

// 视频源解析:把用户填的 url 归一成可安全渲染的形态。
// 前端只认 youtube / vimeo / 直链或 /uploads 下的 mp4(与后端白名单双保险),
// 其它一律返 null(渲染端给"不支持的视频源"占位,绝不嵌入任意 iframe)。
export type VideoEmbed =
  | { kind: "iframe"; src: string }   // youtube / vimeo 嵌入地址
  | { kind: "file"; src: string };    // mp4 直链
export function resolveVideo(url: string | undefined): VideoEmbed | null {
  if (!url) return null;
  const u = url.trim();

  // YouTube: watch?v= / youtu.be/ / 已是 embed
  const yt =
    u.match(/^https?:\/\/(?:www\.)?youtube\.com\/watch\?(?:.*&)?v=([\w-]{6,})/i) ??
    u.match(/^https?:\/\/youtu\.be\/([\w-]{6,})/i) ??
    u.match(/^https?:\/\/(?:www\.)?youtube\.com\/embed\/([\w-]{6,})/i);
  if (yt) return { kind: "iframe", src: `https://www.youtube.com/embed/${yt[1]}` };

  // Vimeo: vimeo.com/<id> / 已是 player.vimeo.com/video/<id>
  const vm =
    u.match(/^https?:\/\/(?:www\.)?vimeo\.com\/(\d+)/i) ??
    u.match(/^https?:\/\/player\.vimeo\.com\/video\/(\d+)/i);
  if (vm) return { kind: "iframe", src: `https://player.vimeo.com/video/${vm[1]}` };

  // 直链 mp4(http(s) 或 站内 /uploads)
  if (/^(https?:\/\/[^\s]+|\/uploads\/[^\s]+)\.mp4(\?[^\s]*)?$/i.test(u)) {
    return { kind: "file", src: u };
  }
  return null;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}
function optStr(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

// 站内/外链白名单:仅 / 或 http(s),否则返 undefined(渲染端不挂 href / 渲染为 <span>)。
export function safeHref(url: string | undefined): string | undefined {
  if (!url) return undefined;
  return /^(https?:\/\/|\/)/i.test(url) ? url : undefined;
}

export type { BlockNode };
