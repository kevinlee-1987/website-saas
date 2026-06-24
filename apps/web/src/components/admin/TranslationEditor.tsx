"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, Field, Input, Textarea } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { SetTranslationsDto } from "@/lib/api";
import { aiErrorMessage, notifyAiCreditsChanged } from "@/lib/ai-credits";
import { localeLabel, effectiveDefaultLocale } from "@/lib/site/locales";

// 单个可译字段的描述。`multiline` 决定用 Textarea 还是 Input。
export interface TransField {
  key: string;        // 字段名(对齐 contract: title/description 或 title/excerpt/content)
  label: string;
  multiline?: boolean;
  rows?: number;
}

// 分语言编辑 + AI 翻译填充 + 保存译文。复用于产品 / 文章编辑器。
//
// - baseValues: 默认语言下的原字段值(只读展示,作为 AI 翻译的源文本)。
// - existingTranslations: 实体 translations(从 ProductDto/PostDto 读回填)。
// - onSave: 调 api.setProductTranslations / setPostTranslations,返回最新实体的 translations。
//   调用方负责把返回的 translations 同步回列表态。
export function TranslationEditor({
  fields,
  baseValues,
  defaultLocale,
  locales,
  existingTranslations,
  onSave,
  onError,
  onSaved,
}: {
  fields: TransField[];
  baseValues: Record<string, string>;
  defaultLocale?: string;
  locales: string[];
  existingTranslations?: Record<string, Record<string, string>>;
  onSave: (dto: SetTranslationsDto) => Promise<Record<string, Record<string, string>> | void>;
  onError: (msg: string) => void;
  onSaved: (msg: string) => void;
}) {
  const def = effectiveDefaultLocale(defaultLocale);
  // 仅展示非默认语言的译文 tab(默认语言=原字段,不在此编辑)。
  const transLocales = useMemo(
    () => locales.filter((l) => l !== def),
    [locales, def],
  );

  const [activeLocale, setActiveLocale] = useState<string>(transLocales[0] ?? "");
  // 本地草稿: { locale: { field: value } }。初始从 existingTranslations 回填。
  const [draft, setDraft] = useState<Record<string, Record<string, string>>>(
    () => cloneTranslations(existingTranslations),
  );
  const [busyAi, setBusyAi] = useState(false);
  const [saving, setSaving] = useState(false);

  // 实体/语言变化时重置草稿与选中 tab。
  useEffect(() => {
    setDraft(cloneTranslations(existingTranslations));
  }, [existingTranslations]);

  useEffect(() => {
    if (!transLocales.includes(activeLocale)) {
      setActiveLocale(transLocales[0] ?? "");
    }
  }, [transLocales, activeLocale]);

  if (transLocales.length === 0) return null; // 未启用多语言 -> 不渲染

  const current = draft[activeLocale] ?? {};

  function setField(field: string, value: string) {
    setDraft((d) => ({
      ...d,
      [activeLocale]: { ...(d[activeLocale] ?? {}), [field]: value },
    }));
  }

  // AI 翻译填充: 逐字段用默认语言原值翻译到当前语言,填进各字段。
  async function aiFill() {
    setBusyAi(true);
    try {
      let filledAny = false;
      const next: Record<string, string> = { ...(draft[activeLocale] ?? {}) };
      for (const f of fields) {
        const src = (baseValues[f.key] ?? "").trim();
        if (!src) continue;
        const res = await api.aiTranslate({ text: src, targetLang: activeLocale });
        next[f.key] = res.text;
        filledAny = true;
      }
      if (!filledAny) {
        onError("默认语言字段为空，没有可翻译的内容");
        return;
      }
      setDraft((d) => ({ ...d, [activeLocale]: next }));
      notifyAiCreditsChanged();
      onSaved(`已用 AI 翻译填充 ${localeLabel(activeLocale)}`);
    } catch (e) {
      onError(aiErrorMessage(e));
    } finally {
      setBusyAi(false);
    }
  }

  // 保存当前语言译文: 只提交有内容(非空)的字段。
  async function save() {
    const entries = fields
      .map((f) => [f.key, (current[f.key] ?? "").trim()] as const)
      .filter(([, v]) => v.length > 0);
    if (entries.length === 0) {
      onError("没有可保存的译文，请先填写或用 AI 翻译填充");
      return;
    }
    const dto: SetTranslationsDto = {
      locale: activeLocale,
      fields: Object.fromEntries(entries),
    };
    setSaving(true);
    try {
      const updated = await onSave(dto);
      if (updated) setDraft(cloneTranslations(updated));
      onSaved(`${localeLabel(activeLocale)} 译文已保存`);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-text">多语言译文</p>
        <span className="text-xs text-text-soft">
          默认语言 {localeLabel(def)} 用上方原字段；此处编辑其它语言。
        </span>
      </div>

      {/* 语言 tab */}
      <div className="flex flex-wrap gap-2">
        {transLocales.map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setActiveLocale(code)}
            className={
              "rounded-full border px-3 py-1 text-xs transition-colors " +
              (code === activeLocale
                ? "border-brand bg-brand/15 text-brand"
                : "border-border bg-surface text-text-soft hover:text-text")
            }
          >
            {localeLabel(code)} <span className="font-mono opacity-60">{code}</span>
          </button>
        ))}
      </div>

      {activeLocale && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" loading={busyAi} onClick={aiFill}>
              AI 翻译填充
            </Button>
            <span className="text-xs text-text-soft">
              用默认语言原文翻译到 {localeLabel(activeLocale)}（逐字段）
            </span>
          </div>

          <div className="space-y-3">
            {fields.map((f) => (
              <Field key={f.key} label={f.label}>
                {f.multiline ? (
                  <Textarea
                    rows={f.rows ?? 3}
                    value={current[f.key] ?? ""}
                    placeholder={baseValues[f.key] ? `原文：${baseValues[f.key].slice(0, 60)}` : undefined}
                    onChange={(e) => setField(f.key, e.target.value)}
                  />
                ) : (
                  <Input
                    value={current[f.key] ?? ""}
                    placeholder={baseValues[f.key] ? `原文：${baseValues[f.key].slice(0, 60)}` : undefined}
                    onChange={(e) => setField(f.key, e.target.value)}
                  />
                )}
              </Field>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <Button type="button" onClick={save} loading={saving} size="sm">
              保存 {localeLabel(activeLocale)} 译文
            </Button>
            <span className="text-xs text-text-soft">仅保存已填写的字段</span>
          </div>
        </>
      )}
    </div>
  );
}

function cloneTranslations(
  t?: Record<string, Record<string, string>>,
): Record<string, Record<string, string>> {
  if (!t) return {};
  const out: Record<string, Record<string, string>> = {};
  for (const [k, v] of Object.entries(t)) out[k] = { ...v };
  return out;
}
