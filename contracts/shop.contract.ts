// contracts/shop.contract.ts
// 归属实现: Sub-agent B | 消费方: Sub-agent C, Sub-agent D (产品 SEO 关联)
// Phase 0 冻结。

import type { BlockNode } from './blocks.contract';

export type PublishStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED';
export type ProductType = 'IN_STOCK' | 'CUSTOM';      // 现货 / 定制
export type QuoteStatus = 'PENDING' | 'QUOTED' | 'ACCEPTED' | 'REJECTED';
export type OrderStatus = 'DRAFT' | 'SUBMITTED' | 'CONFIRMED' | 'SHIPPED' | 'COMPLETED';

// ---------- 分类 ----------
export interface CategoryDto { id: string; name: string; slug: string; parentId?: string; }
export interface UpsertCategoryDto { name: string; slug: string; parentId?: string; }

// ---------- 品牌 ----------
export interface BrandDto { id: string; name: string; slug: string; logo?: string; description?: string; }
export interface UpsertBrandDto { name: string; slug: string; logo?: string; description?: string; }

// ---------- 后台产品列表查询(筛选/搜索/排序/分页/回收站) ----------
export interface ProductListQuery {
  status?: PublishStatus;
  type?: ProductType;
  categoryId?: string;
  brandId?: string;
  q?: string;
  deleted?: boolean;          // true=回收站
  sort?: 'createdAt' | 'title';
  dir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

// ---------- 产品 ----------
export interface ProductSpec { label: string; value: string; }        // 规格参数行(材质/尺寸/认证…)
export interface ProductDocument { name: string; url: string; }       // 文档/规格书(PDF 等)

export interface ProductVariantDto {
  id?: string;
  sku: string;
  attrs: Record<string, string>;  // {color,size,material}
  basePrice: string;              // Decimal 用 string 传,避免精度丢失
  image?: string;                 // 该 SKU/变体图片(本地上传/媒体库/外链)
}

export interface ProductDto {
  id: string;
  title: string;
  slug: string;
  description?: string;
  status: PublishStatus;
  type: ProductType;             // 现货 / 定制
  categoryId?: string;
  brandId?: string;
  deletedAt?: string;            // 软删除时间(在回收站时非空)
  moq?: number;
  leadTime?: string;
  images?: string[];             // 产品图片 URL 数组(媒体库/上传/外链;首张作主图)
  // 与 images 同下标的响应式 srcset(节点 7.3)。仅媒体库内、派生图已就绪的图有值;
  // 外链图或转码未完成 → 该位为空串,前台回退用原图。
  imageSrcset?: string[];
  blocks?: BlockNode[];          // 富详情区块(优先于 description 渲染)
  specs?: ProductSpec[];         // 规格参数表
  documents?: ProductDocument[]; // 文档/规格书(PDF 等)
  variants: ProductVariantDto[];
  seoMetaId?: string;            // 关联 SeoMeta,由 Sub-agent D 的 SEO 面板维护
  translations?: Record<string, Record<string, string>>; // 多语言覆盖 { locale: {title,description} }
  publishedAt?: string;
  revisionVersion?: number;
  publishedRevisionVersion?: number;
  hasUnpublishedChanges?: boolean;
}

export interface UpsertProductDto {
  title: string;
  slug: string;
  description?: string;
  type?: ProductType;            // 默认 IN_STOCK
  categoryId?: string;
  brandId?: string;
  moq?: number;
  leadTime?: string;
  images?: string[];             // 产品图片(可选;传则覆盖)
  blocks?: BlockNode[];          // 富详情区块(可选;传则覆盖)
  specs?: ProductSpec[];         // 规格参数表(可选;传则覆盖)
  documents?: ProductDocument[]; // 文档/规格书(可选;传则覆盖)
  variants: ProductVariantDto[];
}

export interface SetProductStatusDto { status: PublishStatus; publishAt?: string; }

// ---------- B2B 询价 → 报价 → 订单 ----------
export interface CreateQuoteDto {        // 前台买家提交
  buyerName: string;
  buyerEmail: string;
  incoterm: string;                      // FOB/CIF/DDP...
  currency?: string;                     // 默认 USD
  items: { productId: string; qty: number }[];
}

export interface QuoteItemDto { productId: string; qty: number; unitPrice: string; }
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

export interface QuotePricingDto {       // 后台出报价:填单价/确认 Incoterm 费用
  items: { productId: string; unitPrice: string }[];
  // Incoterms 费用项(可选;不传则退化为纯货值)。后端一直支持,契约此前漏声明 ——
  // 前端因此无法在出报价时填运费/税费,只能绕过类型。契约同源化时补齐。
  // 均为十进制字符串:freight 为金额,三个 rate 为 [0,1) 的小数。
  freight?: string;
  insuranceRate?: string;
  dutyRate?: string;
  taxRate?: string;
  // 计价引擎复用 OEM Sales Agent 思路:含 CIF 循环依赖修正、DDP 等
}

export interface OrderDto {
  id: string;
  quoteId: string;
  status: OrderStatus;
  total: string;
  createdAt: string;
}

// ---------- 路由约定 (全部 tenant 作用域) ----------
//   GET/POST/PATCH  /admin/products   /admin/products/:id   /admin/products/:id/status
//   GET/POST        /admin/categories
//   POST            /site/quotes                 (公开,前台买家询价)
//   GET             /admin/quotes                (EDITOR+)
//   POST            /admin/quotes/:id/price      (出报价, ADMIN+)
//   POST            /admin/quotes/:id/to-order   (转订单, ADMIN+)
//   GET/PATCH       /admin/orders                /admin/orders/:id
//
// 注意:所有金额字段 string 传输,服务端用 Decimal 运算;Code Reviewer 审负数/精度。
