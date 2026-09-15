import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ShowcaseStart } from '@/components/showcase/ShowcaseStart';
import { IndustrySite } from '@/components/showcase/IndustrySite';
import { ShowcaseViewer } from '@/components/showcase/ShowcaseViewer';
import { getIndustry, PAGE_NAMES, resolveStyle } from '@/lib/showcase/catalog';

type Props = { params: Promise<{ industry: string; path?: string[] }>; searchParams: Promise<Record<string,string|string[]|undefined>> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { industry }=await params;const demo=getIndustry(industry);
  return { title: demo?`${demo.brand} · ${demo.label}示范站`:'示范站不存在', robots:{index:false,follow:true} };
}
export default async function Page({params,searchParams}:Props) {
  const {industry,path=[]}=await params;const query=await searchParams;const demo=getIndustry(industry);
  if(!demo)notFound();
  const style=resolveStyle(query.style);const phone=query.device==='phone';
  if(path.length===1&&path[0]==='start') {
    return <ShowcaseStart demo={demo} style={style}/>;
  }
  const embedded=path[0]==='preview';const parts=embedded?path.slice(1):path;
  const page=parts[0]??'';let product;
  if(parts.length>2||page&&!Object.prototype.hasOwnProperty.call(PAGE_NAMES,page))notFound();
  if(parts.length===2){if(page!=='products')notFound();product=demo.products.find(p=>p.slug===parts[1]);if(!product)notFound();}
  const selected=typeof query.product==='string'&&demo.products.some(p=>p.slug===query.product)?query.product:'';
  if(embedded)return <IndustrySite key={`${industry}/${parts.join('/')}/${style}`} demo={demo} page={page} product={product} style={style} phone={phone} selectedProduct={selected}/>;
  return <ShowcaseViewer demo={demo} page={parts.join('/')} style={style} phone={phone} selectedProduct={selected}/>;
}
