"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Card, Button, Field, Input, Select } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { SiteDto } from "@/lib/api";
import {
  COMMON_LOCALES,
  localeLabel,
  effectiveDefaultLocale,
  effectiveLocales,
  isValidLocaleCode,
} from "@/lib/site/locales";

// 站点语言管理 (ADMIN+)。多选启用语言 + 设默认语言 -> PATCH /admin/site {defaultLocale, locales}。
// 默认语言必须在启用列表内;启用列表始终包含默认语言。
export function SiteLanguageCard({
  site,
  onSaved,
  onChange,
  onError,
}: {
  site: SiteDto;
  onSaved: (s: SiteDto, msg: string) => void;
  /** 启用/停用语言或改默认语言时即时上抛草稿,用于右侧预览实时反映(未保存)。 */
  onChange?: (draft: { locales: string[]; defaultLocale: string }) => void;
  onError: (msg: string) => void;
}) {
  const initialLocales = effectiveLocales(site.locales, site.defaultLocale);
  const initialDefault = effectiveDefaultLocale(site.defaultLocale);

  const [locales, setLocales] = useState<string[]>(initialLocales);
  const [defaultLocale, setDefaultLocale] = useState<string>(initialDefault);
  const [custom, setCustom] = useState("");
  const [saving, setSaving] = useState(false);

  // 语言/默认语言变更即时上抛草稿(挂载时跳过,避免首屏多余上抛)。
  const mounted = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    onChangeRef.current?.({
      locales: effectiveLocales(locales, defaultLocale),
      defaultLocale,
    });
  }, [locales, defaultLocale]);

  // 候选 = 常用语言 ∪ 当前启用语言(保留已启用的非常用码)。
  const candidates = useMemo(() => {
    return Array.from(new Set([...COMMON_LOCALES, ...locales]));
  }, [locales]);

  const dirty =
    defaultLocale !== initialDefault ||
    locales.length !== initialLocales.length ||
    locales.some((l, i) => l !== initialLocales[i]);

  function toggleLocale(code: string) {
    setLocales((prev) => {
      if (prev.includes(code)) {
        // 不允许移除默认语言。
        if (code === defaultLocale) return prev;
        return prev.filter((l) => l !== code);
      }
      return [...prev, code];
    });
  }

  function addCustom() {
    const code = custom.trim().toLowerCase();
    if (!code) return;
    if (!isValidLocaleCode(code)) {
      onError("语言码不合法（用 BCP-47 简码，如 ko / it / pt-BR）");
      return;
    }
    if (!locales.includes(code)) setLocales((prev) => [...prev, code]);
    setCustom("");
  }

  async function save() {
    // 守卫:默认语言必须在启用列表内(toggle 已防移除,这里再兜底)。
    const finalLocales = effectiveLocales(locales, defaultLocale);
    setSaving(true);
    try {
      const updated = await api.updateSite({ defaultLocale, locales: finalLocales });
      onSaved(updated, "站点语言已保存");
      // 同步本地态到后端回传值。
      setLocales(effectiveLocales(updated.locales, updated.defaultLocale));
      setDefaultLocale(effectiveDefaultLocale(updated.defaultLocale));
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card inset className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-text">站点语言</h3>
        <p className="text-sm text-text-soft">
          启用多语言后，产品 / 文章可分语言编辑，前台访客可切换显示语言。
        </p>
      </div>

      {/* 启用语言多选 */}
      <div className="space-y-2">
        <p className="text-sm font-medium text-text">启用语言</p>
        <div className="flex flex-wrap gap-2">
          {candidates.map((code) => {
            const on = locales.includes(code);
            const isDefault = code === defaultLocale;
            return (
              <button
                key={code}
                type="button"
                onClick={() => toggleLocale(code)}
                disabled={on && isDefault}
                title={isDefault ? "默认语言不可移除" : undefined}
                className={
                  "rounded-full border px-3 py-1 text-xs transition-colors " +
                  (on
                    ? "border-brand bg-brand/15 text-brand"
                    : "border-border bg-surface-2 text-text-soft hover:text-text") +
                  (on && isDefault ? " cursor-not-allowed opacity-80" : "")
                }
              >
                {localeLabel(code)} <span className="font-mono opacity-60">{code}</span>
                {isDefault && <span className="ml-1">· 默认</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* 自定义语言码 */}
      <Field label="添加其它语言" hint="BCP-47 简码，如 ko / it / pt-BR">
        <div className="flex gap-2">
          <Input
            value={custom}
            placeholder="如 ko"
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustom();
              }
            }}
          />
          <Button type="button" variant="secondary" onClick={addCustom}>
            添加
          </Button>
        </div>
      </Field>

      {/* 默认语言 */}
      <Field label="默认语言" hint="必须在启用列表内；前台默认展示、其它语言为译文。">
        <Select value={defaultLocale} onChange={(e) => setDefaultLocale(e.target.value)}>
          {locales.map((code) => (
            <option key={code} value={code}>
              {localeLabel(code)}（{code}）
            </option>
          ))}
        </Select>
      </Field>

      <div className="flex items-center gap-3">
        <Button onClick={save} loading={saving} disabled={!dirty}>
          保存
        </Button>
        <span className="text-xs text-text-soft">
          当前：默认 {localeLabel(defaultLocale)} · 共 {locales.length} 种语言
        </span>
      </div>
    </Card>
  );
}
