"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Button, Input, Field, Select, Badge } from "@site-builder/ui";
import type { BadgeTone } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { AppConfigDto, AiProviderKeyStatus, UpdateAppConfigDto } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

type ProviderId = "claude" | "openai" | "gemini";

const PROVIDERS: { id: ProviderId; label: string; modelPlaceholder: string }[] = [
  { id: "claude", label: "Claude (Anthropic)", modelPlaceholder: "claude-sonnet-4-5" },
  { id: "openai", label: "OpenAI", modelPlaceholder: "gpt-4o" },
  { id: "gemini", label: "Gemini (Google)", modelPlaceholder: "gemini-2.5-pro" },
];

const SOURCE_LABEL: Record<AiProviderKeyStatus["source"], string> = {
  db: "数据库",
  env: "环境变量",
  none: "未配置",
};

const SOURCE_TONE: Record<AiProviderKeyStatus["source"], BadgeTone> = {
  db: "success",
  env: "info",
  none: "neutral",
};

// Per-provider local edit state: a new key (password input) + a model override.
interface ProviderEdit {
  newKey: string;
  model: string;
  // last test result for this provider (null = not tested this session)
  test: { ok: boolean; latencyMs?: number; error?: string } | null;
  testing: boolean;
}

function emptyEdit(model = ""): ProviderEdit {
  return { newKey: "", model, test: null, testing: false };
}

