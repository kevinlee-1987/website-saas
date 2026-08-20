// contracts/portfolio.contract.ts
// 案例 / 工程业绩(portfolio 模块)。
//
// 与 Post 的区别:案例是**业绩证明**,结构化字段(客户/行业/地区/年份/规模)本身就是
// 筛选条件与说服力来源,不只是正文。B2B 采购方看案例的顺序通常是:
// 同行业做过没 → 规模够不够 → 在哪些国家交付过 → 再看细节。
//
// 发布语义与 Page/Product/Post 一致:发布冻结快照与 publishedSlug,
// 发布后继续编辑不影响线上,重新发布才替换。

import type { PublishStatus } from './shop.contract';
import type { SeoMetaDto } from './blog.contract';

export interface PortfolioItemDto {
  id: string;
  title: string;
  slug: string;
  summary?: string;
  client?: string;
  industry?: string;
  location?: string;
  year?: number;
  scale?: string;
  coverImage?: string;
  coverImageSrcset?: string;   // 派生图 srcset(节点 7.3);无则前台回退原图
  images?: string[];
  content: string;             // markdown
  status: PublishStatus;
  translations?: Record<string, Record<string, string>>;  // { locale: {title,summary,content} }
  sortOrder: number;           // 越大越靠前
  publishedAt?: string;
  seoMetaId?: string;
  deletedAt?: string;          // 非空 = 在回收站
  createdAt: string;
  updatedAt: string;
}

// 公开列表项:省正文,减小载荷。
export type PublicPortfolioListItem = Omit<
  PortfolioItemDto,
  'content' | 'translations' | 'deletedAt' | 'seoMetaId'
>;

export interface PublicPortfolioDetail extends PortfolioItemDto {
  seo?: SeoMetaDto;
}

export interface UpsertPortfolioItemDto {
  title: string;
  slug: string;
  summary?: string;
  client?: string;
  industry?: string;
  location?: string;
  year?: number;
  scale?: string;
  coverImage?: string;
  images?: string[];
  content?: string;
  sortOrder?: number;
}

export interface SetPortfolioStatusDto {
  status: PublishStatus;
  publishAt?: string;          // SCHEDULED 时必填(ISO)
}

export interface PortfolioListQuery {
  status?: PublishStatus;
  industry?: string;
  q?: string;                  // 标题/客户/行业模糊匹配
  deleted?: boolean;           // true = 只看回收站
  page?: number;
  pageSize?: number;
}

// 公开列表可按行业筛选;行业清单由已发布案例聚合而来,不需要单独维护字典。
export interface PortfolioIndustryStat {
  industry: string;
  count: number;
}
