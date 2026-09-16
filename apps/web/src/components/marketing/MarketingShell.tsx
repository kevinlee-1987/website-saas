import Link from 'next/link';
import type { ReactNode } from 'react';

// 营销站(根路径)统一的头尾:首页、定价、博客、注册、帮助共用同一套导航,
// 改导航只改这里。租户站点有自己的 SiteShell,两者不混用。
const NAV: { href: string; label: string; hide?: 'sm' | 'md' }[] = [
  { href: '/showcase', label: '行业案例', hide: 'sm' },
  { href: '/pricing', label: '定价' },
  { href: '/blog', label: '博客', hide: 'md' },
  { href: '/help', label: '开通与帮助', hide: 'md' },
];

export function MarketingHeader() {
  return (
    <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">
      <Link href="/" className="flex items-center gap-3 font-semibold">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-white">S</span>
        Site Builder <span className="hidden font-normal text-text-soft sm:inline">/ 网站工作室</span>
      </Link>
      {/* 响应式显隐用 `hidden sm:inline-flex` 而不是 `hidden sm:block`:
          触屏上要把命中区域撑到 44px,那需要一个 flex 盒子。
          若改用 CSS 规则统一设 display,优先级会盖过 `.hidden`,
          小屏该藏的导航项会重新冒出来并挤成两行(踩过一次)。
          所以显示类型写在这里,高度交给 globals.css 的 pointer: coarse。 */}
      <nav aria-label="主导航" className="flex items-center gap-5 text-sm">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={
              item.hide === 'sm'
                ? 'hidden items-center sm:inline-flex'
                : item.hide === 'md'
                  ? 'hidden items-center md:inline-flex'
                  : 'inline-flex items-center'
            }
          >
            {item.label}
          </Link>
        ))}
        <Link href="/login" className="hidden items-center sm:inline-flex">登录</Link>
        <Link href="/signup" className="public-button-secondary">免费申请开通</Link>
      </nav>
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="mx-auto flex max-w-7xl flex-wrap justify-between gap-5 px-6 py-10 text-sm text-text-soft">
      <span>Site Builder Studio · 让业务清楚地呈现在网上</span>
      {/* 行业案例与登录必须出现在这里。顶部导航在小屏把它们藏掉(hidden sm/md:block)
          又没有汉堡菜单,实测 390px 手机上「登录」在全站任何地方都点不到 ——
          老客户在手机上进不去后台。页脚是这两个入口在小屏的唯一归宿。 */}
      <div className="flex flex-wrap gap-x-6 gap-y-1">
        <Link href="/showcase" className="inline-flex items-center">行业案例</Link>
        <Link href="/pricing" className="inline-flex items-center">定价</Link>
        <Link href="/blog" className="inline-flex items-center">博客</Link>
        <Link href="/partners" className="inline-flex items-center">服务商与白标合作</Link>
        <Link href="/help" className="inline-flex items-center">帮助与联系</Link>
        <Link href="/login" className="inline-flex items-center">登录</Link>
        <Link href="/legal/terms" className="inline-flex items-center">服务条款</Link>
        <Link href="/legal/privacy" className="inline-flex items-center">隐私政策</Link>
      </div>
    </footer>
  );
}

export function MarketingShell({ children }: { children: ReactNode }) {
  return (
    <div className="builder-public min-h-screen">
      <MarketingHeader />
      <main>{children}</main>
      <MarketingFooter />
    </div>
  );
}
