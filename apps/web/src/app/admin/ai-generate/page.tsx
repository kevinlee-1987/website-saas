"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, Button, Field, Input, Textarea, Select } from "@site-builder/ui";
import { api, USE_MOCK } from "@/lib/api";
import { useSiteGenerationTask } from "@/components/admin/useSiteGenerationTask";
import { ShowcaseBriefImport } from "@/components/showcase/ShowcaseBriefImport";
import type {
  AiSiteBriefDto,
  AiSiteProposal,
  AiGenerateSiteResult,
} from "@/lib/api";
import { InsufficientCreditsError } from "@/lib/api";
import { PageHeader } from "@/components/admin/PageHeader";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { AiRateHint } from "@/components/admin/AiRateHint";
import { AI_INSUFFICIENT_MSG, aiErrorMessage, notifyAiCreditsChanged } from "@/lib/ai-credits";

// 向导式整站生成 (ADMIN+): 三步
//   Step1 理解需求  -> siteBrief    (业务描述 -> 可编辑摘要 + 澄清问题)
//   Step2 选风格方案 -> siteProposals (2-3 套方案卡片, 单选)
//   Step3 设数量生成 -> siteApply    (产品/文章数 -> 落地建主题/草稿)
// 每步消耗 site_gen 额度; 402 -> 引导去 /admin/ai-credits。
const PRODUCT_MAX = 8;
const POST_MAX = 5;

export default function AiGeneratePage() {
  const { user, tenantSlug, ready } = useAuth();
  return (
    <RoleGate minRoles={["OWNER", "ADMIN"]}>
      {ready && user && tenantSlug && <AiGenerateWizard key={`${user.id}:${tenantSlug}`} storageKey={`sb.site-wizard.v1:${user.id}:${tenantSlug}`} />}
    </RoleGate>
  );
}

type Step = 1 | 2 | 3;

