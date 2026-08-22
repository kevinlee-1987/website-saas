"use client";

import Link from "next/link";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { tokensToCssVars } from "@/lib/theme/tokens";
import { resolveLayout } from "@/lib/theme/layout";
import { ModeToggle } from "@/components/ModeToggle";
import { ChatWidget } from "@/components/site/ChatWidget";
import { useSiteLang, useT } from "@/components/site/SiteLangProvider";
import { localeLabel } from "@/lib/site/locales";
import type { NavItem, ModuleId } from "@/lib/api";

// /site 路由前缀 → 所属业务模块。关掉模块时,后台配置的对应入口在头/尾导航中不渲染。
// (与 apps/api 的 ModuleGuard 后端门控对应;前端隐藏 + 后端 404 双重保证。)
const MODULE_ROUTES: { prefix: string; module: ModuleId }[] = [
  { prefix: "/site/products", module: "products" },
  { prefix: "/site/blog", module: "blog" },
  { prefix: "/site/forms", module: "forms" },
  { prefix: "/site/pages", module: "pages" },
  // 之前漏了 portfolio:关掉案例模块的站点,导航里仍会出现指向 404 的案例链接。
  { prefix: "/site/portfolio", module: "portfolio" },
  { prefix: "/site/portal", module: "customerGroup" },
];

