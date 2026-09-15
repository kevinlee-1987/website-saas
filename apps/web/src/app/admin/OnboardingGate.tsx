"use client";
import { TemplateThumbnail } from "@/components/admin/blocks/TemplateThumbnail";

import { useEffect, useState } from "react";
import { Button } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { SiteDto } from "@/lib/api";

// 首登「选行业」引导:provisioning 建的默认站没有 activeThemeId(未套蓝图主题),
// 以此判断是否需要选模板。应用后展示结果与下一步，完整导航时重新读取 activeThemeId。
// 可「先逛逛后台」跳过(localStorage 记按站点 id),之后随时能在 设置→模板 里再选。

type Bp = Awaited<ReturnType<typeof api.listBlueprints>>[number];
type Sk = Awaited<ReturnType<typeof api.listSkins>>[number];

const skipKey = (siteId: string) => `sb-onboarding-skipped-${siteId}`;


export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const [site, setSite] = useState<SiteDto | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [blueprints, setBlueprints] = useState<Bp[]>([]);
  const [skins, setSkins] = useState<Sk[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  // 一句话业务描述。**可留空** —— 留空就只套蓝图(和以前一样),
  // 填了才额外跑文案本地化 + 首屏配图。
  // 做成选填而不是必填:开通引导上多一个必填框就会多一批人卡在这里,
  // 而这一步的价值是"锦上添花",不该变成上线门槛。
  const [bizDesc, setBizDesc] = useState("");
  const [showMore, setShowMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [finished, setFinished] = useState<{ pages: number; warnings: string[] } | null>(null);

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

    setErr(null);
  }

  async function start() {
    if (!picked) return;
    setBusy(true);
    setErr(null);
    try {
      const result = await api.applyBlueprint(picked);
      const warnings: string[] = [];
      if (bizDesc.trim()) {
        try {
          await api.enrichBlueprint({ blueprintKey: picked, businessDesc: bizDesc.trim() });
        } catch (e) {
          warnings.push(`模板已保留，但 AI 个性化未完成：${e instanceof Error ? e.message : '请稍后在 AI 建站向导中检查'}`);
        }
      }
      setFinished({ pages: result.pagesCreated, warnings });
      setBusy(false);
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

  if (finished) return <main className="mx-auto max-w-3xl space-y-6 px-6 py-12"><p className="text-sm text-brand">第一步已完成</p><h1 className="text-3xl font-semibold">网站草稿已准备好。</h1><p className="leading-8 text-text-soft">新建 {finished.pages} 个草稿页。同名已有页面保持原样，这一步没有发布内容。</p>{finished.warnings.map(warning=><p key={warning} role="alert" className="rounded-xl border border-amber-500/40 p-4 text-sm leading-7">{warning}</p>)}<p className="leading-8">下一步检查首页的文字、图片和联系方式。保存之后，还需要由你确认发布。</p><div className="flex flex-wrap gap-4"><a href="/admin/pages?guide=home" className="inline-flex min-h-12 items-center rounded-lg bg-brand px-5 text-brand-fg">检查首页草稿 →</a><a href="/admin/getting-started" className="inline-flex min-h-12 items-center px-5 text-brand">查看完整建站清单</a></div></main>;

  return (
    <div className="min-h-screen overflow-y-auto bg-canvas">
      <div className="mx-auto max-w-6xl px-6 py-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand">
          欢迎使用 Site Builder
        </p>
        <h1 className="mt-2 text-2xl font-bold text-text">选一套喜欢的行业网站</h1>
        <p className="mt-1 text-sm text-text-soft">
          推荐模板已配好内容、图片和样式。选好后换成自己的资料，不需要再选一次风格。
        </p>

        {err && (
          <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500">
            {err}
          </p>
        )}

        {/* 14 套蓝图,三列会拉得很长;两列/三列自适应更好扫。 */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {blueprints.filter(b => showMore || b.key.startsWith('showcase-') || !blueprints.some(x => x.key.startsWith('showcase-'))).map((b) => (
            <button
              key={b.key}
              type="button"
              disabled={busy}
              onClick={() => pick(b)}
              className={
                "rounded-2xl border p-4 text-left transition-colors " +
                (picked === b.key
                  ? "border-brand bg-brand/5"
                  : "border-border bg-surface hover:border-brand")
              }
            >
              <TemplateThumbnail blocks={b.preview} tokens={skins.find((item)=>item.id===b.defaultSkin)?.tokens ?? {}} /><p className="mt-4 text-base font-semibold text-text">{b.label}</p>
              {/* 说明文字来自接口(Blueprint.fit),不再本地写死 ——
                  写死的那份只覆盖最早 3 套,加了 11 套行业蓝图之后
                  选型器里 11 项会退化成"N 个模块",而这是客户唯一用来
                  判断"我该选哪个"的信息。 */}
              <p className="mt-1.5 text-xs leading-relaxed text-text-soft">
                {b.fit || `${b.modules.length} 个模块`}
              </p>
            </button>
          ))}
        </div>

        <button type="button" disabled={busy} onClick={() => setShowMore(!showMore)} className="mt-5 min-h-11 text-sm text-brand underline">{showMore ? '收起更多模板' : '更多模板：通用与其他行业'}</button>
        {picked && (
          <div className="mt-6">
            <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wide text-text-soft">
              一句话说说你做什么(选填)
            </label>
            {/* 选填,不是必填。开通引导上每多一个必填框就会多一批人卡住,
                而这一步的价值是锦上添花,不该变成上线门槛。
                填了的话:页面文案会按你的业务改写,首屏配图也会按业务生成;
                不填就跟以前一样只套蓝图。 */}
            <textarea
              value={bizDesc}
              onChange={(e) => setBizDesc(e.target.value)}
              rows={2}
              maxLength={400}
              placeholder="例:宁波的五金厂,做不锈钢紧固件和 CNC 车削件,按图纸生产"
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text outline-none transition-colors placeholder:text-text-soft/60 focus:border-brand"
            />
            <p className="mt-1.5 text-xs text-text-soft">
              填了的话,我们会把默认页面的文案改写成贴合你业务的版本,并生成一张首屏配图。
              留空也能直接开始,之后随时能在 AI 建站向导里补。
              个性化会使用 AI 额度；失败时会保留已创建的模板草稿并显示提示。
            </p>
          </div>
        )}

        <div className="mt-8 flex items-center gap-4">
          <Button onClick={start} loading={busy} disabled={!picked}>
            开始建站
          </Button>
          <button
            type="button"
            onClick={skip}
            disabled={busy}
            className="text-sm text-text-soft underline-offset-2 hover:text-text hover:underline"
          >
            先逛逛后台
          </button>
        </div>
      </div>
    </div>
  );
}
