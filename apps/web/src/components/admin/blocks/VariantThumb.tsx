// 变体 mini 缩略图:用纯 SVG 示意图(无图片资源,跟随 currentColor)给每个变体一个一眼可辨的版式草图。
// 按 variant id 关键字 + 区块 type 映射到一组可复用的示意形状;匹配不到给通用兜底。
// 仅用于编辑器变体选择器(零参数选择 UX),不进对外站点。

type Shape =
  | "cols3"
  | "cols2"
  | "rows"
  | "carousel"
  | "marquee"
  | "split"
  | "alternating"
  | "bento"
  | "centered"
  | "full"
  | "minimal"
  | "card"
  | "circles"
  | "bigNum"
  | "stepsH"
  | "timeline"
  | "accordion"
  | "fallback";

// variant id(+ type)→ 示意形状。顺序:先具体后宽泛。
function pickShape(type: string, id: string): Shape {
  const k = id.toLowerCase();
  const has = (s: string) => k.includes(s);

  // 区块语义优先的几个特例
  if (type === "stats") return "bigNum";
  if (type === "steps") return has("vertical") ? "timeline" : "stepsH";
  if (type === "team") return has("circle") ? "circles" : has("list") ? "rows" : "cols3";
  if (type === "logoWall") return has("grid") ? "cols3" : "marquee";
  if (type === "faq") return has("two") ? "cols2" : has("border") ? "rows" : "accordion";

  // 通用关键字
  if (has("grid-3") || has("columns-3") || has("cards-3") || has("comparison")) return "cols3";
  if (has("grid-2") || has("two") || has("columns-2")) return "cols2";
  if (has("marquee")) return "marquee";
  if (has("carousel") || has("strip")) return "carousel";
  if (has("masonry") || has("bento")) return "bento";
  if (has("alternating")) return "alternating";
  if (has("split") || has("image-left") || has("image-right")) return "split";
  if (has("list") || has("rows") || has("stacked")) return "rows";
  if (has("fullbleed") || has("image")) return "full";
  if (has("minimal")) return "minimal";
  if (has("card") || has("boxed") || has("overlap")) return "card";
  if (has("single") || has("quote") || has("centered") || has("band")) return "centered";
  if (has("inline")) return "rows";
  return "fallback";
}

// 共用 SVG 外框
const VB = { width: 40, height: 26, viewBox: "0 0 40 26" } as const;
const fill = "currentColor";

