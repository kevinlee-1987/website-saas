"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_GROUPS, ICONS } from "./nav";
import { useAuth } from "@/lib/auth/AuthProvider";
import { cn } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { ModuleId } from "@/lib/api";

// 展开状态存本地:跳页不该把用户刚展开的分组收回去。
const NAV_OPEN_KEY = "sb.admin.nav.open";

function Icon({ name }: { name: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const { role } = useAuth();
  const effectiveRole = role ?? "OWNER";

  // 当前 Site 的模块集(行业模板门控)。null=未加载,此时不门控(避免闪烁误隐藏)。
  const [modules, setModules] = useState<ModuleId[] | null>(null);
  useEffect(() => {
    api
      .getSite()
      .then((s) => setModules(s.modules ?? null))
      .catch(() => setModules(null));
  }, []);
  const moduleOn = (m?: ModuleId) => !m || modules === null || modules.includes(m);

  // 分组折叠。二十几项全铺开时侧栏是一面墙,想找哪个都得从头扫一遍;
  // 收起后只剩「仪表盘 + 6 个分组」。
  //
  // 三种展开来源,优先级从高到低:
  //   1. 当前页所在分组 —— 始终展开,且不可收起。否则会出现
  //      "我明明在这个页面,侧栏却看不到它在哪"。
  //   2. **固定**(点击标题)—— 持久化到 localStorage,跨页面保持。
  //      跳一次页就重置回收起,等于逼用户每点一次菜单重新展开一次,比不折叠还烦。
  //   3. **悬停**(鼠标移上去)—— 临时展开,移走即收。只想扫一眼时不必点。
  const [pinned, setPinned] = useState<Set<string>>(new Set());
  const [hovered, setHovered] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(NAV_OPEN_KEY);
      if (raw) setPinned(new Set(JSON.parse(raw) as string[]));
    } catch {
      /* 存储不可用时按默认(全收起)走,不影响使用 */
    }
  }, []);

  // 组件卸载时清掉待触发的收起,避免在已卸载组件上 setState。
  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  function onGroupEnter(title: string) {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setHovered(title);
  }

  function onGroupLeave() {
    // 延迟收起。鼠标从标题斜着移向子项时会短暂离开元素边界,
    // 立即收起会导致菜单在手底下闪一下就没了 —— 这是悬停菜单最常见的手感问题。
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setHovered(null), 180);
  }

  // 点击 = 固定/取消固定。取消后若鼠标还在上面,仍由悬停维持展开,
  // 移走才真的收起 —— 这符合"我点掉了,但我还在看"的直觉。
  function togglePin(title: string) {
    setPinned((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      try {
        window.localStorage.setItem(NAV_OPEN_KEY, JSON.stringify([...next]));
      } catch {
        /* 存不下就只在本次会话内生效 */
      }
      return next;
    });
  }

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-surface/95 shadow-[1px_0_0_rgb(255_255_255/0.35)_inset] backdrop-blur">
      <div className="flex h-16 items-center gap-3 border-b border-border/70 px-5">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-sm font-bold text-brand-fg shadow-[0_10px_24px_-16px_rgb(var(--brand)/0.85)]">
          S
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight text-text">Studio</p>
          <p className="text-[11px] text-text-soft">用户后台</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter(
            (item) => item.minRoles.includes(effectiveRole) && moduleOn(item.module),
          );
          if (items.length === 0) return null;

          // 当前页所在的分组**始终展开**,并且不受手动收起影响 ——
          // 否则会出现"我明明在这个页面,侧栏却看不到它在哪"的迷惑状态。
          const holdsActive = items.some((item) =>
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname.startsWith(item.href),
          );
          const isPinned = pinned.has(group.title);
          const expanded =
            !group.title || holdsActive || isPinned || hovered === group.title;
          // 固定和悬停展开必须看得出区别,否则用户不知道自己那一下点上没有。
          const held = holdsActive || isPinned;

          return (
            <div
              key={group.title || "_top"}
              className="mb-1 space-y-0.5"
              onMouseEnter={group.title ? () => onGroupEnter(group.title) : undefined}
              onMouseLeave={group.title ? onGroupLeave : undefined}
            >
              {group.title && (
                <button
                  type="button"
                  onClick={() => togglePin(group.title)}
                  // 键盘用户拿不到 hover,聚焦时也要展开。
                  onFocus={() => onGroupEnter(group.title)}
                  onBlur={onGroupLeave}
                  aria-expanded={expanded}
                  title={isPinned ? "点击取消固定" : "点击固定展开"}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider transition-colors",
                    held ? "text-text-soft" : "text-text-soft/60 hover:text-text-soft",
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    {group.title}
                    {/* 固定标记:一个小圆点。当前页所在分组是被动展开的,不算固定,不显示。 */}
                    {isPinned && !holdsActive && (
                      <span className="h-1 w-1 rounded-full bg-brand" />
                    )}
                  </span>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={cn(
                      "transition-transform",
                      expanded ? "rotate-180" : "rotate-0",
                    )}
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
              )}
              {expanded && items.map((item) => {
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname.startsWith(item.href);

                if (!item.enabled) {
                  return (
                    <div
                      key={item.href}
                      className="flex cursor-not-allowed items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm text-text-soft/50"
                      title="即将推出"
                    >
                      <span className="flex items-center gap-3">
                        <Icon name={item.icon} />
                        {item.label}
                      </span>
                      <span className="rounded-md border border-border px-1.5 py-0.5 text-[10px] text-text-soft/60">
                        待开发
                      </span>
                    </div>
                  );
                }

                // 有二级菜单(产品/文章):父项可点(跳列表),进入该板块时展开子项。
                if (item.children && item.children.length > 0) {
                  const sectionActive = pathname.startsWith(item.href);
                  // 选中的子项 = href 为 pathname 最长前缀匹配的那个(避免 /products 同时高亮管理与新建)。
                  let activeChild = "";
                  for (const c of item.children) {
                    if (
                      (pathname === c.href || pathname.startsWith(c.href + "/")) &&
                      c.href.length > activeChild.length
                    ) {
                      activeChild = c.href;
                    }
                  }
                  return (
                    <div key={item.href}>
                      <Link
                        href={item.href}
                        className={cn(
                          "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                          sectionActive
                            ? "text-text font-medium"
                            : "text-text-soft hover:bg-surface-2 hover:text-text",
                        )}
                      >
                        <span className={cn(sectionActive && "text-brand")}>
                          <Icon name={item.icon} />
                        </span>
                        {item.label}
                      </Link>
                      {sectionActive && (
                        <div className="mb-1 ml-[1.45rem] mt-0.5 space-y-0.5 border-l border-border pl-2">
                          {item.children.map((c) => (
                            <Link
                              key={c.href}
                              href={c.href}
                              className={cn(
                                "block rounded-lg px-3 py-1.5 text-[13px] transition-colors",
                                activeChild === c.href
                                  ? "bg-brand/12 font-medium text-brand"
                                  : "text-text-soft hover:bg-surface-2 hover:text-text",
                              )}
                            >
                              {c.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                      active
                        ? "bg-brand/12 text-text font-medium"
                        : "text-text-soft hover:bg-surface-2 hover:text-text",
                    )}
                  >
                    <span className={cn(active && "text-brand")}>
                      <Icon name={item.icon} />
                    </span>
                    {item.label}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="px-3 pb-3">
        <Link
          href="/site"
          target="_blank"
          className="flex items-center justify-between rounded-xl border border-border bg-surface-2/60 px-3 py-2 text-xs text-text-soft transition-colors hover:border-brand/40 hover:text-text"
        >
          查看站点
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 17L17 7M9 7h8v8" />
          </svg>
        </Link>
      </div>
    </aside>
  );
}
