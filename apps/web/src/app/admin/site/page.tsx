"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, Button, Modal, Field, Textarea, Input, Badge, Tabs } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { SiteDto, ThemeConfigDto, TemplateDto, AiGenerateSiteResult, NavItem } from "@/lib/api";
import { SitePreview } from "@/components/SitePreview";
import { RoleGate } from "@/components/admin/RoleGate";
import { SiteLanguageCard } from "@/components/admin/SiteLanguageCard";
import { NavEditorCard } from "@/components/admin/NavEditorCard";
import { ThemeConsoleCard } from "@/components/admin/ThemeConsoleCard";
import { BlockPreview } from "@/components/admin/blocks/BlockPreview";
import { tokensToCssVars } from "@/lib/theme/tokens";
import type { BlockNode } from "@/lib/api";
import { AiRateHint } from "@/components/admin/AiRateHint";
import { aiErrorMessage, notifyAiCreditsChanged } from "@/lib/ai-credits";
import { effectiveLocales } from "@/lib/site/locales";

type SiteTab = "template" | "appearance" | "nav" | "lang";
const SITE_TABS: { id: SiteTab; label: string }[] = [
  { id: "template", label: "模板" },
  { id: "appearance", label: "外观" },
  { id: "nav", label: "导航" },
  { id: "lang", label: "语言" },
];

