"use client";
import type { PageDto } from '@/lib/api';

export function publicationHints(page: PageDto): string[] {
  const hints:string[]=[];
  const text=JSON.stringify([page.content,page.blocks,page.customHtml]);
  if (!page.content?.trim()&&!page.blocks?.length&&!page.customHtml?.trim()&&!page.customTemplateId) hints.push('当前页面没有正文或区块，请先补充内容。');
  if (/\/showcase\//.test(text)) hints.push('页面含行业参考图片，请确认它们适合你的业务，且不会被误认为你的产品或工厂实拍。');
  if (/example\.com|\[待填写\]|待填|your@email/i.test(text)) hints.push('页面可能仍含示例或待填写内容，请逐项核对。');
  return hints;
}

export function PublishChecklist({page,checked,onChange}:{page:PageDto;checked:boolean;onChange:(value:boolean)=>void}) {
  const hints=publicationHints(page);
  return <section className="space-y-3 rounded-lg border border-border bg-surface-2 p-4"><h3 className="font-medium">发布前，最后确认一次</h3><p className="text-sm leading-7 text-text-soft">发布的是已保存版本。这里仅做基础内容提示，不代表已验证联系方式、链接可用性或手机布局。</p>{hints.length>0&&<ul className="list-inside list-disc space-y-2 text-sm leading-7">{hints.map(h=><li key={h}>{h}</li>)}</ul>}<label className="flex cursor-pointer items-start gap-3 py-2 text-sm leading-7"><input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)} className="mt-1.5 h-5 w-5 shrink-0"/><span>我已检查文字、图片、联系方式和手机效果，确认将此页面的已保存版本对外发布。</span></label></section>;
}
