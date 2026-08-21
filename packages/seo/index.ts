// packages/seo — 站点级 SEO 产物纯函数生成器
// 被 apps/api 的 blog 模块消费;单测可直接 import 跑(无 DB / 服务器依赖)。

export * from './types';
export {
  generateSitemapIndex,
  escapeXml,
  generateSitemap,
  generateRobots,
} from './sitemap';