// Storefront chrome shared by every /site/** page. It:
//  - reads the tenant runtime-config (via SiteLangProvider) and injects its theme
//    tokens as CSS vars on the skin root (brand/bg follow the admin's active theme);
//  - renders the public nav (产品 / 博客) + 语言切换器 + light/dark toggle;
//  - keeps light/dark mode (surface ramp) independent of the tenant brand color.
// Tokens are white-listed/validated in tokensToCssVars before touching the DOM.
export function SiteShell({ children }: { children: React.ReactNode }) {
  const { cfg, lang, locales, setLang } = useSiteLang();
  const t = useT();

  const vars = tokensToCssVars(cfg?.theme.tokens ?? {});
  const style = vars as CSSProperties;
  const siteName = cfg?.site.name ?? "Demo Co.";
  const navLayout = resolveLayout(cfg?.theme.tokens).nav;

  // Sticky-header scroll shadow via a sentinel + IntersectionObserver (no scroll
  // listener). When the sentinel leaves the top, the glass header gains a shadow.
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting), {
      threshold: 0,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // 行业模板模块门控:没该模块就不出对应入口。modules 缺省=全开。
  const modules = cfg?.site.modules;
  const has = (m: ModuleId) => !modules || modules.includes(m);
  // 后台配置的导航 url 归一化口径与 resolveHref 一致后,按 /site 路由前缀整体门控
  // (覆盖 products/blog/forms/pages/portal,而非只 products/blog);外链/非 /site 链接不门控。
  const navOk = (url?: string) => {
    const u = url?.trim() ?? "";
    if (!u || /^https?:\/\//i.test(u)) return true;
    const path = u.startsWith("/") ? u : `/${u}`;
    for (const { prefix, module } of MODULE_ROUTES) {
      if (path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`)) {
        return has(module);
      }
    }
    return true;
  };

  // 后台配置的导航优先(按模块过滤);未配置时回退到默认入口(产品 / 博客,同样门控)。
  const headerNav = (cfg?.site.headerNav ?? []).filter((n) => navOk(n.url));
  const footerNav = (cfg?.site.footerNav ?? []).filter((n) => navOk(n.url));

  return (
    <div data-skin-root style={style} className="min-h-screen bg-canvas text-text">
      <div ref={sentinelRef} aria-hidden className="absolute top-0 h-px w-px" />
      {/* 设计决策(Kevin 2026-07):浮动 pill 头部固定 rounded-full,不随租户 radius token
          (含 sharp 直角皮肤)变化 —— 头部 chrome 属产品级外观,与站点内容圆角解耦。请勿改回 token。 */}
      <header
        data-site-header
        data-scrolled={scrolled ? "true" : "false"}
        className="sticky top-3 z-40 mx-3 rounded-full border border-[var(--site-ring)] bg-surface/90 shadow-[var(--site-shadow)] backdrop-blur-xl transition-shadow duration-300 [transition-timing-function:var(--site-ease)] lg:mx-auto lg:max-w-6xl"
      >
        <HeaderBar
          navLayout={navLayout}
          siteName={siteName}
          headerNav={headerNav}
          showProducts={has("products")}
          showPortfolio={has("portfolio")}
          showBlog={has("blog")}
          lang={lang}
          locales={locales}
          setLang={setLang}
        />
      </header>

      <main data-site-main className="mx-auto max-w-6xl px-4 pb-8 pt-4">{children}</main>

      {/* 页脚。原来只有一行版权 + 可选导航,等于页面读到底就断了。
          B2B 站的页脚是**第二次转化机会**:采购方一路看完产品、案例,滚到底那一刻
          正是决定要不要问价的时候,这里必须有个明确的下一步,而不是一行 © 就没了。 */}
      <footer data-site-footer className="mt-16 border-t border-border">
        <div className="mx-auto max-w-6xl px-4">
          {/* 收尾 CTA 带。整宽、独占一段,是页脚里唯一的重量级元素。 */}
          <div className="flex flex-col gap-4 border-b border-border py-10 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-md">
              <p className="text-xl font-semibold tracking-tight text-text sm:text-2xl">
                {t("footer.ctaTitle")}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-text-soft">{t("footer.ctaLead")}</p>
            </div>
            <Link
              href="/site/contact"
              className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand px-6 py-3 text-sm font-semibold text-brand-fg shadow-[var(--site-shadow)] transition-transform hover:brightness-110 active:scale-[0.98]"
            >
              {t("nav.quote")}
            </Link>
          </div>

          <div className="flex flex-col gap-8 py-10 sm:flex-row sm:justify-between">
            <div className="max-w-xs">
              <p className="text-sm font-semibold text-text">{siteName}</p>
            </div>
            {/* 后台配了页脚导航就用它;没配则给出默认站点地图 ——
                页脚空着比导航少几项更伤,采购方到底部找不到入口就直接关了。 */}
            {footerNav.length > 0 ? (
              <FooterNav items={footerNav} />
            ) : (
              <nav className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
                {has("products") && (
                  <Link href="/site/products" className="text-text-soft transition-colors hover:text-text">
                    {t("nav.products")}
                  </Link>
                )}
                {has("portfolio") && (
                  <Link href="/site/portfolio" className="text-text-soft transition-colors hover:text-text">
                    {t("nav.portfolio")}
                  </Link>
                )}
                {has("blog") && (
                  <Link href="/site/blog" className="text-text-soft transition-colors hover:text-text">
                    {t("nav.blog")}
                  </Link>
                )}
                <Link href="/site/contact" className="text-text-soft transition-colors hover:text-text">
                  {t("nav.contact")}
                </Link>
              </nav>
            )}
          </div>

          <p className="border-t border-border py-6 text-xs text-text-soft">
            © {new Date().getFullYear()} {siteName} · {t("footer.poweredBy")}
          </p>
        </div>
      </footer>

      <ChatWidget />
    </div>
  );
}

// 头部三段式排布,按 navLayout 变体切换 logo / 主导航 / 操作区(语言+亮暗)的位置。
//  - split:  logo 左,主导航 + 操作靠右(原样式)。
//  - left:   logo 左,主导航紧挨 logo 靠左;操作靠右。
//  - center: logo 左,主导航在桌面端绝对居中;操作靠右。
// 窄屏(< md):三种变体统一收成 logo 左 + 汉堡按钮右;主导航折叠进下拉面板(避免
//   多导航项撑破浮动 pill 头部)。
function HeaderBar({
  navLayout,
  siteName,
  headerNav,
  showProducts,
  showPortfolio,
  showBlog,
  lang,
  locales,
  setLang,
}: {
  navLayout: "left" | "center" | "split";
  siteName: string;
  headerNav: NavItem[];
  showProducts: boolean;
  showPortfolio: boolean;
  showBlog: boolean;
  lang: string;
  locales: string[];
  setLang: (lang: string) => void;
}) {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);

  // Esc 关闭移动菜单。
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const logo = (
    <Link href="/site" className="group flex shrink-0 items-center gap-2.5">
      <span
        className="grid h-9 w-9 place-items-center rounded-full text-sm font-bold shadow-[var(--site-shadow)] transition-transform duration-300 [transition-timing-function:var(--site-ease)] group-hover:scale-105"
        style={{
          backgroundImage:
            "linear-gradient(135deg, rgb(var(--brand)), rgb(var(--brand) / 0.7))",
          color: "rgb(var(--brand-fg))",
        }}
      >
        {siteName.slice(0, 1).toUpperCase()}
      </span>
      <span className="text-sm font-semibold tracking-tight text-text">{siteName}</span>
    </Link>
  );

  // 桌面主导航(窄屏隐藏,改走汉堡面板)。
  //
  // 默认入口原本只有「产品 / 博客」。对一个 B2B 外贸站这远远不够:
  // 采购方进来要找的是**案例**(你给谁做过)和**联系方式**(怎么问价),
  // 这两样恰恰是决定要不要发询盘的东西。缺了它们,站点等于没有转化路径。
  const primaryNav = (
    <nav className="hidden items-center gap-1 text-sm md:flex">
      {headerNav.length > 0 ? (
        headerNav.map((n, i) => <HeaderNavEntry key={i} item={n} />)
      ) : (
        <>
          {showProducts && <NavLink href="/site/products">{t("nav.products")}</NavLink>}
          {showPortfolio && <NavLink href="/site/portfolio">{t("nav.portfolio")}</NavLink>}
          {showBlog && <NavLink href="/site/blog">{t("nav.blog")}</NavLink>}
          <NavLink href="/site/contact">{t("nav.contact")}</NavLink>
        </>
      )}
    </nav>
  );

  // 询价 CTA:**不随租户自定义导航消失**。
  // 它是整个站点唯一的转化动作,不该因为老板在后台配了一组自定义链接就被挤掉。
  // 措辞用"获取报价"而非"联系我们":前者说清了对方能得到什么。
  const quoteCta = (
    <Link
      href="/site/contact"
      className="hidden shrink-0 items-center rounded-full bg-brand px-4 py-2 text-sm font-semibold text-brand-fg shadow-[var(--site-shadow)] transition-transform hover:brightness-110 active:scale-[0.98] sm:inline-flex"
    >
      {t("nav.quote")}
    </Link>
  );

  const langSelect = locales.length > 1 && (
    <label className="ml-1 flex items-center">
      <span className="sr-only">{t("lang.label")}</span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        className="h-8 rounded-full border border-border bg-surface px-2 text-xs text-text outline-none transition-colors hover:border-brand/50 focus:border-brand"
        aria-label={t("lang.select")}
      >
        {locales.map((code) => (
          <option key={code} value={code}>
            {localeLabel(code)}
          </option>
        ))}
      </select>
    </label>
  );

  // 汉堡按钮:仅窄屏显示,切换下拉面板。
  const menuButton = (
    <button
      type="button"
      onClick={() => setMenuOpen((o) => !o)}
      aria-expanded={menuOpen}
      aria-label={t("nav.menu")}
      className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-full border border-border text-text-soft transition-colors hover:border-brand hover:text-text md:hidden"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {menuOpen ? <path d="M18 6 6 18M6 6l12 12" /> : <path d="M3 6h18M3 12h18M3 18h18" />}
      </svg>
    </button>
  );

  const actions = (
    <div className="flex items-center gap-1 text-sm">
      {langSelect}
      <ModeToggle className="ml-2" />
      {quoteCta}
      {menuButton}
    </div>
  );

  // 窄屏下拉面板:主导航纵向列出;点击任一项/遮罩即关闭。
  const mobilePanel = menuOpen && (
    <div
      className="absolute inset-x-0 top-full mt-2 rounded-2xl border border-[var(--site-ring)] bg-surface p-2 shadow-[var(--site-shadow)] md:hidden"
      onClick={() => setMenuOpen(false)}
    >
      <MobileNav
        headerNav={headerNav}
        showProducts={showProducts}
        showPortfolio={showPortfolio}
        showBlog={showBlog}
        productsLabel={t("nav.products")}
        portfolioLabel={t("nav.portfolio")}
        blogLabel={t("nav.blog")}
        contactLabel={t("nav.contact")}
      />
      {/* 窄屏 CTA 走整宽按钮:手机上采购方多半是边走边看,拇指能够到的横条比角落里的小胶囊靠谱。 */}
      <Link
        href="/site/contact"
        className="mt-1 block rounded-xl bg-brand px-3 py-2.5 text-center text-sm font-semibold text-brand-fg"
      >
        {t("nav.quote")}
      </Link>
    </div>
  );

  // center: 桌面端用三段网格,中间列绝对居中主导航;窄屏 logo 左 + actions 右。
  let bar: React.ReactNode;
  if (navLayout === "center") {
    bar = (
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2.5 md:grid md:grid-cols-[1fr_auto_1fr]">
        {logo}
        <div className="hidden justify-center md:flex">{primaryNav}</div>
        <div className="ml-auto flex items-center gap-1 md:ml-0 md:justify-end">{actions}</div>
      </div>
    );
  } else if (navLayout === "left") {
    // left: logo + 主导航都靠左(导航紧挨 logo);操作靠右。
    bar = (
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2.5">
        {logo}
        {primaryNav}
        <div className="ml-auto flex items-center gap-1">{actions}</div>
      </div>
    );
  } else {
    // split(默认):logo 左,主导航 + 操作靠右。
    bar = (
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5">
        {logo}
        <div className="flex items-center gap-1">
          {primaryNav}
          {actions}
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      {bar}
      {mobilePanel}
    </div>
  );
}

// 窄屏纵向导航列表:配置项优先(含二级子项缩进),否则回退默认产品/博客入口。
function MobileNav({
  headerNav,
  showProducts,
  showPortfolio,
  showBlog,
  productsLabel,
  portfolioLabel,
  blogLabel,
  contactLabel,
}: {
  headerNav: NavItem[];
  showProducts: boolean;
  showPortfolio: boolean;
  showBlog: boolean;
  productsLabel: string;
  portfolioLabel: string;
  blogLabel: string;
  contactLabel: string;
}) {
  const rowCls =
    "block rounded-lg px-3 py-2 text-sm text-text-soft transition-colors hover:bg-surface-2 hover:text-text";
  if (headerNav.length === 0) {
    return (
      <>
        {showProducts && (
          <Link href="/site/products" className={rowCls}>
            {productsLabel}
          </Link>
        )}
        {showPortfolio && (
          <Link href="/site/portfolio" className={rowCls}>
            {portfolioLabel}
          </Link>
        )}
        {showBlog && (
          <Link href="/site/blog" className={rowCls}>
            {blogLabel}
          </Link>
        )}
        <Link href="/site/contact" className={rowCls}>
          {contactLabel}
        </Link>
      </>
    );
  }
  return (
    <>
      {headerNav.map((item, i) => {
        const label = item.label?.trim();
        if (!label) return null;
        const children = (item.children ?? []).filter((c) => c.label?.trim() && c.url?.trim());
        const url = item.url?.trim();
        return (
          <div key={i}>
            {url ? (
              <SmartLink url={url} className={rowCls}>
                {label}
              </SmartLink>
            ) : (
              <p className="px-3 py-2 text-xs font-medium uppercase tracking-wide text-text-soft">{label}</p>
            )}
            {children.map((c, j) => (
              <SmartLink key={j} url={c.url!} className={`${rowCls} pl-6`}>
                {c.label}
              </SmartLink>
            ))}
          </div>
        );
      })}
    </>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded-full px-3 py-1.5 text-text-soft transition-colors hover:bg-surface-2 hover:text-text"
    >
      {children}
    </Link>
  );
}

// 归一化一个 url 为 href + 是否外链;url 为空返回 null。
function resolveHref(url?: string): { href: string; external: boolean } | null {
  const u = url?.trim();
  if (!u) return null;
  if (/^https?:\/\//i.test(u)) return { href: u, external: true };
  return { href: u.startsWith("/") ? u : `/${u}`, external: false };
}

// 通用链接:站内相对路径用 Next Link(客户端导航), 外链用 <a target=_blank>。
function SmartLink({
  url,
  className,
  children,
}: {
  url: string;
  className?: string;
  children: React.ReactNode;
}) {
  const r = resolveHref(url);
  if (!r) return null;
  if (r.external) {
    return (
      <a href={r.href} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={r.href} className={className}>
      {children}
    </Link>
  );
}

// 头部单个配置项:无 children → 普通链接;有 children → 下拉菜单。
// 跳过 label 为空的项;无 url 的父项渲染为不可跳转的触发按钮(仍可展开子菜单)。
function HeaderNavEntry({ item }: { item: NavItem }) {
  const label = item.label?.trim();
  if (!label) return null;
  const children = (item.children ?? []).filter((c) => c.label?.trim() && c.url?.trim());
  if (children.length === 0) {
    // 无子项:沿用原扁平链接行为(url 为空则不渲染)。
    const url = item.url?.trim();
    if (!url) return null;
    return (
      <SmartLink
        url={url}
        className="rounded-lg px-3 py-1.5 text-text-soft transition-colors hover:bg-surface-2 hover:text-text"
      >
        {label}
      </SmartLink>
    );
  }
  return <HeaderDropdown label={label} url={item.url?.trim()} items={children} />;
}

// 头部下拉:hover 或键盘 focus / 点击展开。父项有 url 仍可点击跳转,▾ 触发区单独展开。
// 桌面 hover 用 group-hover;键盘用受控 open(button + Escape/Blur 关闭)。
function HeaderDropdown({
  label,
  url,
  items,
}: {
  label: string;
  url?: string;
  items: NavItem[];
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const ref = useRef<HTMLDivElement | null>(null);

  // 点击外部 / Escape 关闭。
  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const triggerCls =
    "inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-text-soft transition-colors hover:bg-surface-2 hover:text-text";

  return (
    <div
      ref={ref}
      className="group relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      {url ? (
        // 父项可跳转:label 是链接,▾ 是独立展开按钮(键盘可达)。
        <span className="flex items-center">
          <SmartLink url={url} className={triggerCls.replace("gap-1 ", "")}>
            {label}
          </SmartLink>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={`${label} 子菜单`}
            onClick={() => setOpen((v) => !v)}
            className="-ml-1 rounded-lg px-1.5 py-1.5 text-text-soft transition-colors hover:bg-surface-2 hover:text-text"
          >
            <span aria-hidden className="text-[0.7em]">
              ▾
            </span>
          </button>
        </span>
      ) : (
        // 父项无 url:整块是展开按钮。
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((v) => !v)}
          className={triggerCls}
        >
          {label}
          <span aria-hidden className="text-[0.7em]">
            ▾
          </span>
        </button>
      )}

      {/* 下拉面板:hover 时(group-hover)或受控 open 时显示。 */}
      <div
        id={menuId}
        role="menu"
        aria-label={label}
        className={`absolute left-0 top-full z-50 mt-1 min-w-[11rem] rounded-xl border border-[var(--site-ring)] bg-canvas p-1 shadow-[var(--site-shadow)] transition-opacity duration-150 [transition-timing-function:var(--site-ease)] ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        } group-hover:pointer-events-auto group-hover:opacity-100`}
      >
        {items.map((c, i) => (
          <SmartLink
            key={i}
            url={c.url}
            className="block rounded-lg px-3 py-1.5 text-sm text-text-soft transition-colors hover:bg-surface-2 hover:text-text"
          >
            {c.label.trim()}
          </SmartLink>
        ))}
      </div>
    </div>
  );
}

// 底部导航:有 children 的项渲染为分组列(父项小标题 + 子链接);无 children 平铺为单链接。
function FooterNav({ items }: { items: NavItem[] }) {
  const groups = items.filter((n) => (n.children ?? []).some((c) => c.label?.trim() && c.url?.trim()));
  const flat = items.filter((n) => !groups.includes(n));

  return (
    <div className="space-y-4">
      {groups.length > 0 && (
        <div className="flex flex-wrap gap-x-10 gap-y-5">
          {groups.map((n, i) => {
            const children = (n.children ?? []).filter((c) => c.label?.trim() && c.url?.trim());
            const label = n.label?.trim();
            const parentHref = n.url?.trim();
            return (
              <div key={i} className="min-w-[8rem] space-y-1.5">
                {label &&
                  (parentHref ? (
                    <SmartLink
                      url={parentHref}
                      className="text-xs font-semibold uppercase tracking-wide text-text transition-colors hover:text-brand"
                    >
                      {label}
                    </SmartLink>
                  ) : (
                    <p className="text-xs font-semibold uppercase tracking-wide text-text">{label}</p>
                  ))}
                <ul className="space-y-1">
                  {children.map((c, ci) => (
                    <li key={ci}>
                      <SmartLink
                        url={c.url}
                        className="text-sm text-text-soft transition-colors hover:text-text"
                      >
                        {c.label.trim()}
                      </SmartLink>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {flat.length > 0 && (
        <nav className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {flat.map((n, i) => {
            const label = n.label?.trim();
            const url = n.url?.trim();
            if (!label || !url) return null;
            return (
              <SmartLink
                key={i}
                url={url}
                className="rounded-lg px-3 py-1.5 text-text-soft transition-colors hover:bg-surface-2 hover:text-text"
              >
                {label}
              </SmartLink>
            );
          })}
        </nav>
      )}
    </div>
  );
}
