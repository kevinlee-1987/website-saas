"use client";

import { useEffect, useState } from "react";
import { Field, Input, Textarea, Button, Badge } from "@site-builder/ui";
import { api, mediaSrc } from "@/lib/api";
import type { SeoMetaDto, MediaAssetDto } from "@/lib/api";
import { aiErrorMessage, notifyAiCreditsChanged } from "@/lib/ai-credits";
import { TranslateControl } from "@/components/admin/TranslateControl";
import { AiRateHint } from "@/components/admin/AiRateHint";

interface HreflangRow {
  lang: string;
  url: string;
}

// Unified SEO editor reused for posts and products. Submits via api.attachSeo
// with target='post'|'product'. jsonLd is validated as JSON before submit.
export function SeoPanel({
  target,
  targetId,
  targetLabel,
  seoTitle,
  seoContent,
  initial,
  onSaved,
  onError,
}: {
  target: "post" | "product";
  targetId: string;
  targetLabel?: string;
  // Source title/content for AI SEO generation (falls back to targetLabel).
  seoTitle?: string;
  seoContent?: string;
  initial?: SeoMetaDto;
  onSaved?: (seo: SeoMetaDto) => void;
  onError?: (msg: string) => void;
}) {
  const [metaTitle, setMetaTitle] = useState(initial?.metaTitle ?? "");
  const [metaDesc, setMetaDesc] = useState(initial?.metaDesc ?? "");
  const [ogImage, setOgImage] = useState(initial?.ogImage ?? "");
  const [canonicalUrl, setCanonicalUrl] = useState(initial?.canonicalUrl ?? "");
  const [noIndex, setNoIndex] = useState(initial?.noIndex ?? false);
  const [jsonLd, setJsonLd] = useState(
    initial?.jsonLd ? JSON.stringify(initial.jsonLd, null, 2) : "",
  );
  const [hreflang, setHreflang] = useState<HreflangRow[]>(initial?.hreflang ?? []);
  const [saving, setSaving] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [media, setMedia] = useState<MediaAssetDto[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [keywords, setKeywords] = useState<string[]>([]);

  useEffect(() => {
    setMetaTitle(initial?.metaTitle ?? "");
    setMetaDesc(initial?.metaDesc ?? "");
    setOgImage(initial?.ogImage ?? "");
    setCanonicalUrl(initial?.canonicalUrl ?? "");
    setNoIndex(initial?.noIndex ?? false);
    setJsonLd(initial?.jsonLd ? JSON.stringify(initial.jsonLd, null, 2) : "");
    setHreflang(initial?.hreflang ?? []);
  }, [initial, targetId]);

  async function openMedia() {
    setMediaOpen(true);
    if (media.length === 0) {
      try {
        setMedia(await api.getMedia());
      } catch (e) {
        onError?.((e as Error).message);
      }
    }
  }

  async function generateAi() {
    const title = (seoTitle ?? targetLabel ?? "").trim();
    if (!title) {
      onError?.("缺少标题，无法生成 SEO");
      return;
    }
    setAiBusy(true);
    try {
      const res = await api.aiSeo({ target, title, content: seoContent });
      setMetaTitle(res.metaTitle);
      setMetaDesc(res.metaDesc);
      setKeywords(res.keywords);
      notifyAiCreditsChanged();
    } catch (e) {
      onError?.(aiErrorMessage(e));
    } finally {
      setAiBusy(false);
    }
  }

  async function save() {
    let parsedJsonLd: Record<string, unknown> | undefined;
    if (jsonLd.trim()) {
      try {
        parsedJsonLd = JSON.parse(jsonLd);
      } catch {
        onError?.("JSON-LD 不是合法 JSON");
        return;
      }
    }
    const seo: SeoMetaDto = {
      metaTitle: metaTitle || undefined,
      metaDesc: metaDesc || undefined,
      ogImage: ogImage || undefined,
      canonicalUrl: canonicalUrl || undefined,
      noIndex,
      jsonLd: parsedJsonLd,
      hreflang: hreflang.filter((h) => h.lang && h.url),
    };
    setSaving(true);
    try {
      const saved = await api.attachSeo({ target, targetId, seo });
      onSaved?.(saved);
    } catch (e) {
      onError?.((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        {targetLabel ? (
          <div className="flex items-center gap-2 text-sm text-text-soft">
            <Badge tone="brand">{target === "post" ? "文章" : "产品"}</Badge>
            {targetLabel}
          </div>
        ) : (
          <span />
        )}
        <span className="inline-flex items-center gap-1.5">
          <Button type="button" variant="secondary" size="sm" loading={aiBusy} onClick={generateAi}>
            AI 生成 SEO
          </Button>
          <AiRateHint feature="seo" />
        </span>
      </div>

      <Field label="搜索结果标题" hint="出现在搜索结果里的标题，建议 50-60 字符">
        <Input value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} placeholder="页面标题" />
        <div className="mt-2">
          <TranslateControl
            value={metaTitle}
            onTranslated={setMetaTitle}
            onError={onError}
          />
        </div>
      </Field>

      <Field label="搜索结果描述" hint="出现在标题下方的摘要，建议 120-160 字符">
        <Textarea rows={3} value={metaDesc} onChange={(e) => setMetaDesc(e.target.value)} />
        <div className="mt-2">
          <TranslateControl
            value={metaDesc}
            onTranslated={setMetaDesc}
            onError={onError}
          />
        </div>
      </Field>

      {keywords.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-text-soft">AI 关键词：</span>
          {keywords.map((k) => (
            <span
              key={k}
              className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-xs text-text-soft"
            >
              {k}
            </span>
          ))}
        </div>
      )}

      <Field label="社交分享图" hint="分享到微信、社交平台时显示的缩略图，可从媒体库选择">
        <div className="flex gap-2">
          <Input value={ogImage} onChange={(e) => setOgImage(e.target.value)} placeholder="https://…/image.png" />
          <Button type="button" variant="secondary" onClick={openMedia}>
            媒体库
          </Button>
        </div>
        {ogImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaSrc(ogImage)} alt="og preview" className="mt-2 h-24 rounded-lg border border-border object-cover" />
        )}
      </Field>

      {mediaOpen && (
        <div className="rounded-xl border border-border bg-surface-2 p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-medium text-text-soft">选择图片</p>
            <button onClick={() => setMediaOpen(false)} className="text-xs text-text-soft hover:text-text">
              收起
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {media.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setOgImage(m.url);
                  setMediaOpen(false);
                }}
                className="overflow-hidden rounded-lg border border-border hover:border-brand"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mediaSrc(m.url)} alt={m.alt ?? ""} className="h-16 w-full object-cover" />
              </button>
            ))}
            {media.length === 0 && <p className="col-span-4 text-xs text-text-soft">媒体库为空</p>}
          </div>
        </div>
      )}

      <Field label="Canonical URL" hint="规范链接，避免重复收录">
        <Input value={canonicalUrl} onChange={(e) => setCanonicalUrl(e.target.value)} placeholder="https://…" />
      </Field>

      <label className="flex items-center gap-2 text-sm text-text">
        <input
          type="checkbox"
          checked={noIndex}
          onChange={(e) => setNoIndex(e.target.checked)}
          className="h-4 w-4 rounded border-border accent-[rgb(var(--brand))]"
        />
        不被搜索引擎收录（隐藏此页面，不出现在搜索结果中）
      </label>

      <Field label="JSON-LD 结构化数据" hint="合法 JSON，提交前校验">
        <Textarea
          rows={5}
          value={jsonLd}
          onChange={(e) => setJsonLd(e.target.value)}
          className="font-mono text-xs"
          placeholder='{"@context":"https://schema.org","@type":"Product"}'
        />
      </Field>

      <Field label="Hreflang" hint="多语言版本映射，防重复收录">
        <div className="space-y-2">
          {hreflang.map((h, i) => (
            <div key={i} className="flex gap-2">
              <Input
                className="w-28"
                value={h.lang}
                placeholder="en-US"
                onChange={(e) =>
                  setHreflang((rows) => rows.map((r, j) => (j === i ? { ...r, lang: e.target.value } : r)))
                }
              />
              <Input
                value={h.url}
                placeholder="https://…/en"
                onChange={(e) =>
                  setHreflang((rows) => rows.map((r, j) => (j === i ? { ...r, url: e.target.value } : r)))
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setHreflang((rows) => rows.filter((_, j) => j !== i))}
              >
                删除
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setHreflang((rows) => [...rows, { lang: "", url: "" }])}
          >
            + 添加语言
          </Button>
        </div>
      </Field>

      <div className="flex justify-end">
        <Button onClick={save} loading={saving}>
          保存 SEO
        </Button>
      </div>
    </div>
  );
}
