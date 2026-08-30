"use client";

// 表格行的「更多操作」菜单。
//
// 为什么需要它:平台用户管理那张表把 5 个操作平铺在行里,
// 中文按钮文字又长(「充值 AI 额度」「重置管理密码」「删除用户」),
// 横向空间不够时每个按钮都被压到最小宽度然后折行 ——
// 「删除用户」断成「删除用 / 户」、「试用」竖排成两个字,整张表没法看。
//
// 顺带解决一个更要紧的问题:**破坏性操作不该平铺在每一行**。
// 之前「封禁」「删除用户」是两个红按钮直接摆在列表里,鼠标一滑就可能点错;
// 收进菜单等于多一层确认动作。
//
// 定位用 fixed 而不是 absolute:表格容器是 overflow-x-auto,
// 绝对定位的菜单会被容器裁掉一半 —— 这是表格里做下拉最常见的坑。

import { useCallback, useEffect, useId, useRef, useState } from "react";

export interface RowAction {
  label: string;
  onClick: () => void;
  /** 破坏性操作(删除/封禁)。会用红色并排在分隔线之下。 */
  danger?: boolean;
  disabled?: boolean;
}

export function RowActions({ actions, label = "更多操作" }: { actions: RowAction[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const close = useCallback(() => {
    setOpen(false);
    setPos(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        btnRef.current?.focus();
        return;
      }

      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
      const items = Array.from(
        menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
      );
      if (items.length === 0) return;
      e.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "Home") items[0].focus();
      else if (e.key === "End") items[items.length - 1].focus();
      else if (e.key === "ArrowDown") items[(current + 1 + items.length) % items.length].focus();
      else items[(current - 1 + items.length) % items.length].focus();
    };
    // 滚动时关闭而不是跟随:fixed 定位不会跟着滚,留着会飘到错误的位置。
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open, close]);

  function toggle() {
    if (open) {
      close();
      return;
    }
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    // 靠右对齐到触发按钮;菜单高度未知,先按"向下展开"放,
    // 贴近视口底部时改为向上,免得菜单跑到屏幕外。
    const estimatedHeight = actions.length * 44 + 20;
    const openUpward = r.bottom + estimatedHeight > window.innerHeight - 8;
    setPos({
      top: openUpward ? Math.max(8, r.top - estimatedHeight - 4) : r.bottom + 4,
      right: Math.max(8, window.innerWidth - r.right),
    });
    setOpen(true);
  }

  const normal = actions.filter((a) => !a.danger);
  const danger = actions.filter((a) => a.danger);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        onClick={toggle}
        className="grid h-11 w-11 place-items-center rounded-lg border border-border text-text-soft transition hover:border-brand/40 hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        ⋯
      </button>

      {open && pos && (
        <div
          id={menuId}
          ref={menuRef}
          role="menu"
          aria-label={label}
          style={{ position: "fixed", top: pos.top, right: pos.right }}
          className="z-50 min-w-44 rounded-xl border border-border bg-surface py-1.5 shadow-card"
        >
          {normal.map((a) => (
            <MenuItem key={a.label} action={a} onDone={close} />
          ))}
          {danger.length > 0 && normal.length > 0 && (
            <div role="separator" className="my-1.5 h-px bg-border" />
          )}
          {danger.map((a) => (
            <MenuItem key={a.label} action={a} onDone={close} />
          ))}
        </div>
      )}
    </>
  );
}

function MenuItem({ action, onDone }: { action: RowAction; onDone: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      disabled={action.disabled}
      onClick={() => {
        onDone();
        action.onClick();
      }}
      className={`block min-h-11 w-full px-3 py-2 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand disabled:opacity-40 ${
        action.danger
          ? "text-red-400 hover:bg-red-500/10"
          : "text-text hover:bg-surface-2"
      }`}
    >
      {/* 菜单项不换行:这整个组件就是为了解决中文按钮文字折行才做的。 */}
      <span className="whitespace-nowrap">{action.label}</span>
    </button>
  );
}
