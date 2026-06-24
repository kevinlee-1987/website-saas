import { IsArray, IsIn, IsNotEmpty, IsObject, IsOptional, IsString, Matches } from 'class-validator';
import type { BlockNode } from './blocks.registry';

// 通用页面 DTO。slug 进 URL/sitemap,必须白名单(仅小写字母数字连字符,<=80)。
const SLUG_RE = /^[a-z0-9-]{1,80}$/;

// 状态机:DRAFT → SCHEDULED → PUBLISHED → ARCHIVED(与 Post 一致)。
export const PUBLISH_STATUSES = [
  'DRAFT',
  'SCHEDULED',
  'PUBLISHED',
  'ARCHIVED',
] as const;
export type PublishStatusDto = (typeof PUBLISH_STATUSES)[number];

// locale: BCP-47 简码 zh / en / ja,可带子标签如 zh-CN / pt-BR。
const LOCALE_RE = /^[a-z]{2}(-[A-Za-z0-9]{2,8})?$/;

export class UpsertPageDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @Matches(SLUG_RE, { message: 'slug 仅允许小写字母、数字、连字符(<=80)' })
  slug!: string;

  @IsString()
  content!: string;

  // 可视化区块。顶层只保证是数组,逐块/逐字段深校验+清洗在 service 的 sanitizeBlocks
  // (registry 驱动),避免 class-validator 嵌套规则与清洗逻辑分叉。传则覆盖。
  @IsOptional()
  @IsArray()
  blocks?: BlockNode[];
}

export class SetPageStatusDto {
  @IsIn(PUBLISH_STATUSES)
  status!: PublishStatusDto;

  // SCHEDULED 时必填(service 层校验);ISO 字符串
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  publishAt?: string;
}

// 覆盖式保存某语言译文。fields 仅接受白名单键 title/content(限长在 service 层)。
export class SetTranslationsDto {
  @IsString()
  @Matches(LOCALE_RE, { message: 'locale 非法(BCP-47 简码,如 en / zh-CN)' })
  locale!: string;

  @IsObject()
  fields!: Record<string, string>;
}
