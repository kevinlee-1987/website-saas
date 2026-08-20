import {
  IsArray,
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  IsNotEmpty,
  IsInt,
  Max,
  Min,
  ArrayMaxSize,
  MaxLength,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

// P2-4:自定义域名校验。允许可选 http(s):// 前缀 + 合法 FQDN(不含路径/空格)。
const DOMAIN_RE =
  /^(https?:\/\/)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;

// BCP-47 简码:两位语言码 + 可选区域/脚本子标签,如 zh / en / zh-CN / en-US。
export const LOCALE_RE = /^[a-z]{2}(-[A-Za-z0-9]{2,8})?$/;
export const MAX_LOCALES = 20;

// 导航:label 与 url 长度上限,数组最多项数。
export const NAV_LABEL_MAX = 60;
export const NAV_URL_MAX = 300;
export const MAX_NAV_ITEMS = 30;

// 合法导航 url:站内相对(以 / 开头,但非 // 协议相对/外链)或 http(s):// 外链。
export function isValidNavUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const v = url.trim();
  if (v.length === 0 || v.length > NAV_URL_MAX) return false;
  // 站内相对:/ 开头,排除 // (协议相对,可被当外链跳转)。
  if (v.startsWith('/') && !v.startsWith('//')) return true;
  // 外链:仅 http/https。
  return /^https?:\/\/[^\s]+$/i.test(v);
}

export const MAX_NAV_CHILDREN = 15;

export class NavItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(NAV_LABEL_MAX, { message: `label 最长 ${NAV_LABEL_MAX} 字符` })
  label!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(NAV_URL_MAX, { message: `url 最长 ${NAV_URL_MAX} 字符` })
  @Matches(/^(\/(?!\/)|https?:\/\/)/i, {
    message: 'url 必须是站内相对(以 / 开头)或 http(s):// 外链',
  })
  url!: string;

  // 二级子菜单(仅一级;normalizeNav 会忽略孙级)。
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_NAV_CHILDREN, { message: `子菜单最多 ${MAX_NAV_CHILDREN} 项` })
  @ValidateNested({ each: true })
  @Type(() => NavItemDto)
  children?: NavItemDto[];
}

export class UpdateTemplatePublishDto {
  @IsBoolean()
  isPublished!: boolean;
}

export class UpsertThemeConfigDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  templateKey!: string;

  // tokens / assets 内容白名单由 json-sanitize 处理,这里只校验类型为对象
  @IsObject()
  tokens!: Record<string, string | number>;

  @IsOptional()
  @IsObject()
  assets?: Record<string, string>;

  @IsOptional()
  @IsBoolean()
  setDefault?: boolean;
}

// PATCH /admin/themes/:id 允许部分更新
export class UpdateThemeConfigDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  templateKey?: string;

  @IsOptional()
  @IsObject()
  tokens?: Record<string, string | number>;

  @IsOptional()
  @IsObject()
  assets?: Record<string, string>;

  @IsOptional()
  @IsBoolean()
  setDefault?: boolean;
}

export class UpdateSiteDto {
  @IsOptional()
  @IsBoolean()
  publicAiEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  publicAiDailyRequestLimit?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(DOMAIN_RE, { message: 'primaryDomain 必须是合法域名(可含 http(s):// 前缀)' })
  primaryDomain?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  templateId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  activeThemeId?: string;

  @IsOptional()
  @IsString()
  @Matches(LOCALE_RE, { message: 'defaultLocale 必须是 BCP-47 简码(如 zh / en-US)' })
  defaultLocale?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LOCALES, { message: `locales 最多 ${MAX_LOCALES} 项` })
  @IsString({ each: true })
  @Matches(LOCALE_RE, { each: true, message: 'locales 每项必须是 BCP-47 简码(如 zh / en-US)' })
  locales?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_NAV_ITEMS, { message: `headerNav 最多 ${MAX_NAV_ITEMS} 项` })
  @ValidateNested({ each: true })
  @Type(() => NavItemDto)
  headerNav?: NavItemDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_NAV_ITEMS, { message: `footerNav 最多 ${MAX_NAV_ITEMS} 项` })
  @ValidateNested({ each: true })
  @Type(() => NavItemDto)
  footerNav?: NavItemDto[];
}
