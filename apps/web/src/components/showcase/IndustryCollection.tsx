/* eslint-disable @next/next/no-img-element */
import type { DemoProduct } from '@/lib/showcase/catalog';
import { assetAlt, assetUrl } from '@/lib/showcase/catalog';

export function IndustryCollection({ items, href }: { items: DemoProduct[]; href: (page:string)=>string }) {
  const grouped: Record<string,DemoProduct[]> = {};
  for (const item of items) (grouped[item.image] ??= []).push(item);
  const groups=Object.entries(grouped);
  return <div className="grid items-start gap-x-8 gap-y-12 md:grid-cols-2 xl:grid-cols-3">{groups.map(([image,products])=><div key={image}>
    <img src={assetUrl(image)} alt={`${assetAlt(image)}，系列视觉参考`} width={720} height={720} loading="lazy" className="aspect-square w-full rounded-sm bg-surface object-cover"/>
    <p className="mb-2 mt-4 text-xs text-text-soft">{products![0].category} · 选型方向</p>
    <div className="divide-y divide-border">{products!.map(p=><a key={p.slug} target="_parent" href={href(`products/${p.slug}`)} className="group block py-4"><h3 className="text-lg font-medium leading-relaxed">{p.name}</h3><p className="mt-2 text-sm leading-7 text-text-soft">{p.summary}</p><span className="mt-3 inline-flex min-h-11 items-center text-sm text-brand">查看选型详情 ↗</span></a>)}</div>
  </div>)}</div>;
}
