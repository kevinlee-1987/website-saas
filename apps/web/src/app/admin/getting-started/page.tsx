"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, type PageDto, type SiteDto } from '@/lib/api';

export default function GettingStarted() {
  const [data,setData]=useState<{site:SiteDto;pages:PageDto[]}|null>(null);
  const [error,setError]=useState('');
  async function load() { setError('');try {const [site,pages]=await Promise.all([api.getSite(),api.getPages()]);setData({site,pages});}catch {setError('暂时无法读取进度，请重试。');} }
  useEffect(()=>{void load();},[]);
  const home=data?.pages.find(p=>p.slug==='home');
  const steps=[
    {title:'选择行业与样式',state:data?.site.activeThemeId?'已启用主题':'待选择',href:'/admin/site',action:'查看模板',desc:'先看完整预览，再应用行业模板。应用会保留同名旧页面，不会替换已有首页。'},
    {title:'创建网站草稿',state:home?'已有首页草稿':'待创建首页',href:home?'/admin/pages?guide=home':'/admin/ai-generate',action:home?'打开首页':'填写需求并生成',desc:'描述公司、产品与目标客户。AI 生成的是草稿，企业事实、产品参数和联系方式需要你确认。'},
    {title:'检查内容与图片',state:'需要你确认',href:'/admin/pages?guide=home',action:'检查首页',desc:'修改首页主标题，替换不合适的参考图，确认联系方式。请同时检查手机效果和导航指向的其他页面。'},
    {title:'发布给客户查看',state:home?.status==='PUBLISHED'?(home.hasUnpublishedChanges?'有修改待发布':'首页已发布'):'首页尚未发布',href:'/admin/pages?guide=publish',action:'检查并发布',desc:'先保存工作草稿，再进入发布检查。每个页面分别发布；首页发布不代表其他页面都已发布。'},
    {title:'绑定自己的域名',state:'可选，稍后完成',href:'/admin/domains',action:'配置域名',desc:'已有域名可以按步骤配置解析。域名和 HTTPS 生效后，再从域名管理页确认访问情况。'},
  ];
  return <main className="mx-auto max-w-4xl space-y-7 pb-10"><header><Link href="/admin" className="inline-flex min-h-11 items-center text-sm text-brand">← 返回我的网站</Link><h1 className="mt-4 text-3xl font-semibold">一步步，把网站准备好。</h1><p className="mt-4 text-base leading-8 text-text-soft">可以随时离开，之后从顶部“建站清单”继续。页面与发布状态会从当前账号的网站重新读取。</p></header>{error?<div role="alert" className="rounded-xl border border-border p-5">{error}<button onClick={load} className="ml-4 min-h-11 text-brand underline">重试</button></div>:!data?<p role="status">正在读取网站进度…</p>:<ol className="divide-y divide-border rounded-xl border border-border bg-surface">{steps.map((step,i)=><li key={step.title} className="flex gap-5 p-6 sm:p-8"><span className="pt-1 text-sm text-text-soft">0{i+1}</span><div className="flex-1"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{step.title}</h2><span className="text-sm text-text-soft">{step.state}</span></div><p className="mt-3 text-sm leading-7 text-text-soft">{step.desc}</p><Link href={step.href} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand">{step.action} →</Link></div></li>)}</ol>}<aside className="rounded-xl bg-surface-2 p-6 text-sm leading-7"><h2 className="font-medium">遇到问题也不用从头来</h2><p className="mt-2 text-text-soft">生成失败先查看原任务；编辑后先保存；修改已发布内容后需要重新发布。AI 需求和方案目前只在当前浏览器保留 7 天，换设备不会恢复尚未生成的输入。</p><Link href="/help" className="mt-3 inline-flex min-h-11 items-center text-brand underline">使用帮助与人工支持</Link></aside></main>;
}
