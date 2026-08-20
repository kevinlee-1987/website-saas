// Shop 子域共享的纯映射/工具函数(无状态、不依赖 PrismaService)。
// 从 ShopService 拆分出来,供 catalog / quote / order 三个 service 复用。
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { sanitizeAttrs } from './attrs-sanitize';
import { sanitizeImages, sanitizeImageUrl } from './images-sanitize';
import { sanitizeSpecs, sanitizeDocuments } from './specs-sanitize';
import { sanitizeBlocks } from '../page/blocks.sanitizer';
import type { UpsertProductDto } from './dto';
import type {
  BrandDto,
  CategoryDto,
  OrderDto,
  OrderStatus,
  ProductDto,
  QuoteDto,
  QuoteStatus,
  SeoMetaDto,
  TranslationsMap,
} from './shop.types';

const Decimal = Prisma.Decimal;

// 产品可译字段白名单 + 限长(纯文本;前端 React 自动转义,不做 CSS/HTML 清洗)。
export const PRODUCT_TRANSLATABLE_FIELDS: Record<string, number> = {
  title: 300,
  description: 8000,
};

export function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}

// 变体构造:attrs 走白名单清洗(用户可控 JSON,防原型污染/XSS);basePrice 转 Decimal。
export function buildVariantCreate(dto: UpsertProductDto) {
  const skuSeen = new Set<string>();
  return dto.variants.map((v) => {
    if (skuSeen.has(v.sku)) {
      throw new BadRequestException(`变体 SKU 重复: ${v.sku}`);
    }
    skuSeen.add(v.sku);
    const attrs = sanitizeAttrs(v.attrs);
    const price = new Decimal(v.basePrice);
    if (price.lt(0)) throw new BadRequestException('basePrice 不得为负');
    return {
      sku: v.sku,
      attrs: attrs as Prisma.InputJsonValue,
      basePrice: price,
      image: v.image !== undefined ? sanitizeImageUrl(v.image) : null,
    };
  });
}

// translations JSON 读出归一为 TranslationsMap(防御非对象/数组脏数据)。
export function readTranslations(raw: unknown): TranslationsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: TranslationsMap = {};
  for (const [locale, fields] of Object.entries(raw as Record<string, unknown>)) {
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) continue;
    const inner: Record<string, string> = {};
    for (const [k, v] of Object.entries(fields as Record<string, unknown>)) {
      if (typeof v === 'string') inner[k] = v;
    }
    out[locale] = inner;
  }
  return out;
}

export function translationsOrUndefined(raw: unknown): TranslationsMap | undefined {
  const map = readTranslations(raw);
  return Object.keys(map).length > 0 ? map : undefined;
}

// 过滤白名单键 + 值类型/限长(纯文本)。非白名单键忽略。
export function sanitizeTranslationFields(
  fields: Record<string, unknown>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, max] of Object.entries(PRODUCT_TRANSLATABLE_FIELDS)) {
    if (!Object.prototype.hasOwnProperty.call(fields, key)) continue;
    const value = fields[key];
    if (typeof value !== 'string') {
      throw new BadRequestException(`译文字段 ${key} 必须是字符串`);
    }
    if (value.length > max) {
      throw new BadRequestException(`译文字段 ${key} 超出长度上限(<=${max})`);
    }
    out[key] = value;
  }
  return out;
}

// 公开读按语言叠加:lang 提供且该语言有译文 → 用译文 title/description 覆盖基础字段。
export function applyLang<T extends ProductDto>(dto: T, lang?: string): T {
  if (!lang) return dto;
  const t = dto.translations?.[lang];
  if (!t) return dto;
  if (typeof t.title === 'string' && t.title.length > 0) dto.title = t.title;
  if (typeof t.description === 'string') dto.description = t.description;
  return dto;
}

export function toCategoryDto(c: any): CategoryDto {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    parentId: c.parentId ?? undefined,
  };
}

export function toBrandDto(b: any): BrandDto {
  return {
    id: b.id,
    name: b.name,
    slug: b.slug,
    logo: sanitizeImageUrl(b.logo) ?? undefined,
    description: b.description ?? undefined,
  };
}

export function toSeoMetaDto(s: any): SeoMetaDto {
  return {
    id: s.id,
    metaTitle: s.metaTitle ?? undefined,
    metaDesc: s.metaDesc ?? undefined,
    ogImage: s.ogImage ?? undefined,
    canonicalUrl: s.canonicalUrl ?? undefined,
    noIndex: s.noIndex ?? undefined,
    jsonLd: (s.jsonLd ?? undefined) as Record<string, unknown> | undefined,
    hreflang: (s.hreflang ?? undefined) as
      | { lang: string; url: string }[]
      | undefined,
  };
}

export function toProductDto(p: any): ProductDto {
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    description: p.description ?? undefined,
    status: p.status,
    type: p.type ?? 'IN_STOCK',
    categoryId: p.categoryId ?? undefined,
    brandId: p.brandId ?? undefined,
    deletedAt: p.deletedAt ? p.deletedAt.toISOString() : undefined,
    moq: p.moq ?? undefined,
    leadTime: p.leadTime ?? undefined,
    // 读出再过一遍 url 白名单:防 DB 脏数据(或历史非数组)从公开端点外泄。无图 → undefined。
    images: sanitizeImages(p.images),
    blocks: sanitizeBlocks(p.blocks),
    specs: sanitizeSpecs(p.specs),
    documents: sanitizeDocuments(p.documents),
    seoMetaId: p.seoMetaId ?? undefined,
    translations: translationsOrUndefined(p.translations),
    publishedAt: p.publishedAt ? p.publishedAt.toISOString() : undefined,
    revisionVersion: p.revisionVersion ?? 0,
    publishedRevisionVersion: p.publishedRevisionVersion ?? undefined,
    hasUnpublishedChanges: (p.revisionVersion ?? 0) > (p.publishedRevisionVersion ?? 0),
    variants: (p.variants ?? []).map((v: any) => ({
      id: v.id,
      sku: v.sku,
      attrs: (v.attrs ?? {}) as Record<string, string>,
      basePrice: v.basePrice.toString(),
      image: sanitizeImageUrl(v.image) ?? undefined,
    })),
  };
}

export function toQuoteDto(q: any): QuoteDto {
  return {
    id: q.id,
    buyerName: q.buyerName,
    buyerEmail: q.buyerEmail,
    incoterm: q.incoterm,
    currency: q.currency,
    status: q.status as QuoteStatus,
    total: q.total !== null && q.total !== undefined ? q.total.toString() : undefined,
    createdAt: q.createdAt.toISOString(),
    items: (q.items ?? []).map((i: any) => ({
      productId: i.productId,
      qty: i.qty,
      unitPrice: i.unitPrice.toString(),
    })),
  };
}

export function toOrderDto(o: any): OrderDto {
  return {
    id: o.id,
    quoteId: o.quoteId,
    status: o.status as OrderStatus,
    total: o.total.toString(),
    createdAt: o.createdAt.toISOString(),
  };
}
