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

// 页脚按 SaaS 的常规分组:品牌块 + 三栏链接 + 底部法律栏。
// 之前是一行八个链接平铺,读起来像临时凑的,和「我们帮你做网站」这句话互相拆台。
//
// 分组只有三栏是刻意的:链接总共就 8 条,硬拆成四五栏每栏只剩一两条,反而更空。
// 行业案例与登录必须留在页脚 —— 顶部导航在小屏把它们藏掉且没有汉堡菜单。
const FOOTER_GROUPS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: '产品',
    links: [
      { href: '/showcase', label: '行业案例' },
      { href: '/pricing', label: '定价' },
      { href: '/signup', label: '免费申请开通' },
    ],
  },
  {
    title: '资源',
    links: [
      { href: '/blog', label: '博客' },
      { href: '/help', label: '开通与帮助' },
      { href: '/login', label: '登录' },
    ],
  },
  {
    title: '合作',
    links: [
      { href: '/partners', label: '服务商与白标合作' },
      { href: '/legal/terms', label: '服务条款' },
      { href: '/legal/privacy', label: '隐私政策' },
    ],
  },
];

export function MarketingFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-20 border-t border-border md:mt-24">
      <div className="mx-auto max-w-7xl px-6 py-10 md:py-14">
        <div className="grid gap-10 md:grid-cols-[1.2fr_2fr] md:gap-12">
          {/* 品牌块:标识 + 一句定位 + 一个入口。不要塞更多东西。 */}
          <div>
            <Link href="/" className="inline-flex items-center gap-3 font-semibold text-text">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-white">S</span>
              Site Builder Studio
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-7 text-text-soft">
              从行业样式开始，用 AI 把你的业务整理成一个能对外接询盘的网站。
            </p>
            <Link href="/signup" className="public-button-secondary mt-6">
              免费申请开通
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 md:gap-y-10">
            {FOOTER_GROUPS.map((group) => (
              <div key={group.title}>
                <h2 className="text-xs font-semibold tracking-wide text-text">{group.title}</h2>
                <ul className="mt-4 space-y-1 text-sm text-text-soft">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="inline-flex items-center transition hover:text-text">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* 底部法律栏:主体名是 B2B 访客会找的信任信号。机房在境外,不需要 ICP 备案号。 */}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border pt-6 text-xs text-text-soft md:mt-14 md:pt-8">
          <span>© {year} 湖北采纳品牌管理有限公司</span>
          <span>开通采用人工确认，不绑卡，不会自动扣款。</span>
        </div>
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
