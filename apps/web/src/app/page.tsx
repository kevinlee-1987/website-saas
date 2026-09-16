import type { Metadata } from 'next';
import { BuilderHome } from '@/components/marketing/BuilderHome';
import { canonicalFor, marketingBaseSync } from '@/lib/marketing/site-url';
import { JsonLd } from '@/components/site/JsonLd';

// 品牌后缀由 root layout 的 title.template 拼,这里只写业务词。
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { absolute: 'Site Builder Studio — 外贸工厂的 AI 建站与获客平台' },
    description:
      '浏览行业成品，用 AI 整理网站草稿，替换产品和素材，预览确认后发布。面向第一次建站的外贸工厂。',
    alternates: { canonical: await canonicalFor('/') },
  };
}
// 站点级实体信号:此前全站零 Organization / WebSite,搜索引擎和 AI 无法把
// 「Site Builder Studio」和一个具体的工商主体对应起来。主体信息与法律页一致。
function siteJsonLd(base: string) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${base}#organization`,
        name: 'Site Builder Studio',
        legalName: '湖北采纳品牌管理有限公司',
        url: base,
        email: 'kevin@kevinlee87.com',
        description: '面向外贸工厂的 AI 建站与询盘平台，支持多租户白标转售。',
      },
      {
        '@type': 'WebSite',
        '@id': `${base}#website`,
        name: 'Site Builder Studio',
        url: base,
        inLanguage: 'zh-CN',
        publisher: { '@id': `${base}#organization` },
      },
    ],
  };
}

export default function Home() {
  // 只在配了营销根域时输出实体数据 —— 结构化数据里放 localhost 的 URL 比不放更糟。
  const base = marketingBaseSync();
  return (
    <>
      {base ? <JsonLd data={siteJsonLd(base)} /> : null}
      <BuilderHome />
    </>
  );
}
