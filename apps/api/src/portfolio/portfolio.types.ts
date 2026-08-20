// contracts/portfolio.contract.ts 的 API 侧镜像(契约提为 workspace 包前手抄)。
// 改动必须与契约同步,否则前后端字段漂移。
import type { SeoMetaDto } from '../blog/dto';

export type PortfolioPublishStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | 'ARCHIVED';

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
  coverImageSrcset?: string;
  images?: string[];
  content: string;
  status: PortfolioPublishStatus;
  translations?: Record<string, Record<string, string>>;
  sortOrder: number;
  publishedAt?: string;
  seoMetaId?: string;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type PublicPortfolioListItem = Omit<
  PortfolioItemDto,
  'content' | 'translations' | 'deletedAt' | 'seoMetaId'
>;

export interface PublicPortfolioDetail extends PortfolioItemDto {
  seo?: SeoMetaDto;
}

export interface PortfolioIndustryStat {
  industry: string;
  count: number;
}

export interface PortfolioList<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
