import {
  IsArray,
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsNotEmpty,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import type { BlockNode } from '../page/blocks.registry';

// P1-3:slug 进 URL/sitemap/robots,必须白名单,防换行注入污染 robots.txt 等。
const SLUG_RE = /^[a-z0-9-]{1,80}$/;

// 状态机:DRAFT → SCHEDULED → PUBLISHED → ARCHIVED
export const PUBLISH_STATUSES = [
  'DRAFT',
  'SCHEDULED',
  'PUBLISHED',
  'ARCHIVED',
] as const;
export type PublishStatusDto = (typeof PUBLISH_STATUSES)[number];

// ---------- 文章 ----------
export class UpsertPostDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @Matches(SLUG_RE, { message: 'slug 仅允许小写字母、数字、连字符(<=80)' })
  slug!: string;

  @IsOptional()
  @IsString()
  excerpt?: string;

  // 作者署名(可选;传则覆盖,不传不动)。纯文本,限长防灌注。
  @IsOptional()
  @IsString()
  @MaxLength(120)
  author?: string;

  @IsString()
  content!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categoryIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tagIds?: string[];

  // 可视化区块正文。顶层只保证是数组,逐块/逐字段深校验+清洗交 page 的 sanitizeBlocks
  // (registry 驱动),避免 class-validator 嵌套规则与清洗逻辑分叉。传则覆盖。
  @IsOptional()
  @IsArray()
  blocks?: BlockNode[];

  // 封面图(列表缩略 + 详情);url/image 白名单清洗在 service 层(非法丢)。
  @IsOptional()
  @IsString()
  coverImage?: string;
}

// ---------- 多语言译文(覆盖式保存某语言的可译字段)----------
// locale: BCP-47 简码 zh / en / ja / es,可带子标签如 zh-CN / pt-BR。
// fields: 仅接受白名单键 title/excerpt/content,值为字符串,限长在 service 层。
const LOCALE_RE = /^[a-z]{2}(-[A-Za-z0-9]{2,8})?$/;

export class SetTranslationsDto {
  @IsString()
  @Matches(LOCALE_RE, { message: 'locale 非法(BCP-47 简码,如 en / zh-CN)' })
  locale!: string;

  @IsObject()
  fields!: Record<string, string>;
}

export class SetPostStatusDto {
  @IsIn(PUBLISH_STATUSES)
  status!: PublishStatusDto;

  // SCHEDULED 时必填(service 层校验);ISO 字符串
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  publishAt?: string;
}

// 后台文章列表查询参数(全可选;page/pageSize/deleted 为字符串,service 层解析)。
export class PostListQueryDto {
  @IsOptional()
  @IsIn(PUBLISH_STATUSES)
  status?: PublishStatusDto;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  categoryId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Matches(/^(true|false)$/, { message: 'deleted 仅 true/false' })
  deleted?: string;

  @IsOptional()
  @Matches(/^(createdAt|title)$/, { message: 'sort 非法' })
  sort?: 'createdAt' | 'title';

  @IsOptional()
  @Matches(/^(asc|desc)$/, { message: 'dir 非法' })
  dir?: 'asc' | 'desc';

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  pageSize?: string;
}

// ---------- 分类 / 标签 ----------
export class UpsertPostCategoryDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  slug!: string;
}

export class UpsertTagDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  slug!: string;
}

// ---------- 统一 SEO 面板 ----------
export class HreflangItemDto {
  @IsString()
  @IsNotEmpty()
  lang!: string;

  @IsString()
  @IsNotEmpty()
  url!: string;
}

export class SeoMetaDto {
  @IsOptional()
  @IsString()
  metaTitle?: string;

  @IsOptional()
  @IsString()
  metaDesc?: string;

  @IsOptional()
  @IsString()
  ogImage?: string; // mediaAsset url

  @IsOptional()
  @IsString()
  canonicalUrl?: string;

  @IsOptional()
  @IsBoolean()
  noIndex?: boolean;

  // 结构化数据;白名单清洗由 sanitizeJsonLd 处理,这里只校验类型为对象。
  @IsOptional()
  @IsObject()
  jsonLd?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HreflangItemDto)
  hreflang?: HreflangItemDto[];
}

export class AttachSeoDto {
  @IsIn(['post', 'product'])
  target!: 'post' | 'product';

  @IsString()
  @IsNotEmpty()
  targetId!: string;

  @ValidateNested()
  @Type(() => SeoMetaDto)
  @IsObject()
  seo!: SeoMetaDto;
}
