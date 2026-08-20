// contracts/blog.contract.ts
// 归属实现: Sub-agent D (博客+SEO+媒体引用) | 媒体表由 A 建,D/B 共用
// 消费方: Sub-agent C
// Phase 0 冻结。

import type { PublishStatus } from './shop.contract';
import type { BlockNode } from './blocks.contract';

// ---------- 文章 ----------
export interface PostDto {
  id: string;
  title: string;
  slug: string;
  excerpt?: string;
  author?: string;             // 作者署名
  coverImage?: string;         // 封面/特色图(列表缩略+OG+详情头图)
  coverImageSrcset?: string;   // 封面的响应式 srcset(节点 7.3;无派生图时为空)
  content: string;             // markdown/html(区块未用时回退正文)
  blocks?: BlockNode[];        // 可视化区块正文(优先于 content 渲染)
  status: PublishStatus;
  categoryIds: string[];
  tagIds: string[];
  seoMetaId?: string;
  translations?: Record<string, Record<string, string>>; // 多语言覆盖 { locale: {title,excerpt,content} }
  publishedAt?: string;
  deletedAt?: string;          // 软删除时间(在回收站时非空)
  revisionVersion?: number;
  publishedRevisionVersion?: number;
  hasUnpublishedChanges?: boolean;
}

// 后台文章列表查询(筛选/搜索/排序/分页/回收站)。
export interface PostListQuery {
  status?: PublishStatus;
  categoryId?: string;
  q?: string;
  deleted?: boolean;           // true=回收站
  sort?: 'createdAt' | 'title';
  dir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface UpsertPostDto {
  title: string;
  slug: string;
  excerpt?: string;
  author?: string;
  coverImage?: string;
  content: string;
  blocks?: BlockNode[];
  categoryIds?: string[];
  tagIds?: string[];
}

export interface SetPostStatusDto { status: PublishStatus; publishAt?: string; } // SCHEDULED 用

export interface PostCategoryDto { id: string; name: string; slug: string; }
export interface TagDto { id: string; name: string; slug: string; }

// ---------- 统一 SEO 配置 (文章 + 产品共用面板) ----------
export interface SeoMetaDto {
  id?: string;
  metaTitle?: string;
  metaDesc?: string;
  ogImage?: string;            // mediaAsset url
  canonicalUrl?: string;
  noIndex?: boolean;
  jsonLd?: Record<string, unknown>;   // 结构化数据
  hreflang?: { lang: string; url: string }[]; // 防多语言重复收录
}

export interface AttachSeoDto {
  target: 'post' | 'product';
  targetId: string;
  seo: SeoMetaDto;
}

// ---------- 站点级 SEO 产物 ----------
// sitemap.xml: 聚合该租户全部 status=PUBLISHED 的 post + product
// robots.txt:  按 noIndex 与 plan 生成
// 由 packages/seo 生成器输出,前端 /site 路由暴露

// ---------- 媒体库 (表由 A 建,blog/shop 引用其 url/id) ----------
// 派生图规格(节点 7.3):统一 WebP,按宽度分档,原图始终保留。
export type DerivativeKind = 'THUMB' | 'MEDIUM' | 'LARGE';

// 派生状态:非图片 SKIPPED;图片入队 PENDING,转码完成 READY,重试耗尽 FAILED。
export type DerivativeStatus = 'SKIPPED' | 'PENDING' | 'READY' | 'FAILED';

export interface MediaDerivativeDto {
  kind: DerivativeKind;
  url: string;
  width: number;
  height: number;
  size: number;
  mimeType: string;
}

export interface MediaAssetDto {
  id: string;
  url: string;
  mimeType: string;
  width?: number;
  height?: number;
  alt?: string;               // SEO 友好,必填提示
  size?: number;
  derivativeStatus?: DerivativeStatus;
  derivatives?: MediaDerivativeDto[];   // 就绪后回带,供 <img srcset> 用;未就绪/非图片为空
}
export interface CreateMediaDto {
  // 上传走 multipart;此处为元数据回写
  url: string; mimeType: string; width?: number; height?: number; alt?: string; size?: number;
}

// ---------- 路由约定 (tenant 作用域) ----------
//   GET/POST/PATCH /admin/posts /admin/posts/:id /admin/posts/:id/status
//   GET/POST       /admin/post-categories | /admin/tags
//   POST           /admin/seo/attach        (文章或产品挂 SeoMeta, EDITOR+)
//   GET            /site/sitemap.xml | /site/robots.txt   (公开)
//   GET/POST       /admin/media             (媒体库, EDITOR+)
//
// hreflang 与 canonical 是为防 elandmake.com 多语言重复收录,MVP 即落地结构。
