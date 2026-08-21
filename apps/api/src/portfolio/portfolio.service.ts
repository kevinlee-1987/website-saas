import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ContentRevisionService } from '../content-revision/content-revision.service';
import type { TenantContext } from '../common/contract.types';
import type { ResolvedTenant } from '../common/request.types';
import { assertPublishTransition } from '../common/publish-state';
import { SrcsetService } from '../media/srcset.service';
import {
  PortfolioListQueryDto,
  SetPortfolioStatusDto,
  UpsertPortfolioItemDto,
} from './dto';
import type {
  PortfolioIndustryStat,
  PortfolioItemDto,
  PortfolioList,
  PublicPortfolioDetail,
  PublicPortfolioListItem,
} from './portfolio.types';

const P2002 = 'P2002';
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

// 图片 url 白名单:站内 / 或 http(s)。与 blog 封面同口径。
const URL_RE = /^(\/|https?:\/\/)/i;
const URL_MAX = 500;
const MAX_IMAGES = 30;

function sanitizeUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (!URL_RE.test(value)) return null;
  return value.length > URL_MAX ? value.slice(0, URL_MAX) : value;
}

// 图集:逐个过白名单,丢非法项,封顶数量。
function sanitizeImages(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out = value
    .map((v) => sanitizeUrl(v))
    .filter((v): v is string => v !== null)
    .slice(0, MAX_IMAGES);
  return out;
}

// 可译字段白名单 + 限长(覆盖式保存前收口,防灌注)。
const TRANSLATABLE = { title: 300, summary: 600, content: 50_000 } as const;

