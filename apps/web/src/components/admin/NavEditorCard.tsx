"use client";

import { useState } from "react";
import { Card, Button, Input } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { SiteDto, NavItem } from "@/lib/api";

// 子项数上限(与后端归一化一致:每个顶层项最多 15 个 children)。
const MAX_CHILDREN = 15;

// 站点导航编辑器(并入 /admin/site, ADMIN+)。
// header / footer 两组 NavItem{label,url,children?}: 顶层项增 / 删 / 上下移 + 二级子菜单编辑;
// 保存 → PATCH /admin/site。
// 保存后把后端返回的 SiteDto 回传给上层(用于即时刷新预览/语言卡片状态)。
export function NavEditorCard({
  site,
  onSaved,
  onChange,
  onError,
}: {
  site: SiteDto;
  onSaved: (s: SiteDto, msg: string) => void;
  /** 用户编辑(增删/改 label-url/排序/子菜单)时即时上抛草稿,用于右侧预览实时反映(未保存)。 */
  onChange?: (draft: { headerNav: NavItem[]; footerNav: NavItem[] }) => void;
  onError: (msg: string) => void;
}) {
  const [header, setHeader] = useState<NavItem[]>(site.headerNav ?? []);
  const [footer, setFooter] = useState<NavItem[]>(site.footerNav ?? []);
  const [saving, setSaving] = useState(false);

  // 改 header/footer 任一组都即时上抛合并草稿(预览只取 label/children,无需 trim/过滤)。
  function updateHeader(next: NavItem[]) {
    setHeader(next);
    onChange?.({ headerNav: next, footerNav: footer });
  }
  function updateFooter(next: NavItem[]) {
    setFooter(next);
    onChange?.({ headerNav: header, footerNav: next });
  }

  async function save() {
    // 丢弃 label/url 都为空的行,trim 后提交;子项同样清洗(子项不再有自己的 children)。
    const cleanChildren = (list: NavItem[] | undefined) =>
      (list ?? [])
        .map((c) => ({ label: c.label.trim(), url: c.url.trim() }))
        .filter((c) => c.label || c.url);
    const clean = (list: NavItem[]) =>
      list
        .map((n) => {
          const children = cleanChildren(n.children);
          const item: NavItem = { label: n.label.trim(), url: n.url.trim() };
          if (children.length > 0) item.children = children;
          return item;
        })
        .filter((n) => n.label || n.url);
    setSaving(true);
    try {
      const updated = await api.updateSite({
        headerNav: clean(header),
        footerNav: clean(footer),
      });
      setHeader(updated.headerNav ?? []);
      setFooter(updated.footerNav ?? []);
      onSaved(updated, "导航已保存");
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card inset className="space-y-5">
      <div>
        <h3 className="text-base font-semibold text-text">导航菜单</h3>
        <p className="text-sm text-text-soft">
          编辑站点头部 / 底部导航；URL 可填站内路径（如 <span className="font-mono">/about</span>）或外链（<span className="font-mono">https://</span>）。每个菜单项可添加二级子菜单。
        </p>
      </div>

      <NavGroup title="头部导航" items={header} onChange={updateHeader} />
      <NavGroup title="底部导航" items={footer} onChange={updateFooter} />

      <div className="flex justify-end">
        <Button onClick={save} loading={saving}>
          保存导航
        </Button>
      </div>
    </Card>
  );
}

function NavGroup({
  title,
  items,
  onChange,
}: {
  title: string;
  items: NavItem[];
  onChange: (next: NavItem[]) => void;
}) {
  function set(i: number, patch: Partial<NavItem>) {
    onChange(items.map((n, j) => (j === i ? { ...n, ...patch } : n)));
  }
  function add() {
    onChange([...items, { label: "", url: "" }]);
  }
  function remove(i: number) {
    onChange(items.filter((_, j) => j !== i));
  }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }

  // 子项操作:对第 i 个顶层项的 children 做增删/改/排序。
  function setChildren(i: number, children: NavItem[]) {
    set(i, { children });
  }
  function addChild(i: number) {
    const children = items[i].children ?? [];
    if (children.length >= MAX_CHILDREN) return;
    setChildren(i, [...children, { label: "", url: "" }]);
  }
  function setChild(i: number, ci: number, patch: Partial<NavItem>) {
    const children = items[i].children ?? [];
    setChildren(
      i,
      children.map((c, j) => (j === ci ? { ...c, ...patch } : c)),
    );
  }
  function removeChild(i: number, ci: number) {
    const children = items[i].children ?? [];
    setChildren(i, children.filter((_, j) => j !== ci));
  }
  function moveChild(i: number, ci: number, dir: -1 | 1) {
    const children = [...(items[i].children ?? [])];
    const cj = ci + dir;
    if (cj < 0 || cj >= children.length) return;
    [children[ci], children[cj]] = [children[cj], children[ci]];
    setChildren(i, children);
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-text">{title}</p>
      {items.length === 0 && (
        <p className="text-xs text-text-soft">暂无菜单项，点击下方添加。</p>
      )}
      {items.map((n, i) => {
        const children = n.children ?? [];
        const childLimitReached = children.length >= MAX_CHILDREN;
        return (
          <div key={i} className="space-y-2">
            <div className="flex items-center gap-2">
              {/* 名称(定宽)+ URL(自适应)+ 操作 同一行;用包裹 div 控宽,避免 Input 自带 w-full 撑满换行 */}
              <div className="w-36 shrink-0">
                <Input
                  value={n.label}
                  placeholder="名称"
                  onChange={(e) => set(i, { label: e.target.value })}
                />
              </div>
              <div className="min-w-0 flex-1">
                <Input
                  value={n.url}
                  placeholder="/about 或 https://…"
                  onChange={(e) => set(i, { url: e.target.value })}
                />
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button type="button" variant="ghost" size="sm" disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={i === items.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => remove(i)}>
                  删除
                </Button>
              </div>
            </div>

            {/* 子菜单:缩进子行,沿用顶层单行排版(名称定宽 + URL flex-1 + 操作) */}
            {children.length > 0 && (
              <div className="ml-6 space-y-2 border-l border-border pl-4">
                {children.map((c, ci) => (
                  <div key={ci} className="flex items-center gap-2">
                    <div className="w-32 shrink-0">
                      <Input
                        value={c.label}
                        placeholder="子项名称"
                        onChange={(e) => setChild(i, ci, { label: e.target.value })}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Input
                        value={c.url}
                        placeholder="/about 或 https://…"
                        onChange={(e) => setChild(i, ci, { url: e.target.value })}
                      />
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={ci === 0}
                        onClick={() => moveChild(i, ci, -1)}
                      >
                        ↑
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={ci === children.length - 1}
                        onClick={() => moveChild(i, ci, 1)}
                      >
                        ↓
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => removeChild(i, ci)}>
                        删除
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="ml-6 flex items-center gap-2 pl-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={childLimitReached}
                onClick={() => addChild(i)}
              >
                + 添加子菜单
              </Button>
              {childLimitReached && (
                <span className="text-xs text-text-soft">子菜单最多 {MAX_CHILDREN} 项</span>
              )}
            </div>
          </div>
        );
      })}
      <Button type="button" variant="secondary" size="sm" onClick={add}>
        + 添加菜单项
      </Button>
    </div>
  );
}
