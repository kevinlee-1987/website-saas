"use client";

import { useEffect, useRef, useState } from "react";
import { Card, Button, Input, Modal, Field, Textarea } from "@site-builder/ui";
import { api, mediaSrc, mediaSrcSet } from "@/lib/api";
import type { MediaAssetDto } from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { AiRateHint } from "@/components/admin/AiRateHint";
import { aiErrorMessage, notifyAiCreditsChanged } from "@/lib/ai-credits";

function fmtSize(n?: number) {
  if (!n) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

// 派生图辅助(节点 7.3):列表缩略用 THUMB,srcset 交给浏览器按 DPR/宽度挑。
function thumbOf(m: MediaAssetDto): string | undefined {
  return m.derivatives?.find((d) => d.kind === "THUMB")?.url;
}

function srcsetOf(m: MediaAssetDto): string | undefined {
  if (!m.derivatives?.length) return undefined;
  return m.derivatives.map((d) => `${d.url} ${d.width}w`).join(", ");
}

export default function MediaPage() {
  const { toast, flash } = useToast();
  const [media, setMedia] = useState<MediaAssetDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .getMedia()
      .then(setMedia)
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const created = await api.uploadMedia(file, file.name);
      setMedia((m) => [created, ...m]);
      flash("已上传");
    } catch (err) {
      flash((err as Error).message, "err");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function generateImage() {
    if (!aiPrompt.trim()) {
      flash("请填写画面描述", "err");
      return;
    }
    setAiBusy(true);
    try {
      const res = await api.aiImage({ prompt: aiPrompt.trim() });
      // 后端已建 MediaAsset; 刷新列表让新图出现 (含 url/mediaId)。
      setMedia(await api.getMedia());
      notifyAiCreditsChanged();
      flash("AI 图片已生成");
      setAiOpen(false);
      setAiPrompt("");
      void res;
    } catch (e) {
      flash(aiErrorMessage(e), "err");
    } finally {
      setAiBusy(false);
    }
  }

  async function saveAlt(m: MediaAssetDto) {
    const alt = altDrafts[m.id] ?? m.alt ?? "";
    setSavingId(m.id);
    try {
      const u = await api.updateMedia(m.id, { alt });
      setMedia((list) => list.map((x) => (x.id === u.id ? u : x)));
      flash("alt 已更新");
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="媒体库"
          subtitle="上传图片、维护 alt 文本（SEO 友好）。"
          actions={
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={onPick}
              />
              <Button variant="secondary" onClick={() => setAiOpen(true)}>
                AI 生图
              </Button>
              <Button onClick={() => fileRef.current?.click()} loading={uploading}>
                + 上传
              </Button>
            </>
          }
        />

        {loading ? (
          <Spinner />
        ) : media.length === 0 ? (
          <EmptyState title="媒体库为空" hint="上传第一张图片。" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {media.map((m) => (
              <Card key={m.id} className="overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  // 网格缩略优先吃派生图(THUMB 320w),原图只作兜底 —— 一页几十张原图会拖垮后台。
                  src={mediaSrc(thumbOf(m) ?? m.url)}
                  srcSet={mediaSrcSet(srcsetOf(m))}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  alt={m.alt ?? ""}
                  loading="lazy"
                  className="h-40 w-full bg-surface-2 object-cover"
                />
                <div className="space-y-2 p-3">
                  <p className="truncate text-xs text-text-soft">
                    {m.mimeType} · {fmtSize(m.size)}
                    {m.width && m.height ? ` · ${m.width}×${m.height}` : ""}
                  </p>
                  {m.derivativeStatus === "PENDING" && (
                    <p className="text-xs text-text-soft">转码中…（稍后刷新可见多档尺寸）</p>
                  )}
                  {m.derivativeStatus === "FAILED" && (
                    <p className="text-xs text-red-500 dark:text-red-400">转码失败,前台将使用原图</p>
                  )}
                  <Input
                    value={altDrafts[m.id] ?? m.alt ?? ""}
                    placeholder="alt 文本"
                    onChange={(e) => setAltDrafts((d) => ({ ...d, [m.id]: e.target.value }))}
                  />
                  <div className="flex justify-end">
                    <Button size="sm" variant="secondary" loading={savingId === m.id} onClick={() => saveAlt(m)}>
                      保存 alt
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={aiOpen}
        onClose={() => {
          if (aiBusy) return;
          setAiOpen(false);
        }}
        title="AI 生图"
        description="输入画面描述，AI 生成图片并存入媒体库。"
        footer={
          <>
            <Button variant="ghost" disabled={aiBusy} onClick={() => setAiOpen(false)}>
              取消
            </Button>
            <Button onClick={generateImage} loading={aiBusy}>
              生成
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="画面描述 (prompt)" hint="如：纯白背景下的纯棉连帽卫衣产品图，柔和光线">
            <Textarea
              rows={4}
              value={aiPrompt}
              disabled={aiBusy}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="描述你想要的图片…"
            />
          </Field>
          <div className="flex items-center gap-2 text-xs text-text-soft">
            <span>本次预计消耗</span>
            <AiRateHint feature="image" />
          </div>
          {aiBusy && (
            <p className="text-xs text-text-soft">
              <span className="mr-2 inline-block h-3 w-3 animate-spin rounded-full border-2 border-border border-t-brand align-middle" />
              生成中，调用 AI 模型可能需要几秒…
            </p>
          )}
        </div>
      </Modal>
    </RoleGate>
  );
}
