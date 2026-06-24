import type { BlockType } from "@/lib/api";

// 区块库分类(Elementor 风格的左侧块库分组)。每个 type 恰好归一类。
export const BLOCK_CATEGORIES: { key: string; label: string; types: BlockType[] }[] = [
  { key: "layout", label: "版式", types: ["hero", "carousel", "imageText", "cta", "banner"] },
  { key: "content", label: "内容", types: ["richText", "features", "faq", "stats", "steps", "bento"] },
  { key: "media", label: "媒体", types: ["gallery", "video"] },
  { key: "dynamic", label: "动态列表", types: ["productGrid", "blogList", "contactForm"] },
  { key: "social", label: "口碑展示", types: ["testimonials", "logoWall", "team", "pricing"] },
];

// 每个 type 用哪个图标字形。
const GLYPH: Record<BlockType, string> = {
  hero: "hero",
  carousel: "carousel",
  imageText: "imageText",
  cta: "button",
  richText: "text",
  features: "grid",
  faq: "faq",
  gallery: "image",
  video: "video",
  productGrid: "grid",
  blogList: "list",
  contactForm: "form",
  testimonials: "quote",
  logoWall: "logos",
  team: "team",
  pricing: "price",
  stats: "stats",
  banner: "banner",
  steps: "steps",
  bento: "bento",
};

// 行内 SVG 图标(线性,24x24,跟随 currentColor)。
function glyphSvg(glyph: string): React.ReactNode {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (glyph) {
    case "hero":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <line x1="7" y1="10" x2="17" y2="10" />
          <line x1="7" y1="14" x2="13" y2="14" />
        </svg>
      );
    case "carousel":
      return (
        <svg {...common}>
          <rect x="6" y="6" width="12" height="12" rx="2" />
          <path d="M3 9v6" />
          <path d="M21 9v6" />
        </svg>
      );
    case "imageText":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="8" height="14" rx="1" />
          <line x1="14" y1="8" x2="21" y2="8" />
          <line x1="14" y1="12" x2="21" y2="12" />
          <line x1="14" y1="16" x2="19" y2="16" />
        </svg>
      );
    case "button":
      return (
        <svg {...common}>
          <rect x="4" y="9" width="16" height="6" rx="3" />
        </svg>
      );
    case "text":
      return (
        <svg {...common}>
          <line x1="5" y1="7" x2="19" y2="7" />
          <line x1="5" y1="12" x2="19" y2="12" />
          <line x1="5" y1="17" x2="14" y2="17" />
        </svg>
      );
    case "grid":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="7" height="7" rx="1" />
          <rect x="13" y="4" width="7" height="7" rx="1" />
          <rect x="4" y="13" width="7" height="7" rx="1" />
          <rect x="13" y="13" width="7" height="7" rx="1" />
        </svg>
      );
    case "faq":
      return (
        <svg {...common}>
          <path d="M21 11.5a8.38 8.38 0 0 1-9 8.5 9 9 0 0 1-4-1L3 20l1-4a8.5 8.5 0 0 1-1-4 8.38 8.38 0 0 1 8.5-9 8.5 8.5 0 0 1 9 8.5Z" />
          <line x1="12" y1="11" x2="12" y2="11.5" />
          <path d="M10.5 9a1.6 1.6 0 0 1 3 .6c0 1-1.5 1.4-1.5 1.9" />
        </svg>
      );
    case "image":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <circle cx="8.5" cy="10" r="1.5" />
          <path d="m21 16-5-4-9 7" />
        </svg>
      );
    case "video":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m10 9 5 3-5 3z" />
        </svg>
      );
    case "list":
      return (
        <svg {...common}>
          <circle cx="5" cy="7" r="1" />
          <circle cx="5" cy="12" r="1" />
          <circle cx="5" cy="17" r="1" />
          <line x1="9" y1="7" x2="19" y2="7" />
          <line x1="9" y1="12" x2="19" y2="12" />
          <line x1="9" y1="17" x2="19" y2="17" />
        </svg>
      );
    case "form":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="6" rx="1" />
          <rect x="4" y="13" width="16" height="3" rx="1" />
          <rect x="4" y="18" width="7" height="3" rx="1.5" />
        </svg>
      );
    case "quote":
      return (
        <svg {...common}>
          <path d="M7 7H4v5h3l-1.5 4M17 7h-3v5h3l-1.5 4" />
        </svg>
      );
    case "logos":
      return (
        <svg {...common}>
          <rect x="3" y="7" width="5" height="4" rx="1" />
          <rect x="10" y="7" width="5" height="4" rx="1" />
          <rect x="17" y="7" width="4" height="4" rx="1" />
          <rect x="3" y="14" width="5" height="4" rx="1" />
          <rect x="10" y="14" width="5" height="4" rx="1" />
          <rect x="17" y="14" width="4" height="4" rx="1" />
        </svg>
      );
    case "team":
      return (
        <svg {...common}>
          <circle cx="8" cy="9" r="2.5" />
          <circle cx="16" cy="9" r="2.5" />
          <path d="M3.5 19a4.5 4.5 0 0 1 9 0M11.5 19a4.5 4.5 0 0 1 9 0" />
        </svg>
      );
    case "price":
      return (
        <svg {...common}>
          <path d="M3 11V5a2 2 0 0 1 2-2h6l9 9-8 8-9-9Z" />
          <circle cx="7.5" cy="7.5" r="1.2" />
        </svg>
      );
    case "stats":
      return (
        <svg {...common}>
          <line x1="6" y1="20" x2="6" y2="13" />
          <line x1="12" y1="20" x2="12" y2="8" />
          <line x1="18" y1="20" x2="18" y2="11" />
        </svg>
      );
    case "banner":
      return (
        <svg {...common}>
          <rect x="3" y="7" width="18" height="10" rx="2" />
          <line x1="7" y1="12" x2="13" y2="12" />
          <rect x="15.5" y="10.5" width="3" height="3" rx="1.5" />
        </svg>
      );
    case "steps":
      return (
        <svg {...common}>
          <circle cx="6" cy="12" r="2" />
          <circle cx="18" cy="12" r="2" />
          <line x1="8" y1="12" x2="16" y2="12" />
        </svg>
      );
    case "bento":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="9" height="9" rx="1" />
          <rect x="15" y="4" width="5" height="4" rx="1" />
          <rect x="15" y="10" width="5" height="3" rx="1" />
          <rect x="4" y="15" width="16" height="5" rx="1" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="2" />
        </svg>
      );
  }
}

export function BlockIcon({ type }: { type: BlockType }) {
  return <>{glyphSvg(GLYPH[type] ?? "default")}</>;
}