function ShapeSvg({ shape }: { shape: Shape }) {
  switch (shape) {
    case "cols3":
      return (
        <svg {...VB} fill="none">
          <rect x="3" y="6" width="10" height="14" rx="1.5" fill={fill} opacity="0.85" />
          <rect x="15" y="6" width="10" height="14" rx="1.5" fill={fill} opacity="0.55" />
          <rect x="27" y="6" width="10" height="14" rx="1.5" fill={fill} opacity="0.85" />
        </svg>
      );
    case "cols2":
      return (
        <svg {...VB} fill="none">
          <rect x="4" y="6" width="15" height="14" rx="1.5" fill={fill} opacity="0.85" />
          <rect x="21" y="6" width="15" height="14" rx="1.5" fill={fill} opacity="0.55" />
        </svg>
      );
    case "rows":
      return (
        <svg {...VB} fill="none">
          <rect x="4" y="5" width="32" height="4" rx="1.5" fill={fill} opacity="0.85" />
          <rect x="4" y="11" width="32" height="4" rx="1.5" fill={fill} opacity="0.6" />
          <rect x="4" y="17" width="24" height="4" rx="1.5" fill={fill} opacity="0.4" />
        </svg>
      );
    case "carousel":
      return (
        <svg {...VB} fill="none">
          <rect x="5" y="6" width="13" height="14" rx="1.5" fill={fill} opacity="0.85" />
          <rect x="20" y="6" width="13" height="14" rx="1.5" fill={fill} opacity="0.55" />
          <rect x="35" y="6" width="6" height="14" rx="1.5" fill={fill} opacity="0.3" />
        </svg>
      );
    case "marquee":
      return (
        <svg {...VB} fill="none">
          {[3, 13, 23, 33].map((x, i) => (
            <rect key={x} x={x} y="10" width="7" height="6" rx="1" fill={fill} opacity={0.4 + (i % 2) * 0.3} />
          ))}
        </svg>
      );
    case "split":
      return (
        <svg {...VB} fill="none">
          <rect x="4" y="5" width="16" height="16" rx="1.5" fill={fill} opacity="0.8" />
          <rect x="23" y="7" width="13" height="3" rx="1.5" fill={fill} opacity="0.6" />
          <rect x="23" y="12" width="13" height="3" rx="1.5" fill={fill} opacity="0.45" />
          <rect x="23" y="17" width="8" height="3" rx="1.5" fill={fill} opacity="0.3" />
        </svg>
      );
    case "alternating":
      return (
        <svg {...VB} fill="none">
          <rect x="4" y="4" width="13" height="7" rx="1.5" fill={fill} opacity="0.8" />
          <rect x="19" y="5" width="17" height="2.5" rx="1.2" fill={fill} opacity="0.45" />
          <rect x="23" y="15" width="13" height="7" rx="1.5" fill={fill} opacity="0.8" />
          <rect x="4" y="16" width="17" height="2.5" rx="1.2" fill={fill} opacity="0.45" />
        </svg>
      );
    case "bento":
      return (
        <svg {...VB} fill="none">
          <rect x="4" y="5" width="18" height="16" rx="1.5" fill={fill} opacity="0.85" />
          <rect x="24" y="5" width="12" height="7" rx="1.5" fill={fill} opacity="0.55" />
          <rect x="24" y="14" width="12" height="7" rx="1.5" fill={fill} opacity="0.4" />
        </svg>
      );
    case "centered":
      return (
        <svg {...VB} fill="none">
          <rect x="10" y="6" width="20" height="4" rx="1.5" fill={fill} opacity="0.85" />
          <rect x="6" y="12" width="28" height="2.5" rx="1.2" fill={fill} opacity="0.5" />
          <rect x="14" y="17" width="12" height="3.5" rx="1.75" fill={fill} opacity="0.7" />
        </svg>
      );
    case "full":
      return (
        <svg {...VB} fill="none">
          <rect x="3" y="4" width="34" height="18" rx="2" fill={fill} opacity="0.5" />
          <rect x="9" y="9" width="22" height="3.5" rx="1.5" fill={fill} opacity="0.95" />
          <rect x="13" y="15" width="14" height="2.5" rx="1.2" fill={fill} opacity="0.8" />
        </svg>
      );
    case "minimal":
      return (
        <svg {...VB} fill="none">
          <rect x="4" y="7" width="18" height="4" rx="1.5" fill={fill} opacity="0.85" />
          <rect x="4" y="14" width="28" height="2.5" rx="1.2" fill={fill} opacity="0.45" />
        </svg>
      );
    case "card":
      return (
        <svg {...VB} fill="none">
          <rect x="6" y="4" width="28" height="18" rx="2.5" fill={fill} opacity="0.2" />
          <rect x="11" y="8" width="18" height="3.5" rx="1.5" fill={fill} opacity="0.9" />
          <rect x="14" y="14" width="12" height="2.5" rx="1.2" fill={fill} opacity="0.6" />
        </svg>
      );
    case "circles":
      return (
        <svg {...VB} fill="none">
          {[9, 20, 31].map((cx) => (
            <circle key={cx} cx={cx} cy="11" r="4.5" fill={fill} opacity="0.7" />
          ))}
          {[9, 20, 31].map((cx) => (
            <rect key={cx} x={cx - 4} y="18" width="8" height="2.5" rx="1.2" fill={fill} opacity="0.4" />
          ))}
        </svg>
      );
    case "bigNum":
      return (
        <svg {...VB} fill="none">
          {[6, 20, 34].map((cx) => (
            <g key={cx}>
              <rect x={cx - 4} y="6" width="8" height="7" rx="1.5" fill={fill} opacity="0.9" />
              <rect x={cx - 5} y="16" width="10" height="2.5" rx="1.2" fill={fill} opacity="0.45" />
            </g>
          ))}
        </svg>
      );
    case "stepsH":
      return (
        <svg {...VB} fill="none">
          <line x1="8" y1="13" x2="32" y2="13" stroke={fill} strokeWidth="1.5" opacity="0.4" />
          {[8, 20, 32].map((cx) => (
            <circle key={cx} cx={cx} cy="13" r="3.5" fill={fill} opacity="0.85" />
          ))}
        </svg>
      );
    case "timeline":
      return (
        <svg {...VB} fill="none">
          <line x1="9" y1="5" x2="9" y2="21" stroke={fill} strokeWidth="1.5" opacity="0.4" />
          {[7, 13, 19].map((cy) => (
            <g key={cy}>
              <circle cx="9" cy={cy} r="2.5" fill={fill} opacity="0.85" />
              <rect x="15" y={cy - 1.25} width="20" height="2.5" rx="1.2" fill={fill} opacity="0.45" />
            </g>
          ))}
        </svg>
      );
    case "accordion":
      return (
        <svg {...VB} fill="none">
          {[5, 12, 19].map((y) => (
            <g key={y}>
              <rect x="4" y={y} width="26" height="4" rx="1.5" fill={fill} opacity="0.6" />
              <path d={`M34 ${y + 1}v2M33 ${y + 2}h2`} stroke={fill} strokeWidth="1" opacity="0.7" />
            </g>
          ))}
        </svg>
      );
    case "fallback":
    default:
      return (
        <svg {...VB} fill="none">
          <rect x="5" y="5" width="30" height="16" rx="2" fill={fill} opacity="0.5" />
        </svg>
      );
  }
}

export function VariantThumb({ type, variantId }: { type: string; variantId: string }) {
  return <ShapeSvg shape={pickShape(type, variantId)} />;
}
