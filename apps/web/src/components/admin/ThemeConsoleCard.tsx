"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, Button, Field, Input, Select } from "@site-builder/ui";
import { api, THEME_FONT_OPTIONS, LAYOUT_LABELS, DEFAULT_LAYOUT } from "@/lib/api";
import type { ThemeConfigDto, FontId, TypeScaleId, SpacingId, NavLayout, HeroLayout, CardLayout } from "@/lib/api";

// 主题控制台:租户可调全局设计 token(超出配色)。读 activeTheme.tokens 初始化,
// 任意改动经 onChange 上抛父级 -> 右侧 SitePreview 实时反映(不必保存即可预览);
// 保存调 api.updateTheme(activeThemeId, { tokens: 合并 })。
// 安全:这里只产生**枚举/数值**,真正的白名单收口在 lib/theme/tokens.ts。

const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const TYPE_SCALE_OPTIONS: { id: TypeScaleId; label: string }[] = [
  { id: "compact", label: "紧凑" },
  { id: "normal", label: "适中" },
  { id: "relaxed", label: "宽松" },
];
const SPACING_OPTIONS: { id: SpacingId; label: string }[] = [
  { id: "tight", label: "紧凑" },
  { id: "cozy", label: "舒适" },
  { id: "roomy", label: "宽松" },
];

const FONT_IDS = THEME_FONT_OPTIONS.map((f) => f.id);
const isFontId = (v: unknown): v is FontId =>
  typeof v === "string" && (FONT_IDS as string[]).includes(v);

// 布局变体选项(标签来自契约 LAYOUT_LABELS)。下拉值即枚举值。
const NAV_OPTIONS = (Object.keys(LAYOUT_LABELS.nav) as NavLayout[]).map((id) => ({
  id,
  label: LAYOUT_LABELS.nav[id],
}));
const HERO_OPTIONS = (Object.keys(LAYOUT_LABELS.hero) as HeroLayout[]).map((id) => ({
  id,
  label: LAYOUT_LABELS.hero[id],
}));
const CARD_OPTIONS = (Object.keys(LAYOUT_LABELS.card) as CardLayout[]).map((id) => ({
  id,
  label: LAYOUT_LABELS.card[id],
}));
const NAV_IDS = NAV_OPTIONS.map((o) => o.id);
const HERO_IDS = HERO_OPTIONS.map((o) => o.id);
const CARD_IDS = CARD_OPTIONS.map((o) => o.id);

export interface ConsoleTokens {
  primary: string;
  bg: string;
  fontHead: FontId;
  fontBody: FontId;
  typeScale: TypeScaleId;
  spacing: SpacingId;
  radius: number;
  navLayout: NavLayout;
  heroLayout: HeroLayout;
  cardLayout: CardLayout;
}

// 从一个主题的 raw tokens 读出控制台用的归一化值(带默认 + 校验)。
function fromTheme(tokens: Record<string, string | number>): ConsoleTokens {
  const primary = typeof tokens.primary === "string" && HEX.test(tokens.primary) ? tokens.primary : "#2A4FDD";
  const bg = typeof tokens.bg === "string" && HEX.test(tokens.bg) ? tokens.bg : "#0F172A";
  const fontHead = isFontId(tokens.fontHead) ? tokens.fontHead : "jakarta";
  const fontBody = isFontId(tokens.fontBody) ? tokens.fontBody : "inter";
  const typeScale = (["compact", "normal", "relaxed"] as const).includes(tokens.typeScale as TypeScaleId)
    ? (tokens.typeScale as TypeScaleId)
    : "normal";
  const spacing = (["tight", "cozy", "roomy"] as const).includes(tokens.spacing as SpacingId)
    ? (tokens.spacing as SpacingId)
    : "cozy";
  const rNum = Number(tokens.radius);
  const radius = Number.isFinite(rNum) ? Math.max(0, Math.min(28, Math.round(rNum))) : 16;
  const navLayout = (NAV_IDS as string[]).includes(tokens.navLayout as string)
    ? (tokens.navLayout as NavLayout)
    : DEFAULT_LAYOUT.nav;
  const heroLayout = (HERO_IDS as string[]).includes(tokens.heroLayout as string)
    ? (tokens.heroLayout as HeroLayout)
    : DEFAULT_LAYOUT.hero;
  const cardLayout = (CARD_IDS as string[]).includes(tokens.cardLayout as string)
    ? (tokens.cardLayout as CardLayout)
    : DEFAULT_LAYOUT.card;
  return { primary, bg, fontHead, fontBody, typeScale, spacing, radius, navLayout, heroLayout, cardLayout };
}

