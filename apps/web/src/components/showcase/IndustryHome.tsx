/* eslint-disable @next/next/no-img-element */
import { Fragment } from 'react';
import { HeroBlock, FeaturesBlock, ImageTextBlock, StepsBlock } from '@/components/site/blocks/sections';
import { assetUrl, type IndustryDemo, type ShowcaseStyle } from '@/lib/showcase/catalog';
import { ART_DIRECTION } from '@/lib/showcase/art-direction';
import { IndustryCollection } from './IndustryCollection';

export function IndustryHome({ demo, style, href }: { demo:IndustryDemo; style:ShowcaseStyle; href:(page:string)=>string }) {
  const art=ART_DIRECTION[demo.slug];
  const variant=style==='editorial'?'minimal':style==='technical'?'fullbleed':demo.heroVariant;
  const sections={
    capability:<FeaturesBlock heading={art.capability} items={demo.capabilities} variant={['hardware','machinery'].includes(demo.slug)?'list-rows':'grid-3'}/>,
    collection:<section className="mx-auto max-w-6xl px-5 py-14 sm:py-20"><div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs text-text-soft">{demo.brand} / 产品与服务</p><h2 className="mt-3 text-3xl font-semibold leading-snug">{art.collection}</h2></div><a target="_parent" href={href('products')} className="inline-flex min-h-11 items-center text-sm underline">查看全部选型 →</a></div><IndustryCollection items={demo.products.slice(0,4)} href={href}/></section>,
    story:<ImageTextBlock heading={art.story} body={art.intro} image={assetUrl(demo.detail)} variant={demo.slug==='packaging'?'overlap':demo.slug==='beauty'?'stacked':'image-left'}/>,
    process:<StepsBlock heading={art.process} items={demo.steps} variant={['hardware','machinery'].includes(demo.slug)?'vertical':'horizontal'}/>,
  };
  const customHero=style==='signature'&&['beauty','packaging'].includes(demo.slug);
  return <>{customHero?<section className={`mx-auto grid max-w-7xl items-center gap-8 px-5 pb-12 pt-4 md:grid-cols-2 md:gap-14 md:py-12 ${demo.slug==='beauty'?'':'border-t border-border'}`}>
    <div className="py-5 md:py-12"><p className="text-sm text-brand">{demo.slug==='beauty'?'个护品牌开发 / 从一个想法开始':'包装设计 / 结构与材料'}</p><h1 className="mt-6 max-w-lg text-[clamp(2rem,4vw,3.75rem)] font-semibold leading-[1.35]">{demo.tagline}</h1><p className="mt-6 max-w-md text-base leading-8 text-text-soft">{art.intro}</p><a target="_parent" href={href('products')} className="mt-8 inline-flex min-h-12 items-center gap-8 border-b border-brand py-3 font-medium text-brand">{demo.slug==='beauty'?'探索产品系列':'浏览盒型与材料'}<span aria-hidden>↗</span></a><p className="mt-10 text-xs text-text-soft">{demo.slug==='beauty'?'系列规划 · 包装协作 · 样品确认':'产品尺寸 · 运输条件 · 开箱体验'}</p></div>
    <div className={demo.slug==='beauty'?'overflow-hidden rounded-t-[160px]':'bg-surface p-5 sm:p-10'}><img src={assetUrl(demo.hero)} alt={`${demo.label}风格参考`} width={800} height={880} className={`${demo.slug==='beauty'?'aspect-[4/5]':'aspect-square'} w-full object-cover`} fetchPriority="high"/></div>
  </section>:<HeroBlock heading={demo.tagline} subheading={art.intro} ctaLabel={demo.slug==='hardware'?'查看零件与加工':'探索产品系列'} ctaUrl={href('products')} bgImage={assetUrl(demo.slug==='hardware'?demo.detail:demo.hero)} variant={variant} bleed={false}/>}{art.order.map(key=><Fragment key={key}>{sections[key as keyof typeof sections]}</Fragment>)}</>;
}
