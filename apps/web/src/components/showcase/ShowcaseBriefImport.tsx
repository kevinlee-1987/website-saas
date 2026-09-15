"use client";
import { useEffect, useState } from 'react';
import { getIndustry, resolveStyle, starterBrief, STYLE_NAMES } from '@/lib/showcase/catalog';
export function ShowcaseBriefImport({onAdopt,disabled}:{onAdopt:(text:string)=>void;disabled:boolean}) {
  const [incoming,setIncoming]=useState<{text:string;label:string}|null>(null);
  useEffect(()=>{const q=new URLSearchParams(window.location.search);const demo=getIndustry(q.get('showcase')??'');if(demo){const style=resolveStyle(q.get('style'));setIncoming({text:starterBrief(demo,style),label:`${demo.label} · ${STYLE_NAMES[style]}`});}},[]);
  if(!incoming)return null;
  return <aside className="my-5 space-y-3 rounded border border-brand/30 bg-brand/5 p-5"><h2 className="font-semibold">来自示范站：{incoming.label}</h2><p className="text-sm leading-7 text-text-soft">{incoming.text}</p><button disabled={disabled} type="button" className="rounded bg-brand px-4 py-2 text-sm text-brand-fg disabled:opacity-50" onClick={()=>{onAdopt(incoming.text);setIncoming(null);}}>将参考方向追加到需求</button><button type="button" onClick={()=>setIncoming(null)} className="ml-4 text-sm underline">忽略</button></aside>;
}