// 控制台值 -> 合并进主题 tokens(保留主题已有的其它键,只覆盖这几项)。
export function consoleToTokens(c: ConsoleTokens): Record<string, string | number> {
  return {
    primary: c.primary,
    bg: c.bg,
    fontHead: c.fontHead,
    fontBody: c.fontBody,
    typeScale: c.typeScale,
    spacing: c.spacing,
    radius: c.radius,
    navLayout: c.navLayout,
    heroLayout: c.heroLayout,
    cardLayout: c.cardLayout,
  };
}

export function ThemeConsoleCard({
  activeTheme,
  onPreview,
  onSaved,
  onError,
}: {
  activeTheme: ThemeConfigDto | undefined;
  /** 实时预览:每次表单变动上抛合并后的 tokens(不保存)。 */
  onPreview: (tokens: Record<string, string | number>) => void;
  /** 保存成功:回传更新后的主题 + 提示文案。 */
  onSaved: (theme: ThemeConfigDto, msg: string) => void;
  onError: (msg: string) => void;
}) {
  // Re-init only when the ACTIVE theme switches (by id), not on every token edit,
  // so live edits aren't clobbered mid-session.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initial = useMemo(() => fromTheme(activeTheme?.tokens ?? {}), [activeTheme?.id]);
  const [val, setVal] = useState<ConsoleTokens>(initial);
  const [saving, setSaving] = useState(false);
  const [presets, setPresets] = useState<Awaited<ReturnType<typeof api.listSkins>>>([]);
  const [previous, setPrevious] = useState<Record<string, string | number> | null>(null);
  const [presetsError, setPresetsError] = useState(false);
  useEffect(() => { api.listSkins().then(setPresets).catch(() => setPresetsError(true)); }, []);

  // 切换激活主题时重置表单到该主题的值。
  useEffect(() => {
    setVal(initial);
  }, [initial]);

  function patch(p: Partial<ConsoleTokens>) {
    setVal((prev) => {
      const next = { ...prev, ...p };
      onPreview(consoleToTokens(next)); // 即时预览
      return next;
    });
  }

  const hexValid = HEX.test(val.primary) && HEX.test(val.bg);

  async function save() {
    if (!activeTheme) {
      onError("请先在上方启用一个主题");
      return;
    }
    if (!hexValid) {
      onError("配色需为合法 16 进制色值（如 #2A4FDD）");
      return;
    }
    setSaving(true);
    try {
      const merged = { ...activeTheme.tokens, ...consoleToTokens(val) };
      const updated = await api.updateTheme(activeTheme.id, { tokens: merged });
      setPrevious({ ...activeTheme.tokens });
      onSaved(updated, "网站外观已保存，已发布页面也会使用新外观");
    } catch {
      onError("保存失败，请重试");
    } finally {
      setSaving(false);
    }
  }

  async function restorePrevious() {
    if (!activeTheme || !previous || saving) return;
    setSaving(true);
    try {
      const updated = await api.updateTheme(activeTheme.id, { tokens: previous });
      setVal(fromTheme(updated.tokens)); setPrevious(null);
      onSaved(updated, '已恢复上次保存前的外观');
    } catch { onError('恢复失败，请重试；当前外观未在本地标记为已恢复'); }
    finally { setSaving(false); }
  }
  const disabled = !activeTheme || saving;

  return (
    <Card inset className="space-y-5">
      <div>
        <h3 className="text-base font-semibold text-text">品牌外观</h3>
        <p className="text-sm text-text-soft">
          调整品牌色、字体与圆角，右侧先看效果。保存后全站立即生效，包括已发布页面。
        </p>
      </div>

      {disabled && (
        <div className="rounded-xl border border-border bg-surface-2 p-3 text-sm text-text-soft">
          请先选择行业模板，或在高级设置中启用已有外观方案。
        </div>
      )}

      {/* 配色 */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="主色">
          <ColorRow
            value={val.primary}
            disabled={disabled}
            onChange={(v) => patch({ primary: v })}
          />
        </Field>
        <Field label="背景色">
          <ColorRow
            value={val.bg}
            disabled={disabled}
            onChange={(v) => patch({ bg: v })}
          />
        </Field>
      </div>

      {/* 字体 */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="标题字体">
          <Select
            value={val.fontHead}
            disabled={disabled}
            onChange={(e) => patch({ fontHead: e.target.value as FontId })}
          >
            {THEME_FONT_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="正文字体">
          <Select
            value={val.fontBody}
            disabled={disabled}
            onChange={(e) => patch({ fontBody: e.target.value as FontId })}
          >
            {THEME_FONT_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {/* 字号 / 间距 */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="字号比例">
          <SegGroup
            options={TYPE_SCALE_OPTIONS}
            value={val.typeScale}
            disabled={disabled}
            onChange={(id) => patch({ typeScale: id })}
          />
        </Field>
        <Field label="间距密度">
          <SegGroup
            options={SPACING_OPTIONS}
            value={val.spacing}
            disabled={disabled}
            onChange={(id) => patch({ spacing: id })}
          />
        </Field>
      </div>

      {/* 圆角 */}
      <Field label={`圆角基准 · ${val.radius}px`} hint="0（直角）— 28（大圆角），仅作用于卡片与容器。">
        <input
          type="range"
          min={0}
          max={28}
          step={1}
          value={val.radius}
          disabled={disabled}
          onChange={(e) => patch({ radius: Number(e.target.value) })}
          className="h-2 w-full cursor-pointer appearance-none rounded-full bg-surface-2 accent-brand disabled:cursor-not-allowed disabled:opacity-50"
        />
      </Field>

      <details className="rounded-lg border border-border p-4">
      <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">高级外观设置：整体风格与布局</summary>
      <p className="my-3 text-sm leading-7 text-text-soft">预设会调整配色、字体、留白和布局设置。保留页面区块的现有编排；已有独立版式的区块可能不跟随全局布局。先预览，确认后再保存。</p>
      {presetsError && <p role="status" className="text-sm">风格预设暂时无法加载，可继续手动调整。</p>}
      <div className="mb-5 flex flex-wrap gap-2">{presets.map(p => <Button key={p.id} size="sm" variant="secondary" disabled={disabled} onClick={() => patch(fromTheme({ ...p.tokens, ...p.layout }))}>{p.label}</Button>)}</div>
      {/* 布局变体:导航 / 首屏 / 卡片。 */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="导航布局">
          <Select
            value={val.navLayout}
            disabled={disabled}
            onChange={(e) => patch({ navLayout: e.target.value as NavLayout })}
          >
            {NAV_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="首屏布局">
          <Select
            value={val.heroLayout}
            disabled={disabled}
            onChange={(e) => patch({ heroLayout: e.target.value as HeroLayout })}
          >
            {HERO_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="卡片风格">
          <Select
            value={val.cardLayout}
            disabled={disabled}
            onChange={(e) => patch({ cardLayout: e.target.value as CardLayout })}
          >
            {CARD_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <p className="mt-4 text-xs leading-6 text-text-soft">本次会话内可恢复上次保存前的外观；刷新或切换方案后不保留这份撤销记录。</p>
      {previous && <Button className="mt-3" variant="secondary" disabled={disabled} onClick={restorePrevious}>恢复上次保存前外观</Button>}
      </details>
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" disabled={disabled} onClick={() => {
          const saved = fromTheme(activeTheme?.tokens ?? {}); setVal(saved); onPreview(consoleToTokens(saved));
        }}>取消预览</Button>
        <Button onClick={save} loading={saving} disabled={disabled || !hexValid}>
          保存外观
        </Button>
      </div>
    </Card>
  );
}

// 取色器 + hex 输入,双向同步。非法 hex 不阻塞输入(让用户补全),
// 但父级 hexValid 校验会拦保存。
function ColorRow({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  onChange: (v: string) => void;
}) {
  const safe = HEX.test(value) ? value : "#000000";
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={safe}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-label="取色器"
        className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-border bg-surface-2 p-1 disabled:cursor-not-allowed disabled:opacity-50"
      />
      <Input
        value={value}
        disabled={disabled}
        spellCheck={false}
        onChange={(e) => onChange(e.target.value.trim())}
        placeholder="#2A4FDD"
        className="font-mono"
      />
    </div>
  );
}

// 档位分段控件(紧凑/适中/宽松等)。
function SegGroup<T extends string>({
  options,
  value,
  disabled,
  onChange,
}: {
  options: { id: T; label: string }[];
  value: T;
  disabled?: boolean;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex gap-1 rounded-xl border border-border bg-surface-2 p-1">
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(o.id)}
            className={
              "flex-1 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 " +
              (active
                ? "bg-brand text-brand-fg"
                : "text-text-soft hover:bg-surface hover:text-text")
            }
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
