// 与 contracts/shop.contract.ts 逐字段对齐的本地副本(不修改 contracts/,只消费)。
// 任何与 contracts 的偏差都视为 bug。

import type { BlockNode } from '../page/blocks.registry';

export type PublishStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED';
export type ProductType = 'IN_STOCK' | 'CUSTOM';
export type QuoteStatus = 'PENDING' | 'QUOTED' | 'ACCEPTED' | 'REJECTED';
export type OrderStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'SHIPPED'
  | 'COMPLETED';

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  parentId?: string;
}

export interface BrandDto {
  id: string;
  name: string;
  slug: string;
  logo?: string;
  description?: string;
}

// 后台产品列表查询(筛选/搜索/排序/分页/回收站)。
export interface ProductListQuery {
  status?: PublishStatus;
  type?: ProductType;
  categoryId?: string;
  brandId?: string;
  q?: string;                 // 标题/slug 模糊搜索
  deleted?: boolean;          // true=回收站(仅 deletedAt 非空);默认 false=排除回收站
  sort?: 'createdAt' | 'title';
  dir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

// 规格参数行(材质/尺寸/认证…)与文档/规格书(PDF 等)。与 contracts/shop.contract.ts 对齐。
export interface ProductSpec {
  label: string;
  value: string;
}
export interface ProductDocument {
  name: string;
  url: string;
}

export interface ProductVariantDto {
  id?: string;
  sku: string;
  attrs: Record<string, string>;
  basePrice: string;
}

export interface ProductDto {
  id: string;
  title: string;
  slug: string;
  description?: string;
  status: PublishStatus;
  type: ProductType;
  categoryId?: string;
  brandId?: string;
  deletedAt?: string;         // 软删除时间(在回收站时非空)
  moq?: number;
  leadTime?: string;
  images?: string[];
  imageSrcset?: string[];
  blocks?: BlockNode[];
  specs?: ProductSpec[];
  documents?: ProductDocument[];
  variants: ProductVariantDto[];
  seoMetaId?: string;
  translations?: TranslationsMap;
  publishedAt?: string;
  revisionVersion: number;
  publishedRevisionVersion?: number;
  hasUnpublishedChanges: boolean;
}

// 与 contracts/i18n.contract.ts 对齐:{ [locale]: { 字段名: 译文 } }
export type TranslationsMap = Record<string, Record<string, string>>;

export interface QuoteItemDto {
  productId: string;
  qty: number;
  unitPrice: string;
}

export interface QuoteDto {
  id: string;
  buyerName: string;
  buyerEmail: string;
  incoterm: string;
  currency: string;
  status: QuoteStatus;
  total?: string;
  items: QuoteItemDto[];
  createdAt: string;
}

export interface OrderDto {
  id: string;
  quoteId: string;
  status: OrderStatus;
  total: string;
  createdAt: string;
}

// 与 contracts/blog.contract.ts 的 SeoMetaDto 对齐(产品详情公开端点附带 SEO)。
export interface SeoMetaDto {
  id?: string;
  metaTitle?: string;
  metaDesc?: string;
  ogImage?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
  jsonLd?: Record<string, unknown>;
  hreflang?: { lang: string; url: string }[];
}

// 与 contracts/site.contract.ts 对齐。
export interface PublicList<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type PublicProductDetail = ProductDto & { seo?: SeoMetaDto };