export default function PlatformAiConfigPage() {
  const { platformRole, ready } = useAuth();
  const router = useRouter();

  // Page-level guard: only SUPER_ADMIN may manage the platform API config.
  // SALES (or any non-super platform role) that reaches this URL is bounced.
  useEffect(() => {
    if (!ready) return;
    if (platformRole !== "SUPER_ADMIN") router.replace("/platform");
  }, [ready, platformRole, router]);

  const [config, setConfig] = useState<AppConfigDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { toast, flash } = useToast();

  // Editable form state, hydrated from the fetched config.
  const [defaultProvider, setDefaultProvider] = useState<ProviderId>("gemini");
  const [creditsPer1k, setCreditsPer1k] = useState("");
  const [edits, setEdits] = useState<Record<ProviderId, ProviderEdit>>({
    claude: emptyEdit(),
    openai: emptyEdit(),
    gemini: emptyEdit(),
  });

  function hydrate(cfg: AppConfigDto) {
    setConfig(cfg);
    setDefaultProvider((cfg.defaultProvider as ProviderId) || "gemini");
    setCreditsPer1k(String(cfg.creditsPer1kTokens ?? ""));
    setEdits({
      claude: emptyEdit(cfg.claudeModel ?? ""),
      openai: emptyEdit(cfg.openaiModel ?? ""),
      gemini: emptyEdit(cfg.geminiModel ?? ""),
    });
  }

  async function load() {
    setError(null);
    try {
      const cfg = await api.getAiConfig();
      hydrate(cfg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载配置失败");
    }
  }

  useEffect(() => {
    if (platformRole !== "SUPER_ADMIN") return;
    load().finally(() => setLoading(false));
  }, [platformRole]);

  function setEdit(p: ProviderId, patch: Partial<ProviderEdit>) {
    setEdits((prev) => ({ ...prev, [p]: { ...prev[p], ...patch } }));
  }

  async function testProvider(p: ProviderId) {
    setEdit(p, { testing: true, test: null });
    try {
      const newKey = edits[p].newKey.trim();
      // Pass the new key if the operator typed one; else test the stored key.
      const res = await api.testAiProvider({
        provider: p,
        ...(newKey ? { apiKey: newKey } : {}),
      });
      setEdit(p, { testing: false, test: res });
    } catch (err) {
      setEdit(p, {
        testing: false,
        test: { ok: false, error: err instanceof Error ? err.message : "测试失败" },
      });
    }
  }

  // Clear (source=db only): stage an empty-string key + persist immediately so
  // the operator sees the fallback-to-env reflected without a separate save.
  async function clearKey(p: ProviderId) {
    setSaving(true);
    try {
      const updated = await api.updateAiConfig({ [`${p}ApiKey`]: "" } as UpdateAppConfigDto);
      hydrate(updated);
      flash("已清除该 key，已回退环境变量");
    } catch (err) {
      flash(err instanceof Error ? err.message : "清除失败", "err");
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    if (!config) return;
    const dto: UpdateAppConfigDto = {};

    // default provider — only if changed.
    if (defaultProvider !== config.defaultProvider) dto.defaultProvider = defaultProvider;

    // keys: ONLY submit non-empty inputs (empty input = leave untouched). Clearing
    // is a separate explicit action (clearKey), so we never accidentally wipe a key.
    for (const { id } of PROVIDERS) {
      const k = edits[id].newKey.trim();
      if (k) (dto as Record<string, unknown>)[`${id}ApiKey`] = k;
    }

    // models: submit only if changed from the fetched value (empty string clears
    // a previously-set model -> back to default; omit if unchanged).
    const modelKey: Record<ProviderId, keyof UpdateAppConfigDto> = {
      claude: "claudeModel",
      openai: "openaiModel",
      gemini: "geminiModel",
    };
    const fetchedModel: Record<ProviderId, string> = {
      claude: config.claudeModel ?? "",
      openai: config.openaiModel ?? "",
      gemini: config.geminiModel ?? "",
    };
    for (const { id } of PROVIDERS) {
      const m = edits[id].model.trim();
      if (m !== fetchedModel[id]) (dto as Record<string, unknown>)[modelKey[id]] = m;
    }

    // pricing: submit only if changed. Number(""), NaN -> skip.
    const credits = Number(creditsPer1k);
    if (creditsPer1k.trim() !== "" && Number.isFinite(credits) && credits !== config.creditsPer1kTokens) {
      if (credits < 0) {
        flash("每千 token 折算额度不能为负", "err");
        return;
      }
      dto.creditsPer1kTokens = credits;
    }

    if (Object.keys(dto).length === 0) {
      flash("没有需要保存的改动");
      return;
    }

    setSaving(true);
    try {
      const updated = await api.updateAiConfig(dto);
      hydrate(updated);
      flash("配置已保存");
    } catch (err) {
      flash(err instanceof Error ? err.message : "保存失败", "err");
    } finally {
      setSaving(false);
    }
  }

  if (!ready || platformRole !== "SUPER_ADMIN") {
    return <Spinner />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Toast toast={toast} />

      <PageHeader
        title="API 配置"
        subtitle="管理 AI 供应商密钥、默认供应商、模型与计价。密钥存入数据库后优先于环境变量。"
        actions={
          <Button size="sm" loading={saving} onClick={save} disabled={loading || !!error}>
            保存
          </Button>
        }
      />

      {loading ? (
        <Spinner />
      ) : error ? (
        <Card inset className="space-y-3 text-center">
          <p className="text-sm text-red-400">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => load()}>
            重试
          </Button>
        </Card>
      ) : config ? (
        <div className="space-y-5">
          {/* 默认供应商 + 计价 */}
          <Card inset className="space-y-4">
            <Field label="默认供应商" htmlFor="default-provider" hint="文本类 AI 功能默认调用的供应商。">
              <Select
                id="default-provider"
                value={defaultProvider}
                onChange={(e) => setDefaultProvider(e.target.value as ProviderId)}
              >
                {PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="计价（credits / 1000 tokens）"
              htmlFor="credits-per-1k"
              hint="每 1000 token 折算的 credits。填 0 表示回退后端默认值。"
            >
              <Input
                id="credits-per-1k"
                type="number"
                min={0}
                step="any"
                value={creditsPer1k}
                onChange={(e) => setCreditsPer1k(e.target.value)}
                placeholder="如 1"
                autoComplete="off"
              />
            </Field>
          </Card>

          {/* 三张供应商 key 卡片 */}
          {PROVIDERS.map((p) => {
            const status = config.providers[p.id];
            const edit = edits[p.id];
            return (
              <Card key={p.id} inset className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-text">{p.label}</h3>
                  <div className="flex items-center gap-2">
                    <Badge tone={SOURCE_TONE[status.source]}>
                      {status.configured ? `已配置 · ${SOURCE_LABEL[status.source]}` : "未配置"}
                    </Badge>
                    {status.masked && (
                      <span className="font-mono text-[11px] text-text-soft">{status.masked}</span>
                    )}
                  </div>
                </div>

                {status.source === "env" && (
                  <p className="rounded-lg border border-sky-500/20 bg-sky-500/10 px-3 py-2 text-xs text-sky-300">
                    来自环境变量（只读）。如需覆盖，请在下方填入新 key 存入数据库（数据库优先）。
                  </p>
                )}

                <Field
                  label="API Key"
                  htmlFor={`key-${p.id}`}
                  hint={
                    status.source === "db"
                      ? "留空则保持当前数据库 key 不变；填入新值会覆盖。"
                      : "填入后存入数据库，优先于环境变量。"
                  }
                >
                  <div className="flex items-center gap-2">
                    <Input
                      id={`key-${p.id}`}
                      type="password"
                      value={edit.newKey}
                      onChange={(e) => setEdit(p.id, { newKey: e.target.value, test: null })}
                      placeholder={status.configured ? "•••••• 已配置，留空不变" : "粘贴 API key"}
                      autoComplete="off"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={edit.testing}
                      onClick={() => testProvider(p.id)}
                      disabled={!status.configured && !edit.newKey.trim()}
                    >
                      测试
                    </Button>
                    {status.source === "db" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={saving}
                        onClick={() => clearKey(p.id)}
                      >
                        清除
                      </Button>
                    )}
                  </div>
                </Field>

                {edit.test && (
                  <p
                    className={
                      "text-xs " + (edit.test.ok ? "text-emerald-400" : "text-red-400")
                    }
                  >
                    {edit.test.ok
                      ? `✓ 连接成功${edit.test.latencyMs != null ? ` (${edit.test.latencyMs} ms)` : ""}`
                      : `✗ ${edit.test.error ?? "连接失败"}`}
                  </p>
                )}

                <Field label="模型（可选）" htmlFor={`model-${p.id}`} hint="留空走该供应商默认模型。">
                  <Input
                    id={`model-${p.id}`}
                    value={edit.model}
                    onChange={(e) => setEdit(p.id, { model: e.target.value })}
                    placeholder={p.modelPlaceholder}
                    autoComplete="off"
                  />
                </Field>
              </Card>
            );
          })}

          <div className="flex justify-end">
            <Button loading={saving} onClick={save}>
              保存
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
