/* eslint-disable @next/next/no-img-element */
"use client";
import { useState } from 'react';
import Link from 'next/link';
import { INDUSTRIES } from '@/lib/showcase/catalog';

export function IndustryGallery() {
  const [query, setQuery] = useState('');
  const matches = INDUSTRIES.filter(d => `${d.label} ${d.brand} ${d.description}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="builder-public min-h-screen">
    <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 border-b border-black/10 px-6 py-6"><Link href="/" className="font-semibold tracking-tight">Site Builder Studio</Link><Link href="/login" className="text-sm underline underline-offset-4">进入工作台</Link></header>
    <main className="mx-auto max-w-7xl px-6 pb-20">
      <div className="grid gap-8 py-12 md:grid-cols-[1.4fr_1fr] md:py-20"><div><p className="mb-5 text-xs tracking-[0.22em]">INDUSTRY COLLECTION / 01—06</p><h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight md:text-6xl">先看见，<br />你的行业可以长什么样。</h1></div><div className="self-end"><p className="max-w-md leading-8 text-[#596467]">六个行业，六个完整示范站。从产品系列到定制询价，进入网站、切换风格，再带着你喜欢的方向开始建站。</p><p className="mt-5 text-sm text-[#596467]">6 个栏目 · 每站 8 个选型条目 · 3 种风格</p></div></div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4"><h2 className="text-lg font-semibold">选择你的行业</h2><label className="flex items-center gap-3 text-sm">搜索行业<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="例如：五金、包装" className="w-48 rounded-none border border-black/20 bg-white px-3 py-2 focus:outline-2 focus:outline-offset-2 focus:outline-[#335b86]" /></label></div>
      <div className="grid gap-x-7 gap-y-12 md:grid-cols-2 lg:grid-cols-3">{matches.map((demo,i)=><Link href={`/showcase/${demo.slug}`} key={demo.slug} className="group block focus:outline-2 focus:outline-offset-8 focus:outline-[#335b86]"><div className="relative aspect-[4/3] overflow-hidden bg-white"><img src={`/showcase/screens/${demo.slug}.webp`} alt={`${demo.label} website preview`} width={800} height={600} loading={i<3?'eager':'lazy'} className="h-full w-full object-cover object-top transition-transform duration-500 motion-safe:group-hover:scale-[1.025]"/><span className="absolute left-4 top-4 bg-white px-3 py-1.5 text-[11px] tracking-widest text-black">{demo.brand}</span></div><div className="mt-5 flex items-baseline justify-between gap-3"><h3 className="text-xl font-semibold">{demo.label}</h3><span aria-hidden className="text-lg">↗</span></div><p className="mt-2 text-sm leading-6 text-[#596467]">{demo.description}</p><p className="mt-4 text-xs tracking-wide">浏览完整站点 · 自由切换风格</p></Link>)}</div>
      {!matches.length&&<p role="status" className="py-20 text-center">暂未收录这个行业。试试“五金”“箱包”或清空搜索。</p>}
      <div className="mt-16 flex flex-wrap justify-between gap-4 border-t border-black/15 pt-6 text-sm text-[#596467]"><p>示范品牌、产品选型信息均为演示，不代表真实供应商与成交案例。</p><Link href="/showcase/credits" className="underline">图片来源与使用说明</Link></div>
    </main>
  </div>;
}
