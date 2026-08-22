"use client";

import { useEffect, useState } from "react";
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
  // 收起后只剩「仪表盘 + 6 个分组」,展开哪个看哪个。
  //
  // 记住用户手动展开的分组(localStorage) —— 每次跳页都重置回收起状态,
  // 等于逼他每点一次菜单就重新展开一次,比不折叠还烦。
  const [opened, setOpened] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(NAV_OPEN_KEY);
      if (raw) setOpened(new Set(JSON.parse(raw) as string[]));
    } catch {
      /* 存储不可用时按默认(全收起)走,不影响使用 */
    }
  }, []);

  function toggleGroup(title: string) {
    setOpened((prev) => {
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
          const expanded = !group.title || holdsActive || opened.has(group.title);

          return (
            <div key={group.title || "_top"} className="mb-1 space-y-0.5">
              {group.title && (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.title)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between rounded-lg px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-text-soft/60 transition-colors hover:text-text-soft"
                >
                  <span>{group.title}</span>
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