// 案例 / 工程业绩服务。
//
// 发布语义与 Page/Product/Post 一致:发布时冻结 publishedSnapshot + publishedSlug,
// 之后继续编辑工作副本不影响线上,重新发布才替换 —— 公开读一律消费快照。
// 尚未接入 ContentRevision 版本历史(那是 page/product/post 三类的闭合联合,
// 加第四类要改契约);已在 TODO 记为后续项。
@Injectable()
export class PortfolioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly srcsets: SrcsetService,
    private readonly revisions: ContentRevisionService,
  ) {}

  // ---------- 后台 CRUD ----------

  async list(
    ctx: TenantContext,
    q: PortfolioListQueryDto = {},
  ): Promise<PortfolioList<PortfolioItemDto>> {
    const page = Math.max(1, q.page ?? 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, q.pageSize ?? DEFAULT_PAGE_SIZE));

    const where: Prisma.PortfolioItemWhereInput = {
      tenantId: ctx.tenantId,
      // 默认排除回收站;deleted=true 时只看回收站。
      deletedAt: q.deleted ? { not: null } : null,
      ...(q.status ? { status: q.status } : {}),
      ...(q.industry ? { industry: q.industry } : {}),
    };
    if (q.q) {
      const kw = q.q.trim().slice(0, 100);
      if (kw) {
        where.OR = [
          { title: { contains: kw, mode: 'insensitive' } },
          { client: { contains: kw, mode: 'insensitive' } },
          { industry: { contains: kw, mode: 'insensitive' } },
          { slug: { contains: kw, mode: 'insensitive' } },
        ];
      }
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.portfolioItem.findMany({
        where,
        orderBy: [{ sortOrder: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.portfolioItem.count({ where }),
    ]);

    return { items: rows.map((r) => this.toDto(r)), total, page, pageSize };
  }

  async get(ctx: TenantContext, id: string): Promise<PortfolioItemDto> {
    const row = await this.prisma.portfolioItem.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!row) throw new NotFoundException('案例不存在');
    return this.toDto(row);
  }

  async create(
    ctx: TenantContext,
    dto: UpsertPortfolioItemDto,
  ): Promise<PortfolioItemDto> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.portfolioItem.create({
          data: {
            tenantId: ctx.tenantId,
            ...this.writableFields(dto),
            revisionVersion: 1,
          },
        });
        // 建的时候就落第 1 版:没有基线的话,第一次编辑后就再也回不到最初的样子。
        await this.revisions.record(tx, {
          tenantId: ctx.tenantId,
          entityType: 'portfolio',
          entityId: created.id,
          version: created.revisionVersion,
          actorId: ctx.userId,
          action: 'CREATE',
          snapshot: this.revisions.snapshot('portfolio', created),
        });
        return created;
      });
      return this.toDto(row);
    } catch (e) {
      this.handleUnique(e);
    }
  }

  // PATCH = 局部更新:只写**显式传了**的字段。
  // (曾经用整份 writableFields 覆盖,导致「只改标题」会把 industry/sortOrder 等一并清空。)
  async update(
    ctx: TenantContext,
    id: string,
    dto: UpsertPortfolioItemDto,
  ): Promise<PortfolioItemDto> {
    await this.assertOwned(ctx, id);
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.portfolioItem.update({
          where: { id },
          data: { ...this.patchFields(dto), revisionVersion: { increment: 1 } },
        });
        await this.revisions.record(tx, {
          tenantId: ctx.tenantId,
          entityType: 'portfolio',
          entityId: id,
          version: updated.revisionVersion,
          actorId: ctx.userId,
          action: 'EDIT',
          snapshot: this.revisions.snapshot('portfolio', updated),
        });
        return updated;
      });
      return this.toDto(row);
    } catch (e) {
      this.handleUnique(e);
    }
  }

  // 软删除进回收站;已在回收站的再删 → 幂等返回。
  async remove(ctx: TenantContext, id: string): Promise<{ deleted: true }> {
    await this.assertOwned(ctx, id);
    // 只置 deletedAt(与文章回收站同口径):公开读一律带 deletedAt: null,
    // 所以进回收站即刻下线;恢复后不必重新发布就回到原状态。
    // 代价是 slug 仍被该行占着 —— 想复用同名 slug 需先彻底删除或改名,这点与文章一致。
    await this.prisma.portfolioItem.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { deleted: true };
  }

  async restore(ctx: TenantContext, id: string): Promise<PortfolioItemDto> {
    const row = await this.prisma.portfolioItem.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!row) throw new NotFoundException('案例不存在');
    if (!row.deletedAt) return this.toDto(row);
    const restored = await this.prisma.portfolioItem.update({
      where: { id },
      data: { deletedAt: null },
    });
    return this.toDto(restored);
  }

  // ---------- 发布状态机 ----------

  async setStatus(
    ctx: TenantContext,
    id: string,
    dto: SetPortfolioStatusDto,
  ): Promise<PortfolioItemDto> {
    const row = await this.prisma.portfolioItem.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!row) throw new NotFoundException('案例不存在');
    if (row.deletedAt) {
      throw new ConflictException('回收站中的案例不可改状态,请先恢复');
    }

    assertPublishTransition(row.status, dto.status);

    const data: Prisma.PortfolioItemUpdateInput = { status: dto.status };

    if (dto.status === 'SCHEDULED') {
      if (!dto.publishAt) {
        throw new BadRequestException('SCHEDULED 必须提供 publishAt');
      }
      const when = new Date(dto.publishAt);
      if (Number.isNaN(when.getTime())) {
        throw new BadRequestException('publishAt 不是合法时间');
      }
      data.publishedAt = when;
    } else if (dto.status === 'PUBLISHED') {
      data.publishedAt = new Date();
      // 冻结快照 + 固定公开 slug:发布后继续编辑不改动线上。
      data.publishedSlug = row.slug;
      data.publishedSnapshot = this.snapshot(row);
      // 记下线上跑的是哪一版 —— 与 page/product/post 同口径,
      // 后台才能显示"当前线上是第 N 版",而不是只有一份没有出处的快照。
      data.publishedRevisionVersion = row.revisionVersion;
    } else {
      // 回草稿 / 归档:下线,清掉公开快照与 slug。
      data.publishedAt = null;
      data.publishedSlug = null;
      data.publishedSnapshot = Prisma.DbNull;
      data.publishedRevisionVersion = null;
    }

    try {
      const updated = await this.prisma.portfolioItem.update({ where: { id }, data });
      return this.toDto(updated);
    } catch (e) {
      this.handleUnique(e);
    }
  }

  // ---------- 多语言 ----------

  async setTranslations(
    ctx: TenantContext,
    id: string,
    locale: string,
    fields: Record<string, unknown>,
  ): Promise<PortfolioItemDto> {
    const row = await this.prisma.portfolioItem.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!row) throw new NotFoundException('案例不存在');

    const cleaned: Record<string, string> = {};
    for (const [key, max] of Object.entries(TRANSLATABLE)) {
      const v = fields[key];
      if (typeof v !== 'string') continue;
      cleaned[key] = v.length > max ? v.slice(0, max) : v;
    }

    const current = this.normalizeTranslations(row.translations);
    const next = { ...current, [locale]: cleaned };

    const updated = await this.prisma.portfolioItem.update({
      where: { id },
      data: { translations: next as unknown as Prisma.InputJsonValue },
    });
    return this.toDto(updated);
  }

  // ---------- 公开读(消费发布快照) ----------

  async listPublic(
    resolved: ResolvedTenant,
    opts: { page?: number; pageSize?: number; industry?: string; lang?: string },
  ): Promise<PortfolioList<PublicPortfolioListItem>> {
    const page = Math.max(1, opts.page ?? 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, opts.pageSize ?? DEFAULT_PAGE_SIZE));

    const where: Prisma.PortfolioItemWhereInput = {
      tenantId: resolved.tenantId,
      status: 'PUBLISHED',
      deletedAt: null,
      ...(opts.industry ? { industry: opts.industry } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.portfolioItem.findMany({
        where,
        orderBy: [{ sortOrder: 'desc' }, { publishedAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.portfolioItem.count({ where }),
    ]);

    const items = rows.map((r) => {
      const effective = this.publishedEntity(r);
      const dto = this.applyLang(this.toDto(effective), r.translations, opts.lang);
      return this.toListItem(dto);
    });

    // 节点 7.3:封面补响应式 srcset(一次批量查询)。
    const covers = await this.srcsets.forUrls(
      resolved.tenantId,
      items.map((i) => i.coverImage),
    );
    for (const item of items) {
      const set = item.coverImage ? covers.get(item.coverImage) : undefined;
      if (set) item.coverImageSrcset = set;
    }

    return { items, total, page, pageSize };
  }

  async getPublicBySlug(
    resolved: ResolvedTenant,
    slug: string,
    lang?: string,
  ): Promise<PublicPortfolioDetail> {
    const row = await this.prisma.portfolioItem.findFirst({
      where: {
        tenantId: resolved.tenantId,
        publishedSlug: slug,
        status: 'PUBLISHED',
        deletedAt: null,
      },
      include: { seoMeta: true },
    });
    if (!row) throw new NotFoundException('案例不存在');

    const effective = this.publishedEntity(row);
    const dto = this.applyLang(this.toDto(effective), row.translations, lang);
    return {
      ...dto,
      coverImageSrcset: await this.srcsets.forUrl(resolved.tenantId, dto.coverImage),
      seo: row.seoMeta ? this.toSeoDto(row.seoMeta) : undefined,
    };
  }

  // 已发布案例的行业聚合,供公开列表做筛选(不需要单独维护字典)。
  async listPublicIndustries(
    resolved: ResolvedTenant,
  ): Promise<PortfolioIndustryStat[]> {
    const rows = await this.prisma.portfolioItem.groupBy({
      by: ['industry'],
      where: {
        tenantId: resolved.tenantId,
        status: 'PUBLISHED',
        deletedAt: null,
        industry: { not: null },
      },
      _count: { _all: true },
    });
    return rows
      .filter((r) => !!r.industry)
      .map((r) => ({ industry: r.industry as string, count: r._count._all }))
      .sort((a, b) => b.count - a.count);
  }

  // ---------- 内部 ----------

  // 新建:未传的可选字段落默认值。
  private writableFields(dto: UpsertPortfolioItemDto) {
    return {
      title: dto.title,
      slug: dto.slug,
      summary: dto.summary ?? null,
      client: dto.client ?? null,
      industry: dto.industry ?? null,
      location: dto.location ?? null,
      year: dto.year ?? null,
      scale: dto.scale ?? null,
      coverImage: sanitizeUrl(dto.coverImage),
      images: (sanitizeImages(dto.images) ?? []) as unknown as Prisma.InputJsonValue,
      content: dto.content ?? '',
      sortOrder: dto.sortOrder ?? 0,
    };
  }

  // 局部更新:只挑显式传了的键。传 null/'' 才是"清空",不传 = 不动。
  private patchFields(dto: UpsertPortfolioItemDto): Prisma.PortfolioItemUpdateInput {
    const data: Prisma.PortfolioItemUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.slug !== undefined) data.slug = dto.slug;
    if (dto.summary !== undefined) data.summary = dto.summary || null;
    if (dto.client !== undefined) data.client = dto.client || null;
    if (dto.industry !== undefined) data.industry = dto.industry || null;
    if (dto.location !== undefined) data.location = dto.location || null;
    if (dto.year !== undefined) data.year = dto.year ?? null;
    if (dto.scale !== undefined) data.scale = dto.scale || null;
    if (dto.coverImage !== undefined) data.coverImage = sanitizeUrl(dto.coverImage);
    if (dto.images !== undefined) {
      data.images = (sanitizeImages(dto.images) ?? []) as unknown as Prisma.InputJsonValue;
    }
    if (dto.content !== undefined) data.content = dto.content;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    return data;
  }

  private async assertOwned(ctx: TenantContext, id: string): Promise<void> {
    const exists = await this.prisma.portfolioItem.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('案例不存在');
  }

  // 发布快照:只存对公开读有意义的字段。
  private snapshot(entity: {
    title: string;
    slug: string;
    summary: string | null;
    client: string | null;
    industry: string | null;
    location: string | null;
    year: number | null;
    scale: string | null;
    coverImage: string | null;
    images: Prisma.JsonValue;
    content: string;
    translations: Prisma.JsonValue;
    sortOrder: number;
  }): Prisma.InputJsonValue {
    return {
      title: entity.title,
      slug: entity.slug,
      summary: entity.summary,
      client: entity.client,
      industry: entity.industry,
      location: entity.location,
      year: entity.year,
      scale: entity.scale,
      coverImage: entity.coverImage,
      images: entity.images ?? [],
      content: entity.content,
      translations: entity.translations ?? null,
      sortOrder: entity.sortOrder,
    } as unknown as Prisma.InputJsonValue;
  }

  // 公开读一律消费快照;没有快照(历史数据)才回落到工作副本。
  private publishedEntity<T extends { publishedSnapshot?: Prisma.JsonValue }>(
    entity: T,
  ): T {
    return entity.publishedSnapshot
      ? { ...entity, ...(entity.publishedSnapshot as Record<string, unknown>) }
      : entity;
  }

  private normalizeTranslations(
    raw: Prisma.JsonValue,
  ): Record<string, Record<string, string>> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, Record<string, string>> = {};
    for (const [locale, fields] of Object.entries(raw as Record<string, unknown>)) {
      if (!fields || typeof fields !== 'object' || Array.isArray(fields)) continue;
      const inner: Record<string, string> = {};
      for (const [k, v] of Object.entries(fields as Record<string, unknown>)) {
        if (typeof v === 'string' && k in TRANSLATABLE) inner[k] = v;
      }
      out[locale] = inner;
    }
    return out;
  }

  // 按 lang 覆盖可译字段;无该语言译文则返回原文。
  private applyLang(
    dto: PortfolioItemDto,
    rawTranslations: Prisma.JsonValue,
    lang?: string,
  ): PortfolioItemDto {
    if (!lang) return dto;
    const all = this.normalizeTranslations(rawTranslations);
    const t = all[lang];
    if (!t) return dto;
    return {
      ...dto,
      title: t.title ?? dto.title,
      summary: t.summary ?? dto.summary,
      content: t.content ?? dto.content,
    };
  }

  private toListItem(dto: PortfolioItemDto): PublicPortfolioListItem {
    const {
      content: _content,
      translations: _translations,
      deletedAt: _deletedAt,
      seoMetaId: _seoMetaId,
      ...rest
    } = dto;
    return rest;
  }

  private toDto(row: any): PortfolioItemDto {
    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      summary: row.summary ?? undefined,
      client: row.client ?? undefined,
      industry: row.industry ?? undefined,
      location: row.location ?? undefined,
      year: row.year ?? undefined,
      scale: row.scale ?? undefined,
      // 读出再过一遍白名单:防 DB 脏数据(历史写入/直改库)外泄到公开站点。
      coverImage: sanitizeUrl(row.coverImage) ?? undefined,
      images: sanitizeImages(row.images) ?? undefined,
      content: row.content ?? '',
      status: row.status,
      translations: this.normalizeTranslations(row.translations),
      sortOrder: row.sortOrder ?? 0,
      publishedAt: row.publishedAt ? new Date(row.publishedAt).toISOString() : undefined,
      seoMetaId: row.seoMetaId ?? undefined,
      deletedAt: row.deletedAt ? new Date(row.deletedAt).toISOString() : undefined,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    };
  }

  private toSeoDto(seo: any) {
    return {
      metaTitle: seo.metaTitle ?? undefined,
      metaDesc: seo.metaDesc ?? undefined,
      ogImage: seo.ogImage ?? undefined,
      canonicalUrl: seo.canonicalUrl ?? undefined,
      noIndex: seo.noIndex ?? false,
      jsonLd: seo.jsonLd ?? undefined,
      hreflang: Array.isArray(seo.hreflang) ? seo.hreflang : undefined,
    };
  }

  private handleUnique(e: unknown): never {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === P2002
    ) {
      throw new ConflictException('slug 已被占用');
    }
    throw e;
  }
}
