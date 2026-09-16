"use client";
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { INDUSTRIES, STYLE_NAMES, demoHref, type IndustryDemo, type ShowcaseStyle } from '@/lib/showcase/catalog';
import { MarketingHeader } from '@/components/marketing/MarketingShell';

export function ShowcaseViewer({ demo, page, style, phone, selectedProduct = '' }: { demo: IndustryDemo; page: string; style: ShowcaseStyle; phone: boolean; selectedProduct?: string }) {
  const router = useRouter();
  const [copied,setCopied] = useState('');
  const selection = selectedProduct ? `&product=${selectedProduct}` : '';
  const source=`/showcase/${demo.slug}/preview${page?`/${page}`:''}?style=${style}${phone?'&device=phone':''}${selection}`;
  const navigate=(nextStyle:ShowcaseStyle,device:boolean)=>router.push(`${demoHref(demo.slug,page,nextStyle)}${device?'&device=phone':''}${selection}`,{scroll:false});
  return <div className="showcase-controls flex min-h-dvh flex-col bg-[#e9ece7] text-[#202c26] lg:h-dvh">
    <div className="builder-public border-b border-black/10 bg-white"><MarketingHeader /></div>
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 bg-white px-4 py-3">
      <div className="flex items-center gap-3"><Link href="/showcase" className="inline-flex min-h-11 items-center text-sm">← 全部行业</Link><label className="sr-only" htmlFor="demo-industry">切换行业</label><select id="demo-industry" value={demo.slug} onChange={e=>router.push(`/showcase/${e.target.value}?style=${style}${phone?'&device=phone':''}`)} className="min-h-11 max-w-44 rounded-lg border border-black/15 px-3 text-sm">{INDUSTRIES.map(d=><option value={d.slug} key={d.slug}>{d.label}</option>)}</select></div>
      <div className="flex flex-wrap items-center gap-2"><Link href={`/showcase/${demo.slug}/start?style=${style}`} className="inline-flex min-h-11 items-center rounded-lg bg-[#244d43] px-4 text-sm text-white">参考此风格生成</Link><Link href={source} target="_blank" className="inline-flex min-h-11 items-center rounded-lg border border-black/15 px-3 text-sm">全屏看站 ↗</Link><button type="button" className="min-h-11 rounded-lg px-3 text-sm" onClick={async()=>{try{await navigator.clipboard.writeText(window.location.href);setCopied('链接已复制');}catch{setCopied('请复制浏览器地址栏链接');}}}>分享</button><span role="status" className="text-xs">{copied}</span></div>
    </header>
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2"><div className="flex flex-wrap gap-1" role="group" aria-label="展示风格">{(Object.entries(STYLE_NAMES) as [ShowcaseStyle,string][]).map(([key,label])=><button key={key} aria-pressed={style===key} onClick={()=>navigate(key,phone)} className={`min-h-11 rounded-lg px-3 text-sm ${style===key?'bg-white font-semibold shadow-sm':'text-[#58676e]'}`}>{label}</button>)}</div><div className="flex gap-1 text-sm"><button aria-pressed={!phone} onClick={()=>navigate(style,false)} className={`min-h-11 rounded-lg px-3 ${!phone?'bg-white font-medium':''}`}>电脑</button><button aria-pressed={phone} onClick={()=>navigate(style,true)} className={`min-h-11 rounded-lg px-3 ${phone?'bg-white font-medium':''}`}>手机</button><button onClick={()=>navigate('signature',false)} className="min-h-11 px-3 underline">重置</button></div></div>
    <div className={`mx-auto w-full flex-1 lg:min-h-0 ${phone?'max-w-[390px] px-1 pb-3':'px-0 sm:px-4 sm:pb-4'}`}><iframe key={`${source}:${phone}`} title={`${demo.label}完整示范站`} src={source} className="block h-[75dvh] min-h-[480px] w-full rounded-lg border border-black/10 bg-white lg:h-full lg:min-h-0" /></div>
  </div>;
}
