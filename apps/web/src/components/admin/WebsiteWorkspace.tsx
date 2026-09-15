"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, type PageDto, type SiteDto } from '@/lib/api';
import { AutopilotCard } from './AutopilotCard';
import { WeeklyDigest } from './WeeklyDigest';

export function WebsiteWorkspace() {
  const [site,setSite]=useState<SiteDto|null>(null);
  const [pages,setPages]=useState<PageDto[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  async function load() {
    setLoading(true);setError('');
    try { const [s,p]=await Promise.all([api.getSite(),api.getPages()]);setSite(s);setPages(p); }
    catch { setError('暂时无法读取网站进度，请重试。'); }
    finally { setLoading(false); }
  }
  useEffect(()=>{void load();},[]);
  const published=pages.filter(p=>p.status==='PUBLISHED');
  const hasHome=published.some(p=>p.slug==='home');
  const hasChanges=pages.some(p=>p.hasUnpublishedChanges);
  const next=!site?.activeThemeId?{label:'选择行业与样式',href:'/admin/site',desc:'先看网站效果，再选适合你业务的方向。'}:pages.length===0?{label:'开始生成网站草稿',href:'/admin/ai-generate',desc:'告诉 AI 你的业务，生成可以继续修改的网站内容。'}:!hasHome?{label:'检查首页草稿并发布',href:'/admin/pages?guide=home',desc:'打开首页，核对文字、图片和联系方式，确认后再发布。'}:hasChanges?{label:'检查待发布修改',href:'/admin/pages',desc:'已有修改尚未发布，访客仍看到上一次发布的内容。'}:{label:'继续更新网站内容',href:'/admin/pages',desc:'更新产品、案例或公司介绍，让客户看到最新信息。'};
  return <div className="mx-auto max-w-6xl space-y-8 pb-10">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-text-soft">我的网站</p><h1 className="mt-2 text-2xl font-semibold leading-snug">{site?.name||'从这里，开始你的网站'}</h1></div><Link href="/admin/getting-started" className="inline-flex min-h-11 items-center text-sm text-text-soft underline underline-offset-4">第一次建站？查看帮助</Link></header>
    {error?<div role="alert" className="rounded-xl border border-red-400/40 p-6"><p>{error}</p><button onClick={load} className="mt-3 min-h-11 text-brand underline">重新加载</button></div>:loading?<p role="status" className="rounded-xl border border-border p-8 text-text-soft">正在读取你的网站进度…</p>:<>
      <section className="grid overflow-hidden rounded-2xl border border-border bg-surface md:grid-cols-[1.15fr_0.85fr]">
        <div className="p-7 sm:p-10"><span className={`inline-block rounded-full px-3 py-1 text-xs ${hasHome?'bg-emerald-500/10 text-emerald-600':'bg-brand/10 text-brand'}`}>{hasHome?'首页已发布':'建站进行中'}</span><h2 className="mt-6 text-2xl font-semibold leading-snug">{hasHome?'让你的网站保持更新。':'下一步，让网站变成你的。'}</h2><p className="mt-4 max-w-lg text-base leading-8 text-text-soft">{next.desc}</p><Link href={next.href} className="mt-7 inline-flex min-h-12 items-center gap-6 rounded-lg bg-brand px-6 font-medium text-brand-fg">{next.label}<span aria-hidden>→</span></Link><p className="mt-5 text-sm leading-7 text-text-soft">保存内容只更新草稿，发布后客户才能看到。主题和导航设置保存后立即生效。</p></div>
        <div className="flex flex-col justify-center border-t border-border bg-surface-2 p-7 sm:p-10 md:border-l md:border-t-0"><p className="text-sm font-medium">内容状态</p><dl className="mt-5 divide-y divide-border">{[['已有页面',`${pages.length} 页`],['已发布页面',`${published.length} 页`],['尚未发布的修改',hasChanges?'有，等待你确认':'暂无']].map(([k,v])=><div key={k} className="flex justify-between gap-4 py-4 text-sm"><dt className="text-text-soft">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl><Link href="/admin/site" className="mt-5 inline-flex min-h-11 items-center text-sm text-brand underline underline-offset-4">查看当前网站与外观 →</Link></div>
      </section>
      <section aria-label="建站操作" className="grid gap-6 sm:grid-cols-3">{[['01','选行业与样式','浏览完整预览，选一个合适的起点。','/admin/site'],['02','修改页面内容','替换示例图，填写你的产品和联系信息。','/admin/pages'],['03','检查并发布','核对首页草稿，再将内容发布给访客。','/admin/pages']].map(([n,title,desc,href])=><Link key={n} href={href} className="rounded-xl border border-border p-6 transition-colors hover:bg-surface"><span className="text-sm text-text-soft">{n}</span><h2 className="mt-4 text-lg font-medium">{title} <span aria-hidden className="float-right">↗</span></h2><p className="mt-3 text-sm leading-7 text-text-soft">{desc}</p></Link>)}</section>
      {hasHome?<><div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-8"><h2 className="text-lg font-semibold">网站发布之后</h2><Link href="/admin/domains" className="min-h-11 py-3 text-sm text-brand">配置自己的域名（可选） →</Link></div><AutopilotCard/><WeeklyDigest/></>:<div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-surface-2 px-6 py-5 text-sm"><p className="text-text-soft">先完成网站。发布之后，再了解域名、访问数据与内容运营。</p><Link href="/showcase" className="min-h-11 py-3 text-brand">看看行业案例 ↗</Link></div>}
    </>}
  </div>;
}