export default function SiteThemePage() {
  const [site, setSite] = useState<SiteDto | null>(null);
  const [themes, setThemes] = useState<ThemeConfigDto[]>([]);
  const [templates, setTemplates] = useState<TemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [genOpen, setGenOpen] = useState(false);
  // 主题控制台未保存的实时预览 tokens(null = 用已保存的 activeTheme.tokens)。
  const [previewOverride, setPreviewOverride] = useState<Record<string, string | number> | null>(null);
  // 导航 / 语言未保存的实时预览(null = 用已保存的 site 值)。
  const [navPreview, setNavPreview] = useState<NavItem[] | null>(null);
  const [footerPreview, setFooterPreview] = useState<NavItem[] | null>(null);
  const [langPreview, setLangPreview] = useState<string[] | null>(null);
  // 选模板/应用后递增,强制主题控制台用新的主题 token 重新初始化表单。
  const [consoleKey, setConsoleKey] = useState(0);
  // 左侧 Tab 切换(模板 / 外观 / 导航 / 语言);右侧实时预览各 Tab 下常驻。
  const [tab, setTab] = useState<SiteTab>("template");

  async function load() {
    const [s, t, tpl] = await Promise.all([api.getSite(), api.getThemes(), api.getTemplates()]);
    setSite(s);
    setThemes(t);
    setTemplates(tpl);
  }

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, []);

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  }

  async function activateTheme(themeId: string) {
    if (!site || site.activeThemeId === themeId) return;
    setSavingId(themeId);
    try {
      const updated = await api.updateSite({ activeThemeId: themeId });
      setSite(updated); // local state drives the live preview -> instant re-skin
      setPreviewOverride(null); // 换主题后清掉控制台未保存预览,回到该主题已存值
      flash("主题已启用");
    } finally {
      setSavingId(null);
    }
  }

  const activeTheme = useMemo(
    () => themes.find((t) => t.id === site?.activeThemeId),
    [themes, site],
  );
  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === site?.templateId),
    [templates, site],
  );

  // Preview re-skins from the locally-selected active theme, no refetch needed.
  // 主题控制台的未保存改动(previewOverride)优先,实现"不保存即可预览"。
  const previewTokens =
    previewOverride ?? activeTheme?.tokens ?? { primary: "#2A4FDD", bg: "#0F172A" };

  if (loading) {
    return (
      <div className="grid h-64 place-items-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-brand" />
      </div>
    );
  }

  return (
    <div className="max-w-[1700px] space-y-6">
      {toast && (
        <div className="fixed right-6 top-20 z-50 rounded-xl border border-brand/30 bg-brand/15 px-4 py-2 text-sm text-text shadow-card">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text">站点与主题</h2>
          <p className="text-sm text-text-soft">选择模板、换肤，或用 AI 一键生成整站内容草稿。</p>
        </div>
        {/* 两个 AI 入口做的事**正好相反**,名字必须能看出区别:
            · 建站向导  = 自由风格,AI 自己想配色和栏目,只建草稿,不动现有模板/导航
            · 套模板生成 = AI 从平台模板里挑一套直接应用,会覆盖模板/主题/导航/模块
            原来叫「AI 建站向导」和「快速生成」,后者听着像前者的加速版,
            实际上它才是会改动现有站点配置的那个。 */}
        <RoleGate minRoles={["OWNER", "ADMIN"]}>
          <div className="flex gap-2">
            <Link href="/admin/ai-generate">
              <Button>AI 建站向导</Button>
            </Link>
            <Button variant="secondary" onClick={() => setGenOpen(true)}>
              套模板生成
            </Button>
          </div>
        </RoleGate>
      </div>

      <div className="grid gap-6 lg:grid-cols-[30rem_minmax(0,1fr)]">
        {/* LEFT: controls 配置区(固定窄栏);RIGHT: 成品实时预览占主区(常驻 sticky) */}
        <div className="space-y-4">
          {/* Tab 切换 */}
          <Tabs
            variant="segmented"
            value={tab}
            onChange={setTab}
            items={SITE_TABS.map((t) => ({ value: t.id, label: t.label }))}
          />

          {/* 模板 Tab */}
          <div className={tab === "template" ? "space-y-6" : "hidden"}>
          {/* 行业模板:按业务选蓝图(模块+导航+默认页)+ 换皮肤(整站风格) */}
          <IndustryTemplateCard onApplied={(msg) => { setToast(msg); setTimeout(() => location.reload(), 700); }} />
          </div>

          {/* 外观 Tab: 主题换肤 + 主题控制台 */}
          <div className={tab === "appearance" ? "space-y-6" : "hidden"}>
          {/* theme switcher */}
          <Card inset className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-text">主题换肤</h3>
              <p className="text-sm text-text-soft">
                切换启用的主题，右侧预览即时换肤（无白屏）。
              </p>
            </div>
            <div className="space-y-2">
              {themes.map((t) => {
                const active = t.id === site?.activeThemeId;
                const primary = String(t.tokens.primary ?? "#2A4FDD");
                const bg = String(t.tokens.bg ?? "#0F172A");
                return (
                  <div
                    key={t.id}
                    className={
                      "flex items-center justify-between rounded-xl border px-4 py-3 transition-colors " +
                      (active ? "border-brand bg-brand/8" : "border-border bg-surface-2")
                    }
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex">
                        <span
                          className="h-7 w-7 rounded-l-lg border border-black/10"
                          style={{ background: primary }}
                        />
                        <span
                          className="h-7 w-7 rounded-r-lg border border-black/10"
                          style={{ background: bg }}
                        />
                      </span>
                      <div className="leading-tight">
                        <p className="text-sm font-medium text-text">{t.name}</p>
                        <p className="font-mono text-[11px] text-text-soft">
                          {primary} · {bg}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={active ? "secondary" : "primary"}
                      loading={savingId === t.id}
                      onClick={() => activateTheme(t.id)}
                      disabled={active}
                    >
                      {active ? "已启用" : "启用"}
                    </Button>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* 主题控制台 (ADMIN+) — 字体/字号/间距/圆角/配色,右侧实时预览 */}
          <RoleGate minRoles={["OWNER", "ADMIN"]}>
            <ThemeConsoleCard
              key={`${activeTheme?.id ?? "none"}-${consoleKey}`}
              activeTheme={activeTheme}
              onPreview={(tokens) => setPreviewOverride(tokens)}
              onSaved={(theme, msg) => {
                setThemes((prev) => prev.map((t) => (t.id === theme.id ? theme : t)));
                setPreviewOverride(null); // 已落库,回到主题已存值
                flash(msg);
              }}
              onError={(m) => flash(m)}
            />
          </RoleGate>
          </div>

          {/* 导航 Tab */}
          <div className={tab === "nav" ? "space-y-6" : "hidden"}>
          {/* 导航菜单 (ADMIN+) */}
          {site && (
            <RoleGate minRoles={["OWNER", "ADMIN"]}>
              <NavEditorCard
                site={site}
                onChange={(draft) => {
                  setNavPreview(draft.headerNav);
                  setFooterPreview(draft.footerNav);
                }}
                onSaved={(s, msg) => {
                  setSite(s);
                  setNavPreview(null); // 已落库,回到 site 已存值
                  setFooterPreview(null);
                  flash(msg);
                }}
                onError={(m) => flash(m)}
              />
            </RoleGate>
          )}
          </div>

          {/* 语言 Tab */}
          <div className={tab === "lang" ? "space-y-6" : "hidden"}>
          {/* 站点语言 (ADMIN+) */}
          {site && (
            <RoleGate minRoles={["OWNER", "ADMIN"]}>
              <SiteLanguageCard
                site={site}
                onChange={(draft) => setLangPreview(draft.locales)}
                onSaved={(s, msg) => {
                  setSite(s);
                  setLangPreview(null); // 已落库,回到 site 已存值
                  flash(msg);
                }}
                onError={(m) => flash(m)}
              />
            </RoleGate>
          )}
          </div>
        </div>

        {/* RIGHT: live preview */}
        <LivePreviewPanel
          tokens={previewTokens}
          templateKey={activeTemplate?.key ?? "b2b-classic"}
          category={activeTemplate?.category ?? "b2b"}
          nav={navPreview ?? site?.headerNav ?? []}
          footerNav={footerPreview ?? site?.footerNav ?? []}
          locales={langPreview ?? effectiveLocales(site?.locales, site?.defaultLocale)}
          themeName={activeTheme?.name}
        />
      </div>

      <GenerateSiteModal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        onDone={(msg) => flash(msg)}
      />
    </div>
  );
}

// 右侧实时预览面板。PC / 手机 设备 Tab(纯前端,只改展示,不影响 token/nav/lang 数据)。
// device state 提在这里,切换驱动 SitePreview 的 device prop;两设备下都消费同一套实时数据。
function LivePreviewPanel({
  tokens,
  templateKey,
  category,
  nav,
  footerNav,
  locales,
  themeName,
}: {
  tokens: Record<string, string | number>;
  templateKey: string;
  category: string;
  nav: NavItem[];
  footerNav: NavItem[];
  locales: string[];
  themeName?: string;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const tabs: { id: "desktop" | "mobile"; label: string }[] = [
    { id: "desktop", label: "PC" },
    { id: "mobile", label: "手机" },
  ];
  return (
    <div className="space-y-3 lg:sticky lg:top-6 lg:self-start">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-medium text-text-soft">实时预览</h3>
          {/* 设备分段切换 */}
          <div className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5">
            {tabs.map((t) => {
              const active = t.id === device;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDevice(t.id)}
                  className={
                    "rounded-md px-3 py-1 text-xs font-medium transition-colors " +
                    (active
                      ? "bg-surface text-text shadow-sm"
                      : "text-text-soft hover:text-text")
                  }
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-text-soft">{themeName}</span>
          <a
            href="/site"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium text-brand hover:underline"
          >
            查看实际站点 ↗
          </a>
        </div>
      </div>
      <SitePreview
        tokens={tokens}
        templateKey={templateKey}
        category={category}
        nav={nav}
        footerNav={footerNav}
        locales={locales}
        device={device}
      />
      <p className="text-[11px] leading-relaxed text-text-soft">
        这是<span className="text-text">草稿预览</span>。选用模板会<span className="text-text">自动应用到站点</span>;主题控制台 / 语言 / 导航需点各自的<span className="text-text">保存</span>按钮,对外站点(/site)随即生效——无需额外发布。
      </p>
    </div>
  );
}

// AI 整站生成向导 (ADMIN+)。业务描述 + 产品/文章数 → generate-site (真调 Gemini 较慢)。
// 成功展示 summary + 计数 + 引导去产品/文章页查看草稿。
function GenerateSiteModal({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const router = useRouter();
  const [businessDesc, setBusinessDesc] = useState("");
  const [productCount, setProductCount] = useState(3);
  const [postCount, setPostCount] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiGenerateSiteResult | null>(null);

  function reset() {
    setBusinessDesc("");
    setProductCount(3);
    setPostCount(2);
    setError(null);
    setResult(null);
  }

  async function run() {
    if (!businessDesc.trim()) {
      setError("请填写业务描述");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.aiGenerateSite({
        businessDesc: businessDesc.trim(),
        productCount,
        postCount,
      });
      setResult(res);
      notifyAiCreditsChanged();
      onDone("整站内容已生成");
    } catch (e) {
      setError(aiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (busy) return; // 生成中禁止关闭, 避免误以为失败
        onClose();
        reset();
      }}
      size="lg"
      title="套模板生成整站"
      description="AI 从平台模板里挑一套蓝图 + 皮肤直接应用，并生成示例产品与文章草稿。"
      footer={
        result ? (
          <Button onClick={() => { onClose(); reset(); }}>完成</Button>
        ) : (
          <>
            <Button variant="ghost" disabled={busy} onClick={() => { onClose(); reset(); }}>
              取消
            </Button>
            <Button onClick={run} loading={busy}>
              生成
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-brand/30 bg-brand/10 p-4 text-sm text-text">
            <p className="font-medium">生成完成</p>
            <p className="mt-1 text-text-soft">{result.summary}</p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-border bg-surface-2 p-4 text-center">
              <p className="text-2xl font-semibold text-text">{result.productsCreated}</p>
              <p className="text-xs text-text-soft">产品草稿</p>
            </div>
            <div className="rounded-xl border border-border bg-surface-2 p-4 text-center">
              <p className="text-2xl font-semibold text-text">{result.postsCreated}</p>
              <p className="text-xs text-text-soft">文章草稿</p>
            </div>
            <div className="rounded-xl border border-border bg-surface-2 p-4 text-center">
              <p className="text-2xl font-semibold text-text">{result.pagesCreated}</p>
              <p className="text-xs text-text-soft">页面草稿</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => router.push("/admin/products")}>
              去产品页查看
            </Button>
            <Button variant="secondary" size="sm" onClick={() => router.push("/admin/posts")}>
              去文章页查看
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* 这个警告不是客套。applyBlueprint 会**无条件覆盖** Site 的
              templateId / activeThemeId / headerNav / footerNav / modules
              (theme.service.ts,siteData 直接 update)。也就是说老板在导航里
              精心排的菜单、关掉的模块,点一下这个按钮就没了,而弹窗此前只说
              "生成示例产品与文章草稿(不会自动发布)" —— 只字未提这件事。
              草稿可以删,被覆盖的导航配置找不回来。 */}
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-text">
            <p className="font-medium">会覆盖当前站点配置</p>
            <p className="mt-1 text-text-soft">
              套用模板会重写<strong className="font-medium text-text">模板、主题、页头/页脚导航、启用模块</strong>
              ——你之前手动排过的导航和模块开关会被替换掉,且无法撤销。
              产品、文章、页面只新增草稿,不会动已有内容。
            </p>
            <p className="mt-1 text-text-soft">
              只想让 AI 出配色和栏目方案、不动现有配置的话,用「AI 建站向导」。
            </p>
          </div>
          {busy && (
            <div className="rounded-xl border border-border bg-surface-2 p-4 text-sm text-text-soft">
              <span className="mr-2 inline-block h-3 w-3 animate-spin rounded-full border-2 border-border border-t-brand align-middle" />
              生成中，约 10-20 秒，请耐心等待（正在调用 AI 模型）…
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">
              {error}
            </div>
          )}
          <Field label="业务描述" hint="如：主营外贸 OEM 纯棉卫衣与帆布包，支持小批量定制">
            <Textarea
              rows={4}
              value={businessDesc}
              disabled={busy}
              onChange={(e) => setBusinessDesc(e.target.value)}
              placeholder="描述你的业务、主营产品、目标客户…"
            />
          </Field>
          <div className="flex items-center gap-2 text-xs text-text-soft">
            <span>本次预计消耗</span>
            <AiRateHint feature="site_gen" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="生成产品数" hint="默认 3，最多 8">
              <Input
                type="number"
                min={0}
                max={8}
                value={productCount}
                disabled={busy}
                onChange={(e) =>
                  setProductCount(Math.min(8, Math.max(0, Number(e.target.value) || 0)))
                }
              />
            </Field>
            <Field label="生成文章数" hint="默认 2，最多 5">
              <Input
                type="number"
                min={0}
                max={5}
                value={postCount}
                disabled={busy}
                onChange={(e) =>
                  setPostCount(Math.min(5, Math.max(0, Number(e.target.value) || 0)))
                }
              />
            </Field>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ============================================================
// 行业模板选型向导:按业务选蓝图 → 实时预览(可换皮肤)→ 一键应用。
//   预览用 BlockPreview 渲染蓝图 landing 区块,套所选皮肤 tokens + variantFamily。
//   另提供「当前站换皮肤」快捷行(applySkin,不改文案)。
// ============================================================
type BpItem = { key: string; label: string; modules: string[]; defaultSkin: string; preview: BlockNode[] };
type SkinItem = {
  id: string;
  label: string;
  tokens: { primary: string; bg: string };
  layout: { navLayout: string; heroLayout: string; cardLayout: string };
  variantFamily: Record<string, string>;
};

function IndustryTemplateCard({ onApplied }: { onApplied: (msg: string) => void }) {
  const [blueprints, setBlueprints] = useState<BpItem[]>([]);
  const [skins, setSkins] = useState<SkinItem[]>([]);
  const [previewBp, setPreviewBp] = useState<BpItem | null>(null);
  const [previewSkin, setPreviewSkin] = useState<string>("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listBlueprints(), api.listSkins()])
      .then(([b, s]) => {
        setBlueprints(b);
        setSkins(s);
      })
      .catch(() => {});
  }, []);

  const skin = skins.find((s) => s.id === previewSkin);
  // 预览区块:套所选皮肤的 variantFamily(仅换 variant,不动文案)。
  const previewBlocks: BlockNode[] = (previewBp?.preview ?? []).map((b) =>
    skin?.variantFamily[b.type] ? { ...b, variant: skin.variantFamily[b.type] } : b,
  );
  const skinVars = skin
    ? (tokensToCssVars({
        primary: skin.tokens.primary,
        bg: skin.tokens.bg,
        navLayout: skin.layout.navLayout,
        heroLayout: skin.layout.heroLayout,
        cardLayout: skin.layout.cardLayout,
      }) as React.CSSProperties)
    : {};

  function openPreview(b: BpItem) {
    setPreviewBp(b);
    setPreviewSkin(b.defaultSkin);
    setErr(null);
  }

  async function applyBp() {
    if (!previewBp) return;
    setBusy("apply");
    setErr(null);
    try {
      const r = await api.applyBlueprint(previewBp.key);
      // 同时套用所选皮肤(若与默认不同)。
      if (previewSkin && previewSkin !== previewBp.defaultSkin) await api.applySkin(previewSkin);
      onApplied(`已应用「${previewBp.label}」,新建 ${r.pagesCreated} 个默认页`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "应用失败");
      setBusy(null);
    }
  }
  async function quickSkin(id: string, label: string) {
    setBusy("skin:" + id);
    setErr(null);
    try {
      await api.applySkin(id);
      onApplied(`已换皮肤「${label}」(版式已重排,文案未改)`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "换皮肤失败");
      setBusy(null);
    }
  }

  return (
    <Card inset className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-text">行业模板</h3>
        <p className="text-sm text-text-soft">
          按业务选蓝图 → 看预览、挑风格 → 一键应用(模块 + 导航 + 默认页草稿,不覆盖已有内容)。
        </p>
      </div>
      {err && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">{err}</p>}

      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-soft">你的业务是?</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {blueprints.map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={() => openPreview(b)}
              className="rounded-xl border border-border bg-surface p-3 text-left transition-colors hover:border-brand"
            >
              <p className="text-sm font-medium text-text">{b.label}</p>
              <p className="mt-1 text-[11px] text-text-soft">{b.modules.length} 个模块 · 皮肤 {b.defaultSkin}</p>
              <p className="mt-2 text-xs font-medium text-brand">预览并选用 →</p>
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-soft">当前站换皮肤(整站风格,文案不变)</p>
        <div className="flex flex-wrap gap-2">
          {skins.map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={!!busy}
              onClick={() => quickSkin(s.id, s.label)}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-text-soft transition-colors hover:border-brand hover:text-text disabled:opacity-50"
            >
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: s.tokens.primary }} />
              {busy === "skin:" + s.id ? "应用中…" : s.label}
            </button>
          ))}
        </div>
      </div>

      {/* 预览选型弹窗 */}
      <Modal
        open={!!previewBp}
        onClose={() => setPreviewBp(null)}
        size="full"
        title={previewBp ? `预览 · ${previewBp.label}` : ""}
        description="看着成品挑皮肤;应用后会按此设置模块/导航并创建默认页(草稿,不覆盖已有)。"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPreviewBp(null)}>
              取消
            </Button>
            <Button onClick={applyBp} loading={busy === "apply"}>
              应用此模板
            </Button>
          </>
        }
      >
        {previewBp && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-text-soft">皮肤:</span>
              {skins.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPreviewSkin(s.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                    previewSkin === s.id
                      ? "border-brand bg-brand/10 text-brand"
                      : "border-border bg-surface text-text-soft hover:text-text"
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.tokens.primary }} />
                  {s.label}
                </button>
              ))}
            </div>
            {/* 实时预览:套皮肤 tokens 的独立 skin-root,渲染蓝图 landing 区块 */}
            <div
              data-skin-root
              style={skinVars}
              className="overflow-auto rounded-xl border border-border bg-canvas"
            >
              <BlockPreview blocks={previewBlocks} selectedId={null} onSelect={() => {}} />
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
