"use client";

import { useState } from "react";
import { Button, Select } from "@site-builder/ui";
import { api } from "@/lib/api";
import { aiErrorMessage, notifyAiCreditsChanged } from "@/lib/ai-credits";
import { AiRateHint } from "@/components/admin/AiRateHint";

// Common target languages + a free-text "其它" path. Source is auto-detected.
const LANGS: { code: string; label: string }[] = [
  { code: "en", label: "英语 English" },
  { code: "ja", label: "日语 日本語" },
  { code: "es", label: "西语 Español" },
  { code: "de", label: "德语 Deutsch" },
  { code: "fr", label: "法语 Français" },
  { code: "ar", label: "阿拉伯语 العربية" },
  { code: "ru", label: "俄语 Русский" },
  { code: "pt", label: "葡语 Português" },
  { code: "__custom__", label: "其它（手填）…" },
];

// Inline 翻译控件: 目标语言下拉 → 调 aiTranslate(当前字段值) → 回填该字段。
// 复用于产品描述 / 文章正文 / SeoPanel 的 metaTitle/metaDesc。
export function TranslateControl({
  value,
  onTranslated,
  onError,
  label = "翻译",
}: {
  value: string;
  onTranslated: (text: string) => void;
  onError?: (msg: string) => void;
  label?: string;
}) {
  const [lang, setLang] = useState("en");
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);

  const targetLang = lang === "__custom__" ? custom.trim() : lang;

  async function run() {
    const text = value.trim();
    if (!text) {
      onError?.("当前内容为空，无法翻译");
      return;
    }
    if (!targetLang) {
      onError?.("请填写目标语言");
      return;
    }
    setBusy(true);
    try {
      const res = await api.aiTranslate({ text, targetLang });
      onTranslated(res.text);
      notifyAiCreditsChanged();
    } catch (e) {
      onError?.(aiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-text-soft">{label}成：</span>
      <Select value={lang} onChange={(e) => setLang(e.target.value)} className="w-auto">
        {LANGS.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </Select>
      {lang === "__custom__" && (
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder="如 ko / it / vi"
          className="h-9 w-24 rounded-lg border border-border bg-surface px-2 text-sm text-text outline-none focus:border-brand"
        />
      )}
      <Button type="button" variant="secondary" size="sm" loading={busy} onClick={run}>
        {label}
      </Button>
      <AiRateHint feature="translate" />
    </div>
  );
}
