"use client";

import { useEffect, useState } from "react";
import { Button } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { SiteDto } from "@/lib/api";

// 首登「选行业」引导:provisioning 建的默认站没有 activeThemeId(未套蓝图主题),
// 以此判断"尚未完成建站"。选业务 → applyBlueprint(+可选皮肤) → reload,activeThemeId 落定后不再出现。
// 可「先逛逛后台」跳过(localStorage 记按站点 id),之后随时能在 设置→模板 里再选。

type Bp = Awaited<ReturnType<typeof api.listBlueprints>>[number];
type Sk = Awaited<ReturnType<typeof api.listSkins>>[number];

const skipKey = (siteId: string) => `sb-onboarding-skipped-${siteId}`;

// 业务一句话简介(key 命中则用,否则回退模块数)。
const BIZ_DESC: Record<string, string> = {
  "b2b-classic": "外贸 / 制造 / 批发:产品展示 + 询价 + 阶梯价 + 客户分组",
  "blog-editorial": "博客 / 内容 / 作品集:文章 + 作品集 + 自定义页",
  "corp-clean": "企业官网 / 咨询 / 服务:服务介绍 + 案例 + 自定义页",
};

export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const [site, setSite] = useState<SiteDto | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [blueprints, setBlueprints] = useState<Bp[]>([]);
  const [skins, setSkins] = useState<Sk[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [skin, setSkin] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .getSite()
      .then((s) => {
        if (!alive) return;
        setSite(s);
        try {
          if (s && localStorage.getItem(skipKey(s.id))) setDismissed(true);
        } catch {
          /* localStorage 不可用时不阻断 */
        }
      })
      .catch(() => {
        /* 无站点/出错 → 不拦截,放行后台 */
      })
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const needs = loaded && !!site && !site.activeThemeId && !dismissed;

  // 仅在需要引导时才拉蓝图/皮肤(避免给已建站用户多发请求)。
  useEffect(() => {
    if (!needs || blueprints.length) return;
    Promise.all([api.listBlueprints(), api.listSkins()])
      .then(([bps, sks]) => {
        setBlueprints(bps);
        setSkins(sks);
      })
      .catch(() => setErr("加载行业模板失败,请刷新重试"));
  }, [needs, blueprints.length]);

  function pick(b: Bp) {
    setPicked(b.key);
    setSkin(b.defaultSkin);
    setErr(null);
  }

  async function start() {
    if (!picked) return;
    setBusy(true);
    setErr(null);
    try {
      const bp = blueprints.find((b) => b.key === picked);
      await api.applyBlueprint(picked);
      // 选了与默认不同的皮肤才叠加换肤(仅 token+变体,不动文案)。
      if (skin && bp && skin !== bp.defaultSkin) await api.applySkin(skin);
      location.reload(); // activeThemeId 已落定 → 门不再拦,进入后台
    } catch (e) {
      setErr(e instanceof Error ? e.message : "建站失败,请重试");
      setBusy(false);
    }
  }

  function skip() {
    try {
      if (site) localStorage.setItem(skipKey(site.id), "1");
    } catch {
      /* ignore */
    }
    setDismissed(true);
  }

  if (!loaded) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-brand" />
      </div>
    );
  }
  if (!needs) return <>{children}</>;

  return (
    <div className="min-h-screen overflow-y-auto bg-canvas">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand">
          欢迎使用 Site Builder
        </p>
        <h1 className="mt-2 text-2xl font-bold text-text">先选择你的业务类型</h1>
        <p className="mt-1 text-sm text-text-soft">
          按业务对号入座,我们会自动开通对应模块、导航,并生成一套成熟版式的默认页(草稿,可随时改)。
        </p>

        {err && (
          <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500">
            {err}
          </p>
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {blueprints.map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={() => pick(b)}
              className={
                "rounded-2xl border p-4 text-left transition-colors " +
                (picked === b.key
                  ? "border-brand bg-brand/5"
                  : "border-border bg-surface hover:border-brand")
              }
            >
              <p className="text-sm font-semibold text-text">{b.label}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-text-soft">
                {BIZ_DESC[b.key] ?? `${b.modules.length} 个模块`}
              </p>
            </button>
          ))}
        </div>

        {picked && skins.length > 0 && (
          <div className="mt-6">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-soft">
              挑个风格(可稍后在 设置 → 模板 里换)
            </p>
            <div className="flex flex-wrap gap-2">
              {skins.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSkin(s.id)}
                  className={
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors " +
                    (skin === s.id
                      ? "border-brand bg-brand/10 text-brand"
                      : "border-border bg-surface text-text-soft hover:text-text")
                  }
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: s.tokens.primary }}
                  />
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-8 flex items-center gap-4">
          <Button onClick={start} loading={busy} disabled={!picked}>
            开始建站
          </Button>
          <button
            type="button"
            onClick={skip}
            className="text-sm text-text-soft underline-offset-2 hover:text-text hover:underline"
          >
            先逛逛后台
          </button>
        </div>
      </div>
    </div>
  );
}
