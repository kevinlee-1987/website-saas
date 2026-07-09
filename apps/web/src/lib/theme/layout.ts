import type { NavLayout, HeroLayout, CardLayout, LayoutVariant } from "@contracts/theme.contract";
import { DEFAULT_LAYOUT } from "@contracts/theme.contract";

// 布局变体解析(结构 token,不只换色)。与 lib/theme/tokens.ts(颜色/字体白名单)平行:
// 这里把 tokens 里的 navLayout/heroLayout/cardLayout **严格按枚举校验**,非法/缺失回退
// DEFAULT_LAYOUT。绝不把原始串注入 DOM/class——只在闭合枚举内取值,由 SiteShell /
// BlockRenderer / SitePreview 按值切换 DOM 排布。

export type { NavLayout, HeroLayout, CardLayout, LayoutVariant };

const NAV_LAYOUTS: readonly NavLayout[] = ["left", "center", "split"];
const HERO_LAYOUTS: readonly HeroLayout[] = ["centered", "split", "fullbleed", "minimal", "card"];
const CARD_LAYOUTS: readonly CardLayout[] = ["soft", "bordered", "sharp"];

const isNav = (v: unknown): v is NavLayout =>
  typeof v === "string" && (NAV_LAYOUTS as readonly string[]).includes(v);
const isHero = (v: unknown): v is HeroLayout =>
  typeof v === "string" && (HERO_LAYOUTS as readonly string[]).includes(v);
const isCard = (v: unknown): v is CardLayout =>
  typeof v === "string" && (CARD_LAYOUTS as readonly string[]).includes(v);

export type ResolvedLayout = Required<LayoutVariant>;

// 从 tokens 读出已校验的三段布局。任何非法/缺失项独立回退默认,
// 因此即便部分非法也能拿到一个完整合法的布局。
export function resolveLayout(
  tokens: Record<string, string | number> | undefined | null,
): ResolvedLayout {
  const t = tokens ?? {};
  return {
    nav: isNav(t.navLayout) ? t.navLayout : DEFAULT_LAYOUT.nav,
    hero: isHero(t.heroLayout) ? t.heroLayout : DEFAULT_LAYOUT.hero,
    card: isCard(t.cardLayout) ? t.cardLayout : DEFAULT_LAYOUT.card,
  };
}

export { DEFAULT_LAYOUT };
