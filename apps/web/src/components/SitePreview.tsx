"use client";

import { tokensToCssVars } from "@/lib/theme/tokens";
import { resolveLayout } from "@/lib/theme/layout";
import type { CSSProperties } from "react";

const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

// Relative luminance of a hex color (0..1). Used to pick a readable foreground
// against the tenant bg — light bg → dark ink, dark bg → light ink. Without this
// the old preview hardcoded white text and disappeared on light templates
// (#FAFAFA / #FFFFFF / #F5EFE6).
function luminance(hex: string): number {
  if (!HEX.test(hex)) return 0;
  let h = hex.slice(1);
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// A scoped, re-skinnable preview. Tenant tokens are injected as CSS variables on
// THIS element only (data-skin-root), so changing the theme re-skins instantly
// and never blanks the page — the variables just transition to new values.
export function SitePreview({
  tokens,
  templateKey,
  category,
  compact = false,
  radius,
  nav,
  footerNav,
  locales,
  device = "desktop",
}: {
  tokens: Record<string, string | number>;
  templateKey: string;
  category: string;
  /** Smaller scale + tighter spacing for the template gallery grid. */
  compact?: boolean;
  /** Optional template card radius (px) — drives the squircle ladder. */
  radius?: number;
  /** 真实头部导航。非空时渲染真实 label,否则回退占位「产品/方案/关于」。children 非空时项后显示 ▾。 */
  nav?: { label: string; url?: string; children?: { label: string; url?: string }[] }[];
  /** 真实底部导航。用于预览的页脚链接(非 compact 才渲染页脚)。 */
  footerNav?: { label: string; url?: string }[];
  /** 启用语言列表。>1 时显示语言切换器(纯展示)。 */
  locales?: string[];
  /**
   * 预览设备视角。'mobile' 时套手机外壳并切换到移动端排布(由 prop 显式驱动,
   * 不靠 viewport 断点——预览容器很窄,sm: 断点不会触发)。compact 画廊卡不传 = desktop,外观不变。
   */
  device?: "desktop" | "mobile";
}) {
  // 手机视角:导航收成汉堡、hero 纵向堆叠居中、特性单列。compact 与 mobile 不组合。
  const mobile = device === "mobile" && !compact;
  const vars = tokensToCssVars(tokens);
  // 结构变体(经枚举校验,非法回退默认)。让预览 mockup 的头部/首屏/卡片按变体切换。
  const layout = resolveLayout(tokens);

  // Derive a readable foreground from the tenant bg. We compute soft variants
  // here so every text/border in the faux chrome tracks the bg automatically.
  const bgHex = typeof tokens.bg === "string" && HEX.test(tokens.bg) ? tokens.bg : "#0F172A";
  const dark = luminance(bgHex) <= 0.55; // dark bg → light ink
  const fg = dark ? "255 255 255" : "15 23 42";

  // When an explicit `radius` prop is given (template gallery cards), it wins.
  // Otherwise let the token-derived --site-r-* in `vars` flow through, so the
  // theme-console radius token shows up live; fall back to a per-mode default.
  const explicitR = radius && radius > 0 ? radius : undefined;
  const fallbackR = compact ? 12 : 16;
  const radiusVars: Record<string, string> =
    explicitR !== undefined
      ? {
          "--site-r-md": `${explicitR}px`,
          "--site-r-lg": `${Math.round(explicitR * 1.6)}px`,
        }
      : vars["--site-r-md"]
        ? {} // token already set --site-r-* in `vars`
        : {
            "--site-r-md": `${fallbackR}px`,
            "--site-r-lg": `${Math.round(fallbackR * 1.6)}px`,
          };

  const style = {
    ...(vars as Record<string, string>),
    background: "rgb(var(--tenant-bg))",
    // readable foreground channels for this preview's chrome
    ["--site-fg" as string]: fg,
    // 正文字体:控制台改字体即时反映(未设时 inherit)
    fontFamily: "var(--site-font-body, inherit)",
    ...radiusVars,
  } as CSSProperties;

  const ink = (alpha: number) => `rgb(var(--site-fg) / ${alpha})`;
  const pad = compact ? "px-3.5" : "px-5";

  // 卡片风格(cardLayout)对应的内联样式:soft=柔和阴影(原样);bordered=描边扁平无阴影;
  // sharp=直角 + 较重细边。用于 hero 下方的三个特性 tile,反映结构差异。
  const cardStyle = (): CSSProperties => {
    if (layout.card === "bordered")
      return { background: ink(0.02), borderRadius: "var(--site-r-md)", border: `1px solid ${ink(0.14)}` };
    if (layout.card === "sharp")
      return { background: ink(0.02), borderRadius: 0, border: `1px solid ${ink(0.22)}` };
    return {
      background: ink(0.04),
      borderRadius: "var(--site-r-md)",
      boxShadow: "var(--site-shadow)",
      outline: `1px solid ${ink(0.08)}`,
      outlineOffset: "-1px",
    };
  };

  // 头部导航排布(navLayout):桌面端反映 left/center/split。mobile 仍走汉堡,不受变体影响。
  const navAlign =
    layout.nav === "center" ? "justify-center" : layout.nav === "left" ? "justify-start" : "justify-end";

  // 真实导航 label + 是否有子菜单(过滤空 label);compact 少显示几项。为空回退占位。
  const navMax = compact ? 3 : 5;
  const navEntries = (nav ?? [])
    .map((n) => ({
      label: n.label.trim(),
      // 子菜单需有可见子项(label + url 都非空)才算"有下拉",与前台渲染口径一致。
      hasChildren: (n.children ?? []).some((c) => c.label?.trim() && c.url?.trim()),
    }))
    .filter((n) => n.label);
  const navItems = navEntries.length > 0 ? navEntries.slice(0, navMax) : null;

  // 语言切换器:启用语言 > 1 时显示;首项当作当前语言(纯展示,不切换)。
  const localeList = (locales ?? []).map((l) => l.trim()).filter(Boolean);
  const showLangSwitcher = localeList.length > 1;
  const currentLang = (localeList[0] ?? "").toUpperCase();

  // 页脚链接(真实底部导航;为空回退一组标准项)。非 compact 才渲染页脚。
  const footerLabels = (footerNav ?? []).map((n) => n.label.trim()).filter(Boolean).slice(0, 6);
  const footerItems = footerLabels.length > 0 ? footerLabels : ["关于我们", "产品", "博客", "联系我们"];

  const faux = (
    <div
      data-skin-root
      className={dark ? "dark overflow-hidden rounded-2xl" : "overflow-hidden rounded-2xl"}
      style={{ ...style, outline: "1px solid var(--site-ring)", outlineOffset: "-1px" }}
    >
      {/* faux site chrome */}
      <div
        className={`flex items-center justify-between ${pad} ${compact ? "py-2.5" : "py-3"}`}
        style={{ borderBottom: `1px solid ${ink(0.1)}` }}
      >
        <div className="flex items-center gap-2">
          <span
            className={`grid place-items-center rounded-lg text-xs font-bold ${
              compact ? "h-6 w-6" : "h-7 w-7"
            }`}
            style={{ background: "rgb(var(--brand))", color: "rgb(var(--brand-fg))" }}
          >
            S
          </span>
          <span
            className={`font-semibold ${compact ? "text-xs" : "text-sm"}`}
            style={{ color: ink(0.92) }}
          >
            Demo Co.
          </span>
        </div>
        {mobile ? (
          // 移动端头部:语言切换器收成小图标 + 汉堡。内联菜单项折叠进汉堡。
          <div className="flex items-center gap-2 text-xs" style={{ color: ink(0.6) }}>
            {showLangSwitcher && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                style={{ border: `1px solid ${ink(0.2)}`, color: ink(0.7) }}
              >
                {currentLang}
              </span>
            )}
            {/* 汉堡图标(三横线) */}
            <span
              className="inline-flex flex-col items-center justify-center gap-[3px] rounded-md p-1.5"
              style={{ border: `1px solid ${ink(0.18)}` }}
            >
              <span className="block h-[1.5px] w-4 rounded-full" style={{ background: ink(0.6) }} />
              <span className="block h-[1.5px] w-4 rounded-full" style={{ background: ink(0.6) }} />
              <span className="block h-[1.5px] w-4 rounded-full" style={{ background: ink(0.6) }} />
            </span>
          </div>
        ) : (
          // 桌面端:导航区按 navLayout 对齐(left/center/split),语言胶囊始终靠右。
          // 用 flex-1 占满 logo 与语言区之间,navAlign 决定导航 label 的排布位置。
          <div className="hidden flex-1 items-center gap-4 pl-4 text-xs sm:flex" style={{ color: ink(0.6) }}>
            <div className={`flex flex-1 items-center gap-4 ${navAlign}`}>
              {navItems
                ? // 真实导航 label;compact 下也显示(取前几项),以呼应"改了即时显形"。
                  // 有子菜单的项后面缀 ▾(纯展示,体现"有下拉")。
                  navItems.map((n, i) => (
                    <span key={i} className="inline-flex max-w-[7rem] items-center gap-0.5">
                      <span className="truncate">{n.label}</span>
                      {n.hasChildren && (
                        <span aria-hidden className="text-[0.85em]" style={{ color: ink(0.45) }}>
                          ▾
                        </span>
                      )}
                    </span>
                  ))
                : !compact && (
                    <>
                      <span>产品</span>
                      <span>方案</span>
                      <span>关于</span>
                    </>
                  )}
            </div>
            {showLangSwitcher && (
              // 语言切换胶囊(纯展示)。当前语言码 + 小箭头,用 ink() 配色融入主题。
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                style={{ border: `1px solid ${ink(0.2)}`, color: ink(0.7) }}
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: ink(0.35) }}
                />
                {currentLang}
                <span style={{ color: ink(0.4) }}>▾</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* hero — 按 heroLayout 切换结构(centered/split/fullbleed/minimal)。
          mobile 一律退化为居中纵向堆叠(合理简化,不受变体影响)。 */}
      {(() => {
        // 内部展示位:eyebrow / 标题 / 副标 / 按钮组 / 三个特性 tile。
        const heroHero = layout.hero;
        const stacked = mobile; // 移动端强制居中堆叠
        // 实际生效 hero(mobile 下忽略变体走居中)
        const hl = stacked ? "centered" : heroHero;

        const eyebrow = (
          <span
            className="inline-block rounded-full px-2.5 py-1 text-[11px] font-medium"
            style={{ background: "rgb(var(--brand) / 0.18)", color: "rgb(var(--brand))" }}
          >
            {category.toUpperCase()} · {templateKey}
          </span>
        );
        const onImage = hl === "fullbleed";
        const heading = (
          <h3
            className={`mt-3 font-bold leading-tight ${stacked ? "mx-auto max-w-[16rem]" : "max-w-md"}`}
            style={{
              color: onImage ? "#fff" : ink(1),
              fontFamily: "var(--site-font-head, inherit)",
              fontSize: `calc(${compact ? "1rem" : stacked ? "1.25rem" : "1.5rem"} * var(--site-type-scale, 1))`,
            }}
          >
            专业制造，全球交付的 B2B 合作伙伴
          </h3>
        );
        const subtitle = !compact && (
          <p
            className={`mt-2 text-sm ${stacked ? "mx-auto max-w-[18rem]" : "max-w-sm"}`}
            style={{ color: onImage ? "rgba(255,255,255,0.82)" : ink(0.6) }}
          >
            从打样到大货，稳定品质与准时交期，助你的品牌走向全球市场。
          </p>
        );
        const buttons = (
          <div className={`gap-3 ${compact ? "mt-3" : "mt-5"} ${stacked ? "flex flex-col items-center" : "flex"}`}>
            <button
              className={`inline-flex items-center gap-2 rounded-full font-medium ${
                compact ? "py-1.5 pl-3.5 pr-2 text-xs" : "py-2 pl-5 pr-2 text-sm"
              }`}
              style={{ background: "rgb(var(--brand))", color: "rgb(var(--brand-fg))", boxShadow: "var(--site-shadow)" }}
            >
              获取报价
              <span
                className={`grid place-items-center rounded-full ${compact ? "h-5 w-5" : "h-7 w-7"}`}
                style={{ background: "rgb(var(--brand-fg) / 0.16)" }}
              >
                →
              </span>
            </button>
            {!compact && (
              <button
                className="rounded-full px-4 py-2 text-sm font-medium"
                style={
                  onImage
                    ? { border: "1px solid rgba(255,255,255,0.4)", color: "#fff" }
                    : { border: `1px solid ${ink(0.2)}`, color: ink(0.8) }
                }
              >
                了解更多
              </button>
            )}
          </div>
        );
        const tiles = (
          <div className={`gap-3 ${compact ? "mt-4" : "mt-7"} grid ${stacked ? "grid-cols-1 text-left" : "grid-cols-3"}`}>
            {[
              { title: "全球交付", desc: "FOB/CIF/DDP 一站式安排，海空快运可选。" },
              { title: "品质保证", desc: "入厂、巡检、全检三道质检，支持验厂。" },
              { title: "定制打样", desc: "低 MOQ 起订，3-7 天快速出样。" },
            ].map((f, i) => (
              <div key={i} className={compact ? "p-2.5" : "p-3"} style={cardStyle()}>
                <span className="block h-1.5 w-8 rounded-full" style={{ background: "rgb(var(--brand))" }} />
                {!compact && (
                  <>
                    <p className="mt-2 text-xs" style={{ color: ink(0.7) }}>
                      {f.title}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed" style={{ color: ink(0.4) }}>
                      {f.desc}
                    </p>
                  </>
                )}
              </div>
            ))}
          </div>
        );

        const heroPadY: CSSProperties = {
          paddingTop: `calc(${compact ? "1.25rem" : "2rem"} * var(--site-space, 1))`,
          paddingBottom: `calc(${compact ? "1.25rem" : "2rem"} * var(--site-space, 1))`,
        };

        // split:左文右图(品牌 mesh 占位块);窄屏(预览很窄)用 compact 时单列堆叠。
        if (hl === "split") {
          return (
            <div className={`relative ${pad}`} style={{ ...heroPadY, background: "rgb(var(--tenant-bg))" }}>
              <div className={`grid items-center gap-4 ${compact ? "grid-cols-1" : "grid-cols-2"}`}>
                <div>
                  {eyebrow}
                  {heading}
                  {subtitle}
                  {buttons}
                </div>
                {!compact && (
                  <div
                    className="site-mesh aspect-[4/3] w-full"
                    style={{ borderRadius: "var(--site-r-md)", boxShadow: "var(--site-shadow)" }}
                    aria-hidden
                  />
                )}
              </div>
              {tiles}
            </div>
          );
        }

        // fullbleed:全幅深色叠加 + 文案压底(无真实图,用品牌渐变模拟)。
        if (hl === "fullbleed") {
          return (
            <div
              className={`relative ${pad}`}
              style={{
                ...heroPadY,
                backgroundImage:
                  "linear-gradient(to top, rgba(0,0,0,0.78), rgba(0,0,0,0.45)), linear-gradient(135deg, rgb(var(--brand) / 0.6), rgb(var(--brand) / 0.2))",
              }}
            >
              <div className="flex flex-col items-start justify-end">
                {eyebrow}
                {heading}
                {subtitle}
                {buttons}
              </div>
              {tiles}
            </div>
          );
        }

        // minimal:左对齐、紧凑、无 mesh、细分隔线。
        if (hl === "minimal") {
          return (
            <div
              className={`relative ${pad}`}
              style={{ ...heroPadY, background: "rgb(var(--tenant-bg))", borderBottom: `1px solid ${ink(0.12)}` }}
            >
              <span className="text-[11px] font-medium uppercase tracking-[0.18em]" style={{ color: ink(0.55) }}>
                {category.toUpperCase()} · {templateKey}
              </span>
              {heading}
              {subtitle}
              {buttons}
              {tiles}
            </div>
          );
        }

        // card:品牌 mesh 背景上叠一张居中卡片(与前台 sections.tsx 的 card 变体对应)。
        if (hl === "card") {
          return (
            <div className={`site-mesh relative ${pad}`} style={heroPadY}>
              <div
                className={`mx-auto text-center ${compact ? "max-w-[16rem] p-4" : "max-w-md p-6"}`}
                style={{ ...cardStyle(), background: "rgb(var(--tenant-bg) / 0.72)" }}
              >
                {eyebrow}
                {heading}
                {subtitle}
                <div className="flex justify-center">{buttons}</div>
              </div>
              {tiles}
            </div>
          );
        }

        // centered(默认):brand mesh bloom 居中堆叠(原样)。
        return (
          <div className={`site-mesh relative ${pad} ${stacked ? "text-center" : ""}`} style={heroPadY}>
            {eyebrow}
            {heading}
            {subtitle}
            {buttons}
            {tiles}
          </div>
        );
      })()}

      {/* 页脚:底部导航 + 版权,让预览呈现完整的"上半部 + 下半部"。compact 画廊卡不渲染以保持轻量。 */}
      {!compact && (
        <div className={`${pad} py-4`} style={{ borderTop: `1px solid ${ink(0.1)}` }}>
          <div
            className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] ${
              mobile ? "justify-center" : ""
            }`}
            style={{ color: ink(0.6) }}
          >
            {footerItems.map((l, i) => (
              <span key={i} className="max-w-[7rem] truncate">
                {l}
              </span>
            ))}
          </div>
          <p
            className={`mt-2 text-[10px] ${mobile ? "text-center" : ""}`}
            style={{ color: ink(0.4) }}
          >
            © 2026 Demo Co. · 由 Site Builder 提供支持
          </p>
        </div>
      )}
    </div>
  );

  // desktop:占满预览列宽,保持现状。mobile:套手机外壳——居中、约 390px、设备外壳圆角,
  // 顶部刘海条意思一下;外壳背景用页面表面色(bg-surface-2/border),衬托手机框在预览区里清晰。
  if (!mobile) return faux;

  return (
    <div className="flex justify-center rounded-2xl border border-border bg-surface-2 px-4 py-6">
      <div className="w-[390px] max-w-full rounded-[2.5rem] border border-border bg-surface p-2.5 shadow-card">
        <div className="relative overflow-hidden rounded-[2rem]">
          {/* 刘海条 */}
          <div className="pointer-events-none absolute left-1/2 top-1.5 z-10 h-1.5 w-16 -translate-x-1/2 rounded-full bg-black/30" />
          {faux}
        </div>
      </div>
    </div>
  );
}
