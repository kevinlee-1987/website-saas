// packages/seo/types.ts
// 纯类型定义,生成器的输入契约。不依赖 NestJS / Prisma / DB,可被服务端与单测直接消费。

export type SeoChangeFreq =
  | 'always'
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'never';

// 单条 hreflang 备选语言映射,防多语言重复收录。
export interface HreflangAlternate {
  lang: string; // BCP-47, e.g. "en", "zh-CN", "x-default"
  url: string;
}

// sitemap / robots 生成器的「站点级」输入。
export interface SiteSeoInfo {
  // 站点根 URL,无尾斜杠,e.g. "https://demo.example.com"
  baseUrl: string;
}

// 一条可被收录的内容条目(post 或 product 归一化后)。
// 生成器只认这个结构,绝不直接吃 Prisma 模型,保证纯函数可测。
export interface SitemapEntry {
  // 相对站点根的路径(以 / 开头)或绝对 URL。生成器会拼接 baseUrl。
  path: string;
  lastmod?: string; // ISO 日期字符串
  changefreq?: SeoChangeFreq;
  priority?: number; // 0.0 - 1.0
  noIndex?: boolean; // true 则不进 sitemap、并在 robots 里 Disallow
  // canonical 不同于自身路径时,sitemap 跳过该条(canonical 指向别处,避免重复收录)
  canonicalUrl?: string;
  hreflang?: HreflangAlternate[];
}

export interface SitemapInput {
  site: SiteSeoInfo;
  entries: SitemapEntry[];
}

export interface RobotsInput {
  site: SiteSeoInfo;
  // 是否允许整站被抓取(plan / 站点开关)。false 则全站 Disallow。
  allowIndexing?: boolean;
  // 额外需要屏蔽的精确路径(noIndex 的内容页)。
  disallowPaths?: string[];
  // 站点是否暴露 sitemap(默认 true)。
  includeSitemap?: boolean;
}
