// contracts/site.contract.ts
// 公开站点前台契约(无需登录;按子域名 / X-Tenant-Slug 解析租户;只暴露 status=PUBLISHED 内容)。
// 归属实现:产品/分类端点 = Sub-agent B(apps/api/src/shop);文章端点 = Sub-agent D(apps/api/src/blog)。
// 消费方:Sub-agent C(apps/web/src/app/site)。
// Phase 2 扩展契约,由 Commander 冻结。改动须回报 Commander。

import type { ProductDto, CategoryDto } from './shop.contract';
import type { PostDto, SeoMetaDto } from './blog.contract';

// 分页列表通用包裹
export interface PublicList<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// 文章列表项不返正文(content),减小载荷;详情才返完整正文。
export type PublicPostListItem = Omit<PostDto, 'content'>;

// 详情附带 SeoMeta(供前台渲染 <title>/<meta>/canonical/jsonLd)。
export type PublicProductDetail = ProductDto & { seo?: SeoMetaDto };
export type PublicPostDetail = PostDto & { seo?: SeoMetaDto };

// ---------- 路由约定(全部公开 GET,tenant 来自中间件 resolvedTenant,SUSPENDED/CANCELLED 拒)----------
// 产品(Sub-agent B,shop 模块):
//   GET /site/products?page=&pageSize=&category=<slug>   -> PublicList<ProductDto>   (仅 PUBLISHED;pageSize 默认 24,封顶 48)
//   GET /site/products/:slug                              -> PublicProductDetail      (非 PUBLISHED 返 404)
//   GET /site/categories                                  -> CategoryDto[]            (供前台导航/筛选)
// 文章(Sub-agent D,blog 模块):
//   GET /site/posts?page=&pageSize=                       -> PublicList<PublicPostListItem>  (仅 PUBLISHED,按 publishedAt desc)
//   GET /site/posts/:slug                                 -> PublicPostDetail         (非 PUBLISHED 返 404)
// 已存在的公开端点:POST /site/quotes、GET /site/runtime-config、GET /site/sitemap.xml、GET /site/robots.txt