function AiGenerateWizard({ storageKey }: { storageKey: string }) {
  const router = useRouter();
  const { toast, flash } = useToast();

  const [step, setStep] = useState<Step>(1);
  const [insufficient, setInsufficient] = useState(false);

  // Step1
  const [businessDesc, setBusinessDesc] = useState("");
  const [lang, setLang] = useState("en"); // 新内容默认英文(AI 生成语言)
  const [mockBriefBusy, setBriefBusy] = useState(false);
  const [brief, setBrief] = useState<AiSiteBriefDto | null>(null);
  const [briefText, setBriefText] = useState(""); // 可编辑摘要
  const [answers, setAnswers] = useState("");

  // Step2
  const [mockPropBusy, setPropBusy] = useState(false);
  const [proposals, setProposals] = useState<AiSiteProposal[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Step3
  const [productCount, setProductCount] = useState(3);
  const [postCount, setPostCount] = useState(2);
  const [mockApplyBusy, setApplyBusy] = useState(false);
  const [result, setResult] = useState<AiGenerateSiteResult | null>(null);
  const task = useSiteGenerationTask(`${storageKey}:task`, (completedStep, value) => {
    if (completedStep === "brief") {
      const b = value as AiSiteBriefDto;
      setBrief(b); setBriefText(b.brief); setStep(1);
    } else if (completedStep === "proposals") {
      const list = (value as { proposals: AiSiteProposal[] }).proposals;
      setProposals(list); setSelectedId(list[0]?.id ?? null); setStep(2);
    } else { setResult(value as AiGenerateSiteResult); setStep(3); router.refresh(); }
    notifyAiCreditsChanged();
  });
  const briefBusy = mockBriefBusy || task.pendingStep === "brief";
  const propBusy = mockPropBusy || task.pendingStep === "proposals";
  const applyBusy = mockApplyBusy || task.pendingStep === "apply";

  const [restored, setRestored] = useState(false);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const requestBusy = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const d = JSON.parse(raw);
        if (d.version === 1 && Date.now() - d.savedAt < 7 * 86400000) {
          if (typeof d.businessDesc === "string") setBusinessDesc(d.businessDesc);
          if (d.lang === "zh" || d.lang === "en") setLang(d.lang);
          if (d.brief && typeof d.brief.brief === "string" && Array.isArray(d.brief.questions)) setBrief(d.brief);
          if (typeof d.briefText === "string") setBriefText(d.briefText);
          if (typeof d.answers === "string") setAnswers(d.answers);
          const validProposals = Array.isArray(d.proposals) && d.proposals.every((p: AiSiteProposal) => p && typeof p.id === "string" && Array.isArray(p.structure));
          if (validProposals) { setProposals(d.proposals); setSelectedId(typeof d.selectedId === "string" ? d.selectedId : null); if ([1, 2, 3].includes(d.step)) setStep(d.step); }
          if (Number.isInteger(d.productCount)) setProductCount(Math.max(0, Math.min(PRODUCT_MAX, d.productCount)));
          if (Number.isInteger(d.postCount)) setPostCount(Math.max(0, Math.min(POST_MAX, d.postCount)));
          if (d.result && typeof d.result.summary === "string") setResult(d.result);
        }
      }
    } catch { setStorageUnavailable(true); }
    setRestored(true);
  }, [storageKey]);
  useEffect(() => {
    if (!restored) return;
    try { localStorage.setItem(storageKey, JSON.stringify({ version: 1, savedAt: Date.now(), step, businessDesc, lang, brief, briefText, answers, proposals, selectedId, productCount, postCount, result })); }
    catch { setStorageUnavailable(true); }
  }, [restored, storageKey, step, businessDesc, lang, brief, briefText, answers, proposals, selectedId, productCount, postCount, result]);

  const selected = proposals.find((p) => p.id === selectedId) ?? null;

  function handleAiError(e: unknown) {
    if (e instanceof InsufficientCreditsError) {
      setInsufficient(true);
    } else {
      flash(aiErrorMessage(e), "err");
    }
  }

  // ---- Step1: 理解需求 ----
  async function runBrief() {
    const desc = businessDesc.trim();
    if (!desc) {
      flash("请先填写业务描述", "err");
      return;
    }
    if (!USE_MOCK) { task.start("brief", { businessDesc: desc, lang }); return; }
    if (requestBusy.current) return;
    requestBusy.current = true;
    setBriefBusy(true);
    setInsufficient(false);
    try {
      const b = await api.siteBrief({ businessDesc: desc, lang });
      setBrief(b);
      setBriefText(b.brief);
      notifyAiCreditsChanged();
    } catch (e) {
      handleAiError(e);
    } finally {
      requestBusy.current = false;
      setBriefBusy(false);
    }
  }

  // ---- Step2: 生成方案 ----
  async function runProposals() {
    if (!USE_MOCK) { task.start("proposals", { businessDesc: businessDesc.trim(), brief: briefText.trim() || undefined, answers: answers.trim() || undefined, lang, count: 3 }); return; }
    if (requestBusy.current) return;
    requestBusy.current = true;
    setPropBusy(true);
    setInsufficient(false);
    try {
      const { proposals: list } = await api.siteProposals({
        businessDesc: businessDesc.trim(),
        brief: briefText.trim() || undefined,
        answers: answers.trim() || undefined,
        lang,
        count: 3,
      });
      setProposals(list);
      setSelectedId(list[0]?.id ?? null);
      notifyAiCreditsChanged();
      setStep(2);
    } catch (e) {
      handleAiError(e);
    } finally {
      requestBusy.current = false;
      setPropBusy(false);
    }
  }

  // ---- Step3: 落地生成 ----
  async function runApply() {
    if (!selected) {
      flash("请先选择一套方案", "err");
      return;
    }
    if (!USE_MOCK) { task.start("apply", { proposal: selected, businessDesc: businessDesc.trim(), brief: briefText.trim() || undefined, productCount, postCount, lang }); return; }
    if (requestBusy.current) return;
    requestBusy.current = true;
    setApplyBusy(true);
    setInsufficient(false);
    try {
      const res = await api.siteApply({
        proposal: selected,
        businessDesc: businessDesc.trim(),
        brief: briefText.trim() || undefined,
        productCount,
        postCount,
        lang,
      });
      setResult(res);
      notifyAiCreditsChanged();
      // 落地改了 server-rendered 的产品/文章/主题 -> 刷新其它页缓存。
      router.refresh();
    } catch (e) {
      handleAiError(e);
    } finally {
      requestBusy.current = false;
      setApplyBusy(false);
    }
  }

  function restart() {
    setStep(1);
    setBrief(null);
    setBriefText("");
    setAnswers("");
    setProposals([]);
    setSelectedId(null);
    setProductCount(3);
    setPostCount(2);
    setResult(null);
    setInsufficient(false);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="AI 整站生成向导"
        subtitle="三步走：理解需求 → 选风格方案 → 设定数量并生成内容草稿（不会自动发布）。"
        actions={<AiRateHint feature="site_gen" />}
      />

      <p className="text-xs text-text-soft" role="status">{storageUnavailable ? "浏览器无法保存恢复记录，请勿刷新或关闭此页。" : "需求和方案会在当前浏览器保留 7 天，按账号和站点分别保存。"}</p>
      {step === 1 && <ShowcaseBriefImport disabled={!restored || briefBusy || propBusy || applyBusy} onAdopt={text => setBusinessDesc(current => current.trim() ? `${current}\n\n参考方向：${text}` : text)} />}
      <StepIndicator step={step} />
      {task.busy && <p role="status" className="text-sm text-text-soft">{task.status === "RUNNING" ? "正在生成" : "任务已排队"}，可离开后回来继续查看，请勿重复提交。</p>}
      {task.error && <Card inset className="space-y-2 border-red-500/40"><p role="alert" className="text-sm">{task.error}</p>{task.busy && <Button size="sm" onClick={task.resume}>继续查询原任务</Button>}</Card>}

      {insufficient && (
        <Card inset className="space-y-3 border-red-500/40">
          <p className="text-sm font-medium text-red-500 dark:text-red-400">⚠ {AI_INSUFFICIENT_MSG}</p>
          <div>
            <Link href="/admin/ai-credits">
              <Button size="sm" variant="secondary">
                去 AI 额度页充值
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {/* ===== Step 1: 理解需求 ===== */}
      {step === 1 && (
        <Card inset className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-text">第 1 步 · 理解需求</h3>
            <span className="inline-flex items-center gap-1 text-[11px] text-text-soft">
              本步消耗 <AiRateHint feature="site_gen" />
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <Field label="业务描述" hint="如：主营外贸 OEM 纯棉卫衣与帆布包，支持小批量定制">
              <Textarea
                rows={4}
                value={businessDesc}
                disabled={briefBusy}
                onChange={(e) => setBusinessDesc(e.target.value)}
                placeholder="描述你的业务、主营产品、目标客户…"
              />
            </Field>
            <Field label="语言">
              <Select value={lang} disabled={briefBusy} onChange={(e) => setLang(e.target.value)}>
                <option value="en">English</option>
                <option value="zh">中文</option>
              </Select>
            </Field>
          </div>

          <div className="flex justify-end">
            <Button loading={briefBusy} onClick={runBrief} disabled={!businessDesc.trim()}>
              {brief ? "重新理解" : "理解需求"}
            </Button>
          </div>

          {brief && (
            <div className="space-y-4 border-t border-border pt-4">
              <Field label="AI 对业务的理解（可编辑后带入下一步）">
                <Textarea
                  rows={4}
                  value={briefText}
                  onChange={(e) => setBriefText(e.target.value)}
                />
              </Field>

              {brief.suggestedName && (
                <p className="text-xs text-text-soft">
                  建议站点/品牌名：
                  <span className="font-medium text-text">{brief.suggestedName}</span>
                </p>
              )}

              {brief.questions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-text">澄清问题（可选回答，帮助生成更贴合的方案）</p>
                  <ul className="space-y-1.5">
                    {brief.questions.map((q, i) => (
                      <li
                        key={i}
                        className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text-soft"
                      >
                        {q}
                      </li>
                    ))}
                  </ul>
                  <Field label="你的回答（可选，自由填写）">
                    <Textarea
                      rows={3}
                      value={answers}
                      onChange={(e) => setAnswers(e.target.value)}
                      placeholder="可逐条回答上面的问题，或补充任何想强调的信息…"
                    />
                  </Field>
                </div>
              )}

              <div className="flex justify-end border-t border-border pt-3">
                <Button loading={propBusy} onClick={runProposals}>
                  下一步：生成方案
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* ===== Step 2: 选风格方案 ===== */}
      {step === 2 && (
        <Card inset className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-text">第 2 步 · 选风格方案</h3>
            <span className="text-[11px] text-text-soft">单选一套，下一步用于落地生成</span>
          </div>

          {proposals.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-text-soft">
              暂无方案。
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {proposals.map((p) => (
                <ProposalCard
                  key={p.id}
                  proposal={p}
                  selected={p.id === selectedId}
                  onSelect={() => setSelectedId(p.id)}
                />
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
            <Button variant="ghost" onClick={() => setStep(1)} disabled={applyBusy}>
              上一步
            </Button>
            <Button onClick={() => setStep(3)} disabled={!selected}>
              下一步：设定数量
            </Button>
          </div>
        </Card>
      )}

      {/* ===== Step 3: 设数量并生成 ===== */}
      {step === 3 && (
        <Card inset className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-text">第 3 步 · 设定数量并生成</h3>
            <span className="inline-flex items-center gap-1 text-[11px] text-text-soft">
              本步消耗 <AiRateHint feature="site_gen" />
            </span>
          </div>

          {selected && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5">
              <ColorSwatch primary={selected.theme.primary} bg={selected.theme.bg} />
              <div className="min-w-0">
                <p className="text-sm font-medium text-text">已选方案：{selected.name}</p>
                <p className="truncate text-xs text-text-soft">{selected.style}</p>
              </div>
            </div>
          )}

          {result ? (
            <ResultPanel result={result} onRestart={restart} router={router} flash={flash} />
          ) : (
            <>
              {applyBusy && (
                <div className="rounded-xl border border-border bg-surface-2 p-4 text-sm text-text-soft">
                  <span className="mr-2 inline-block h-3 w-3 animate-spin rounded-full border-2 border-border border-t-brand align-middle" />
                  正在生成网站内容，耗时取决于内容数量和模型响应，请勿重复提交…
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="生成产品数" hint={`默认 3，最多 ${PRODUCT_MAX}`}>
                  <Input
                    type="number"
                    min={0}
                    max={PRODUCT_MAX}
                    value={productCount}
                    disabled={applyBusy}
                    onChange={(e) =>
                      setProductCount(Math.min(PRODUCT_MAX, Math.max(0, Number(e.target.value) || 0)))
                    }
                  />
                </Field>
                <Field label="生成文章数" hint={`默认 2，最多 ${POST_MAX}`}>
                  <Input
                    type="number"
                    min={0}
                    max={POST_MAX}
                    value={postCount}
                    disabled={applyBusy}
                    onChange={(e) =>
                      setPostCount(Math.min(POST_MAX, Math.max(0, Number(e.target.value) || 0)))
                    }
                  />
                </Field>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                <Button variant="ghost" onClick={() => setStep(2)} disabled={applyBusy}>
                  上一步
                </Button>
                <Button loading={applyBusy} onClick={runApply} disabled={!selected}>
                  生成网站
                </Button>
              </div>
            </>
          )}
        </Card>
      )}

      <Toast toast={toast} />
    </div>
  );
}

// 步骤进度指示 1-2-3。
function StepIndicator({ step }: { step: Step }) {
  const steps: { n: Step; label: string }[] = [
    { n: 1, label: "理解需求" },
    { n: 2, label: "选风格方案" },
    { n: 3, label: "设定数量生成" },
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      {steps.map((s, i) => {
        const active = s.n === step;
        const done = s.n < step;
        return (
          <div key={s.n} className="flex flex-1 items-center gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={
                  "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold " +
                  (active
                    ? "bg-brand text-white"
                    : done
                      ? "bg-brand/15 text-brand"
                      : "bg-surface-2 text-text-soft")
                }
              >
                {done ? "✓" : s.n}
              </span>
              <span
                className={
                  "text-xs " + (active ? "font-medium text-text" : "text-text-soft")
                }
              >
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <span className="h-px flex-1 bg-border" aria-hidden />
            )}
          </div>
        );
      })}
    </div>
  );
}

// 主色/背景色块。
function ColorSwatch({ primary, bg }: { primary: string; bg: string }) {
  return (
    <div className="flex shrink-0 overflow-hidden rounded-lg border border-border">
      <span className="h-9 w-6" style={{ backgroundColor: primary }} title={`主色 ${primary}`} />
      <span className="h-9 w-6" style={{ backgroundColor: bg }} title={`背景 ${bg}`} />
    </div>
  );
}

// 把设计 token 翻成人话。用户不需要知道 heroLayout=fullbleed,
// 他需要知道"首屏是整幅大图压字"。
const NAV_LABEL: Record<string, string> = { left: "导航靠左", center: "导航居中", split: "导航靠右" };
const HERO_LABEL: Record<string, string> = {
  centered: "居中首屏",
  split: "左文右图",
  fullbleed: "整幅大图压字",
  minimal: "极简左对齐",
  card: "玻璃卡片",
};
const CARD_LABEL: Record<string, string> = { soft: "柔和阴影", bordered: "描边扁平", sharp: "直角编辑感" };
const FONT_LABEL: Record<string, string> = {
  jakarta: "Jakarta",
  inter: "Inter",
  sora: "Sora",
  poppins: "Poppins",
  playfair: "Playfair 衬线",
  lora: "Lora 衬线",
  archivo: "Archivo 超粗",
};
const SPACING_LABEL: Record<string, string> = { tight: "紧凑", cozy: "适中", roomy: "宽松" };
// 区块编排风格。它决定各类区块用哪种排版(首屏/特性/流程/CTA 一起定),
// 是三套方案"整体感"的来源,值得单独占一个位置而不是混在 chips 里。
const FAMILY_LABEL: Record<string, string> = {
  "pro-blue": "商务稳健",
  "mono-ink": "极简编辑",
  "corp-calm": "官网沉稳",
  "warm-trust": "暖色亲和",
  "tech-dark": "科技深色",
  "bold-studio": "大胆个性",
};

function DesignSummary({
  theme,
  variantFamily,
}: {
  theme: AiSiteProposal["theme"];
  variantFamily?: string;
}) {
  const chips = [
    theme.heroLayout ? HERO_LABEL[theme.heroLayout] : null,
    theme.navLayout ? NAV_LABEL[theme.navLayout] : null,
    theme.cardLayout ? CARD_LABEL[theme.cardLayout] : null,
    theme.fontHead ? FONT_LABEL[theme.fontHead] : null,
    theme.spacing ? SPACING_LABEL[theme.spacing] : null,
    typeof theme.radius === "number" ? `圆角 ${theme.radius}px` : null,
  ].filter((c): c is string => !!c);
  const family = variantFamily ? FAMILY_LABEL[variantFamily] : null;
  if (chips.length === 0 && !family) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {family && (
        <span className="rounded-full border border-brand/30 bg-brand/10 px-2 py-0.5 text-[10px] font-medium text-brand">
          {family}
        </span>
      )}
      {chips.map((c) => (
        <span
          key={c}
          className="rounded-full border border-border bg-canvas px-2 py-0.5 text-[10px] text-text-soft"
        >
          {c}
        </span>
      ))}
    </div>
  );
}

function ProposalCard({
  proposal,
  selected,
  onSelect,
}: {
  proposal: AiSiteProposal;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={
        "flex flex-col gap-3 rounded-xl border p-4 text-left transition-colors " +
        (selected ? "border-brand bg-brand/8" : "border-border bg-surface-2 hover:border-brand/50")
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-text">{proposal.name}</p>
          <p className="truncate text-[11px] text-text-soft">{proposal.style}</p>
        </div>
        <span
          className={
            "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] " +
            (selected ? "border-brand bg-brand text-white" : "border-border text-transparent")
          }
        >
          ✓
        </span>
      </div>

      <ColorSwatch primary={proposal.theme.primary} bg={proposal.theme.bg} />

      {/* 版式摘要。方案卡片原来只有名字 + 两个色块 + 一段描述,
          而三套方案的版式(导航/首屏/卡片/字体)现在真的不一样了 ——
          不摆出来的话,用户看到的还是"三张长得差不多的卡片",
          等于让人闭着眼选。 */}
      <DesignSummary theme={proposal.theme} variantFamily={proposal.variantFamily} />

      <p className="text-xs text-text-soft">{proposal.description}</p>

      <div className="rounded-lg border border-border bg-canvas px-2.5 py-2">
        <p className="text-[10px] uppercase tracking-wide text-text-soft">首页主标题</p>
        <p className="mt-0.5 text-sm font-medium text-text">{proposal.sampleHeadline}</p>
      </div>

      <div>
        <p className="mb-1 text-[10px] uppercase tracking-wide text-text-soft">栏目大纲</p>
        <ul className="space-y-0.5">
          {proposal.structure.map((s, i) => (
            <li key={i} className="flex items-center gap-1.5 text-xs text-text-soft">
              <span className="h-1 w-1 shrink-0 rounded-full bg-brand/60" />
              {s}
            </li>
          ))}
        </ul>
      </div>
    </button>
  );
}

function ResultPanel({
  result,
  onRestart,
  router,
  flash,
}: {
  result: AiGenerateSiteResult;
  onRestart: () => void;
  router: ReturnType<typeof useRouter>;
  flash: (msg: string, tone?: "ok" | "err") => void;
}) {
  // 主题**不会**自动生效,这是有意的:激活主题会立刻改掉线上站点的样子,
  // 而向导产出的其它东西(产品/文章/页面)全是草稿。对一个已经在运营的站,
  // 背着老板把配色换掉是不能接受的。
  //
  // 但"建了个主题然后什么也没发生"同样不能接受 —— 完成页只写"1 个主题"、
  // 按钮写"去站点 & 主题",老板多半以为配色已经应用了,回头看站点没变化只会以为功能坏了。
  // 所以这里明说"还没生效",并给一个一键应用。
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(false);

  async function applyTheme() {
    if (!result.themeId || applying || applied) return;
    setApplying(true);
    try {
      await api.updateSite({ activeThemeId: result.themeId });
      setApplied(true);
      flash("配色已应用到站点", "ok");
    } catch (e) {
      flash(aiErrorMessage(e), "err");
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="space-y-4 border-t border-border pt-4">
      <div className="rounded-xl border border-brand/30 bg-brand/10 p-4 text-sm text-text">
        <p className="font-medium">{(result as AiGenerateSiteResult & { status?: string }).status === "partial" ? "部分内容已生成，请检查未完成项" : "生成完成"}</p>
        <p className="mt-1 text-text-soft">{result.summary}</p>
        {(result as AiGenerateSiteResult & { warnings?: string[] }).warnings?.map((warning, i) => <p key={i} role="alert" className="mt-2 text-sm">{warning}</p>)}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
        <div className="rounded-xl border border-border bg-surface-2 p-4 text-center">
          <p className="text-2xl font-semibold text-text">{result.themeId ? "1" : "—"}</p>
          <p className="text-xs text-text-soft">主题</p>
        </div>
      </div>

      {result.themeId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 p-4">
          <div>
            <p className="text-sm font-medium text-text">
              {applied ? "配色已应用到站点" : "这套配色还没生效"}
            </p>
            <p className="mt-0.5 text-xs text-text-soft">
              {applied
                ? "站点已切换到新主题,可在「站点 & 主题」里随时换回。"
                : "主题已建好但未启用 —— 应用后会立刻改变线上站点的样子,所以留给你决定。"}
            </p>
          </div>
          <Button size="sm" onClick={applyTheme} disabled={applying || applied}>
            {applied ? "已应用" : applying ? "应用中…" : "应用这套配色"}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => router.push("/admin/pages?guide=home")}>下一步：检查首页草稿</Button>
        <Button variant="secondary" size="sm" onClick={() => router.push("/admin/products")}>
          去产品页查看
        </Button>
        <Button variant="secondary" size="sm" onClick={() => router.push("/admin/posts")}>
          去文章页查看
        </Button>
        <Button variant="secondary" size="sm" onClick={() => router.push("/admin/pages")}>
          去页面查看
        </Button>
        <Button variant="secondary" size="sm" onClick={() => router.push("/admin/site")}>
          去站点 & 主题
        </Button>
      </div>
      <div className="flex justify-end border-t border-border pt-3">
        <Button size="sm" variant="ghost" onClick={onRestart}>
          再生成一个
        </Button>
      </div>
    </div>
  );
}
