import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsNotEmpty,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import type { PublishStatus, ProductType, ProductSpec, ProductDocument } from './shop.types';
import type { BlockNode } from '../page/blocks.registry';

// 金额字符串校验:非负十进制(整数位<=10 + 最多 2 位小数)。string 传输,避免 float 精度丢失。
// P2-1:整数位封顶,匹配 schema 的 Decimal(12,2)(上限 9,999,999,999.99),超限返回 400 而非写库 500。
const DECIMAL_RE = /^\d{1,10}(\.\d{1,2})?$/;

// P1-3:slug 进 URL/sitemap/robots,必须白名单,防换行注入污染 robots.txt 等。
const SLUG_RE = /^[a-z0-9-]{1,80}$/;

// ---------- 分类 ----------
export class UpsertCategoryDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsNotEmpty()
  slug!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  parentId?: string;
}

// ---------- 品牌 ----------
export class UpsertBrandDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsString()
  @Matches(SLUG_RE, { message: 'slug 仅允许小写字母、数字、连字符(<=80)' })
  slug!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  logo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}

// ---------- 产品变体 ----------
export class ProductVariantInputDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  id?: string;

  @IsString()
  @IsNotEmpty()
  sku!: string;

  // attrs 内容白名单由 json-sanitize 处理,这里只校验类型为对象
  @IsObject()
  attrs!: Record<string, string>;

  @IsString()
  @Matches(DECIMAL_RE, { message: 'basePrice 必须是非负十进制(最多 2 位小数)' })
  basePrice!: string;

  // 变体图片:可选;url 白名单 + 非法存 null 由 service 层 buildVariantCreate 处理。
  @IsOptional()
  @IsString()
  image?: string;
}

// ---------- 产品 ----------
export class UpsertProductDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @Matches(SLUG_RE, { message: 'slug 仅允许小写字母、数字、连字符(<=80)' })
  slug!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  categoryId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  brandId?: string;

  @IsOptional()
  @Matches(/^(IN_STOCK|CUSTOM)$/, { message: 'type 仅允许 IN_STOCK / CUSTOM' })
  type?: ProductType;

  @IsOptional()
  @IsInt()
  @Min(1, { message: 'moq 必须 >=1' })
  moq?: number;

  @IsOptional()
  @IsString()
  leadTime?: string;

  // 图片 URL 数组(可选;传则覆盖)。元素类型/协议白名单/上限由 service 层 sanitizeImages 收口,
  // 只校验为数组;元素不在此强校验(非字符串/脏元素不报 400),一律交 sanitizeImages 清洗丢弃。
  @IsOptional()
  @IsArray()
  images?: string[];

  // 富详情区块。顶层只保证是数组,逐块/逐字段深校验+清洗交 page 的 sanitizeBlocks
  // (registry 驱动)。传则覆盖,不传不动。
  @IsOptional()
  @IsArray()
  blocks?: BlockNode[];

  // 规格参数表(可选;传则覆盖)。顶层只保证是数组,元素 {label,value} 深校验/清洗(trim/限长/
  // 空 label 丢行)交 service 的 sanitizeSpecs。元素不在此强校验,避免脏元素整体 400。
  @IsOptional()
  @IsArray()
  specs?: ProductSpec[];

  // 文档/规格书(可选;传则覆盖)。顶层只保证是数组,元素 {name,url} 深校验/清洗(url 白名单、
  // name 兜底/限长)交 service 的 sanitizeDocuments。元素不在此强校验。
  @IsOptional()
  @IsArray()
  documents?: ProductDocument[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductVariantInputDto)
  variants!: ProductVariantInputDto[];
}

// 后台产品列表查询参数(全可选;page/pageSize/deleted 为字符串,service 层解析)。
export class ProductListQueryDto {
  @IsOptional()
  @Matches(/^(DRAFT|SCHEDULED|PUBLISHED|ARCHIVED)$/, { message: 'status 非法' })
  status?: PublishStatus;

  @IsOptional()
  @Matches(/^(IN_STOCK|CUSTOM)$/, { message: 'type 非法' })
  type?: ProductType;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  categoryId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  brandId?: string;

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

export class SetProductStatusDto {
  @IsString()
  @Matches(/^(DRAFT|SCHEDULED|PUBLISHED|ARCHIVED)$/, {
    message: 'status 非法',
  })
  status!: PublishStatus;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  publishAt?: string;
}

// ---------- 多语言译文(EDITOR+) ----------
// locale 码:BCP-47 简码,如 en / ja / es / zh-CN。
const LOCALE_RE = /^[a-z]{2}(-[A-Za-z0-9]{2,8})?$/;

export class SetTranslationsDto {
  @IsString()
  @Matches(LOCALE_RE, { message: 'locale 必须是 BCP-47 简码(如 en / zh-CN)' })
  locale!: string;

  // fields 只接受白名单键(title/description),其余键在 service 层过滤丢弃。
  // 这里只校验为对象;键白名单 + 值类型/限长由 service 层处理。
  @IsObject()
  fields!: Record<string, string>;
}

// ---------- 询价(前台公开) ----------
export class CreateQuoteItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  productId!: string;

  // P1-1:qty 上限,防超大整数进入后续 Decimal 乘法 / 放大滥用。
  @IsInt()
  @Min(1, { message: 'qty 必须是正整数' })
  @Max(1_000_000, { message: 'qty 超出上限(<=1,000,000)' })
  qty!: number;
}

// P1-1:/site/quotes 是公开未认证写接口,所有字段加长度/数量上限,防存储型 DoS / 垃圾灌注。
export class CreateQuoteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  buyerName!: string;

  @IsEmail()
  @MaxLength(254)
  buyerEmail!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  incoterm!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  currency?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'items 不能为空' })
  @ArrayMaxSize(50, { message: 'items 数量超出上限(<=50)' })
  @ValidateNested({ each: true })
  @Type(() => CreateQuoteItemDto)
  items!: CreateQuoteItemDto[];
}

// ---------- 出报价(后台) ----------
export class QuotePricingItemDto {
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @IsString()
  @Matches(DECIMAL_RE, { message: 'unitPrice 必须是非负十进制(最多 2 位小数)' })
  unitPrice!: string;
}

export class QuotePricingDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'items 不能为空' })
  @ValidateNested({ each: true })
  @Type(() => QuotePricingItemDto)
  items!: QuotePricingItemDto[];

  // Incoterms 费用项(可选;不传则退化为纯货值)
  @IsOptional()
  @IsString()
  @Matches(DECIMAL_RE, { message: 'freight 必须是非负十进制(最多 2 位小数)' })
  freight?: string;

  @IsOptional()
  @IsString()
  @Matches(/^0(\.\d{1,6})?$/, { message: 'insuranceRate 必须是 [0,1) 的小数' })
  insuranceRate?: string;

  @IsOptional()
  @IsString()
  @Matches(/^0(\.\d{1,6})?$/, { message: 'dutyRate 必须是 [0,1) 的小数' })
  dutyRate?: string;

  @IsOptional()
  @IsString()
  @Matches(/^0(\.\d{1,6})?$/, { message: 'taxRate 必须是 [0,1) 的小数' })
  taxRate?: string;
}

// ---------- 订单 ----------
export class UpdateOrderDto {
  @IsString()
  @Matches(/^(DRAFT|SUBMITTED|CONFIRMED|SHIPPED|COMPLETED)$/, {
    message: 'status 非法',
  })
  status!: string;
}
