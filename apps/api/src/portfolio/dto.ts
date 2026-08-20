import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

// slug 进公开 URL,必须白名单(与 page/post 同口径)。
export const PORTFOLIO_SLUG_RE = /^[a-z0-9-]{1,80}$/;

export const PORTFOLIO_PUBLISH_STATUSES = [
  'DRAFT',
  'SCHEDULED',
  'PUBLISHED',
  'ARCHIVED',
] as const;
export type PortfolioStatusDto = (typeof PORTFOLIO_PUBLISH_STATUSES)[number];

export const MAX_TITLE = 200;
export const MAX_SUMMARY = 500;
export const MAX_SHORT = 120;
export const MAX_SCALE = 200;
export const MAX_CONTENT = 50_000;
export const MAX_IMAGES = 30;

export class UpsertPortfolioItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_TITLE)
  title!: string;

  @IsString()
  @Matches(PORTFOLIO_SLUG_RE, {
    message: 'slug 仅允许小写字母、数字、连字符(<=80)',
  })
  slug!: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_SUMMARY)
  summary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_SHORT)
  client?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_SHORT)
  industry?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_SHORT)
  location?: string;

  // 交付年份。给出合理区间,挡住 0 / 99999 这类脏值。
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2200)
  year?: number;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_SCALE)
  scale?: string;

  // 封面与图集是 url 字符串;白名单清洗在 service(复用 blog 的 sanitizeCoverImage)。
  @IsOptional()
  @IsString()
  @MaxLength(500)
  coverImage?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(MAX_CONTENT)
  content?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-9999)
  @Max(9999)
  sortOrder?: number;
}

export class SetPortfolioStatusDto {
  @IsIn(PORTFOLIO_PUBLISH_STATUSES, { message: 'status 非法' })
  status!: PortfolioStatusDto;

  // SCHEDULED 时必填(service 层校验);ISO 字符串
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  publishAt?: string;
}

export class PortfolioListQueryDto {
  @IsOptional()
  @IsIn(PORTFOLIO_PUBLISH_STATUSES)
  status?: PortfolioStatusDto;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_SHORT)
  industry?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  deleted?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
