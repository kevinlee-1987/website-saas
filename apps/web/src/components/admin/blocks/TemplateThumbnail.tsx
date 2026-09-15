"use client";
import { useEffect, useRef, useState } from 'react';
import type { BlockNode } from '@/lib/api';
import { tokensToCssVars } from '@/lib/theme/tokens';
import { BlockPreview } from './BlockPreview';

// The thumbnail uses real blueprint blocks. A stock photo cannot show a layout.
export function TemplateThumbnail({ blocks, tokens }: { blocks: BlockNode[]; tokens: Record<string,string|number> }) {
  const ref=useRef<HTMLDivElement>(null);
  const [width,setWidth]=useState(300);
  useEffect(()=>{const element=ref.current;if(!element)return;element.setAttribute('inert','');const observer=new ResizeObserver(([entry])=>setWidth(entry.contentRect.width));observer.observe(element);return()=>observer.disconnect();},[]);
  return <div ref={ref} aria-hidden="true" className="pointer-events-none relative aspect-[4/3] overflow-hidden rounded-lg border border-border bg-white">
    <div style={{width:1200,height:900,transform:`scale(${width/1200})`,transformOrigin:'top left'}}>
      <BlockPreview blocks={blocks.slice(0,3)} selectedId={null} onSelect={()=>{}} readOnly style={tokensToCssVars(tokens)}/>
    </div>
  </div>;
}
