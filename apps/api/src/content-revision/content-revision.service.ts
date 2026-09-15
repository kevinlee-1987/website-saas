import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';
import { resolveModules } from '../theme/modules.util';
import { sanitizeCustomHtml, sanitizeCustomCss } from '../page/custom-html.sanitizer';

// 单一来源:直接再导出契约,不再手抄联合类型 ——
// 之前这里抄了一份,契约加第四类时它不会跟着变,漂移只能靠人眼发现。
export type { RevisionEntityType } from '../../../../contracts/dist/content.contract';
import type { RevisionEntityType } from '../../../../contracts/dist/content.contract';
type DbClient = Prisma.TransactionClient | PrismaService;

@Injectable()
export class ContentRevisionService {
  constructor(private readonly prisma: PrismaService) {}

  snapshot(type: RevisionEntityType, entity: any): Prisma.InputJsonValue {
    const value = type === 'page' ? {
      title: entity.title, slug: entity.slug, content: entity.content, blocks: entity.blocks ?? null,
      renderMode: entity.renderMode, customHtml: entity.customHtml ?? null,
      customCss: entity.customCss ?? null, customTemplateId: entity.customTemplateId ?? null,
      translations: entity.translations ?? null,
    } : type === 'product' ? {
      title: entity.title, slug: entity.slug, description: entity.description ?? null, type: entity.type,
      categoryId: entity.categoryId ?? null, brandId: entity.brandId ?? null, moq: entity.moq ?? null,
      leadTime: entity.leadTime ?? null, images: entity.images ?? null, blocks: entity.blocks ?? null,
      specs: entity.specs ?? null, documents: entity.documents ?? null,
      translations: entity.translations ?? null,
      variants: (entity.variants ?? []).map((variant: any) => ({
        id: variant.id, sku: variant.sku, attrs: variant.attrs,
        basePrice: variant.basePrice.toString(), image: variant.image ?? null,
      })),
    } : type === 'portfolio' ? {
      title: entity.title, slug: entity.slug, summary: entity.summary ?? null,
      client: entity.client ?? null, industry: entity.industry ?? null,
      location: entity.location ?? null, year: entity.year ?? null, scale: entity.scale ?? null,
      coverImage: entity.coverImage ?? null, images: entity.images ?? null,
      content: entity.content, sortOrder: entity.sortOrder ?? 0,
      translations: entity.translations ?? null,
    } : {
      title: entity.title, slug: entity.slug, excerpt: entity.excerpt ?? null,
      author: entity.author ?? null, coverImage: entity.coverImage ?? null,
      content: entity.content, blocks: entity.blocks ?? null, translations: entity.translations ?? null,
      categoryIds: (entity.categories ?? []).map((item: any) => item.id),
      tagIds: (entity.tags ?? []).map((item: any) => item.id),
    };
    return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  }

  record(
    db: DbClient,
    input: { tenantId: string; entityType: RevisionEntityType; entityId: string; version: number;
      actorId?: string; action: string; snapshot: Prisma.InputJsonValue; restoredFromVersion?: number },
  ) {
    return db.contentRevision.create({ data: input });
  }

  async list(ctx: TenantContext, rawType: string, entityId: string) {
    const entityType = this.type(rawType);
    await this.assertOwned(this.prisma, ctx.tenantId, entityType, entityId);
    return {
      items: await this.prisma.contentRevision.findMany({
        where: { tenantId: ctx.tenantId, entityType, entityId },
        orderBy: { version: 'desc' }, take: 100,
        select: { id: true, entityType: true, entityId: true, version: true, action: true,
          actorId: true, restoredFromVersion: true, createdAt: true },
      }),
    };
  }

  async get(ctx: TenantContext, rawType: string, entityId: string, version: number) {
    const entityType = this.type(rawType);
    await this.assertOwned(this.prisma, ctx.tenantId, entityType, entityId);
    const revision = await this.prisma.contentRevision.findFirst({
      where: { tenantId: ctx.tenantId, entityType, entityId, version },
    });
    if (!revision) throw new NotFoundException('修订版本不存在');
    return revision;
  }

  async diff(ctx: TenantContext, rawType: string, entityId: string, from: number, to: number) {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < 1) {
      throw new BadRequestException('from/to 必须是正整数版本号');
    }
    const [before, after] = await Promise.all([
      this.get(ctx, rawType, entityId, from), this.get(ctx, rawType, entityId, to),
    ]);
    const left = before.snapshot as Record<string, unknown>;
    const right = after.snapshot as Record<string, unknown>;
    const changedFields = [...new Set([...Object.keys(left), ...Object.keys(right)])]
      .filter((key) => JSON.stringify(left[key]) !== JSON.stringify(right[key]));
    return { from, to, changedFields, before: left, after: right };
  }

  async restore(ctx: TenantContext, rawType: string, entityId: string, version: number) {
    const entityType = this.type(rawType);
    const revision = await this.get(ctx, entityType, entityId, version);
    const snapshot = revision.snapshot as Record<string, any>;
    return this.prisma.$transaction(async (tx) => {
      await this.assertOwned(tx, ctx.tenantId, entityType, entityId);
      let entity: any;
      if (entityType === 'page') {
        await tx.$queryRaw`SELECT "id" FROM "Page" WHERE "id" = ${entityId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
        const current = await tx.page.findFirstOrThrow({ where: { id: entityId, tenantId: ctx.tenantId } });
        const custom = [current, snapshot].some((value) =>
          value.renderMode === 'custom' || value.customHtml || value.customCss || value.customTemplateId);
        if (custom && ctx.role !== 'ADMIN' && ctx.role !== 'OWNER') {
          throw new ForbiddenException('自定义 HTML 页仅 ADMIN 及以上可恢复');
        }
        entity = await tx.page.update({ where: { id: entityId }, data: {
          title: snapshot.title, slug: snapshot.slug, content: snapshot.content,
          blocks: snapshot.blocks ?? Prisma.JsonNull, renderMode: snapshot.renderMode,
          customHtml: snapshot.customHtml == null ? null : sanitizeCustomHtml(snapshot.customHtml),
          customCss: snapshot.customCss == null ? null : sanitizeCustomCss(snapshot.customCss),
          customTemplateId: await this.validTemplateId(tx, snapshot.customTemplateId),
          translations: snapshot.translations ?? Prisma.JsonNull, revisionVersion: { increment: 1 },
        } });
      } else if (entityType === 'product') {
        const [categories, brands] = await Promise.all([
          snapshot.categoryId ? tx.category.count({ where: { id: snapshot.categoryId, tenantId: ctx.tenantId } }) : 0,
          snapshot.brandId ? tx.brand.count({ where: { id: snapshot.brandId, tenantId: ctx.tenantId } }) : 0,
        ]);
        await tx.product.update({ where: { id: entityId }, data: {
          title: snapshot.title, slug: snapshot.slug, description: snapshot.description ?? null,
          type: snapshot.type, categoryId: categories ? snapshot.categoryId : null,
          brandId: brands ? snapshot.brandId : null, moq: snapshot.moq ?? null,
          leadTime: snapshot.leadTime ?? null, images: snapshot.images ?? Prisma.JsonNull,
          blocks: snapshot.blocks ?? Prisma.JsonNull, specs: snapshot.specs ?? Prisma.JsonNull,
          documents: snapshot.documents ?? Prisma.JsonNull,
          translations: snapshot.translations ?? Prisma.JsonNull, revisionVersion: { increment: 1 },
        } });
        await tx.productVariant.deleteMany({ where: { productId: entityId } });
        const variants = Array.isArray(snapshot.variants) ? snapshot.variants : [];
        if (variants.length) await tx.productVariant.createMany({ data: variants.map((item: any) => ({
          productId: entityId, sku: item.sku, attrs: item.attrs ?? {},
          basePrice: item.basePrice, image: item.image ?? null,
        })) });
        entity = await tx.product.findUniqueOrThrow({ where: { id: entityId }, include: { variants: true } });
      } else if (entityType === 'portfolio') {
        entity = await tx.portfolioItem.update({ where: { id: entityId }, data: {
          title: snapshot.title, slug: snapshot.slug, summary: snapshot.summary ?? null,
          client: snapshot.client ?? null, industry: snapshot.industry ?? null,
          location: snapshot.location ?? null, year: snapshot.year ?? null,
          scale: snapshot.scale ?? null, coverImage: snapshot.coverImage ?? null,
          images: snapshot.images ?? Prisma.JsonNull, content: snapshot.content ?? '',
          sortOrder: typeof snapshot.sortOrder === 'number' ? snapshot.sortOrder : 0,
          translations: snapshot.translations ?? Prisma.JsonNull,
          revisionVersion: { increment: 1 },
        } });
      } else {
        const [categories, tags] = await Promise.all([
          tx.postCategory.findMany({ where: { tenantId: ctx.tenantId, id: { in: this.ids(snapshot.categoryIds) } }, select: { id: true } }),
          tx.tag.findMany({ where: { tenantId: ctx.tenantId, id: { in: this.ids(snapshot.tagIds) } }, select: { id: true } }),
        ]);
        entity = await tx.post.update({ where: { id: entityId }, data: {
          title: snapshot.title, slug: snapshot.slug, excerpt: snapshot.excerpt ?? null,
          author: snapshot.author ?? null, coverImage: snapshot.coverImage ?? null,
          content: snapshot.content, blocks: snapshot.blocks ?? Prisma.JsonNull,
          translations: snapshot.translations ?? Prisma.JsonNull,
          categories: { set: categories }, tags: { set: tags }, revisionVersion: { increment: 1 },
        }, include: { categories: { select: { id: true } }, tags: { select: { id: true } } } });
      }
      const restoredSnapshot = this.snapshot(entityType, entity);
      await this.record(tx, { tenantId: ctx.tenantId, entityType, entityId,
        version: entity.revisionVersion, actorId: ctx.userId, action: 'RESTORE',
        restoredFromVersion: version, snapshot: restoredSnapshot });
      return { entityType, entityId, version: entity.revisionVersion, restoredFromVersion: version };
    });
  }

  type(value: string): RevisionEntityType {
    if (
      value === 'page' ||
      value === 'product' ||
      value === 'post' ||
      value === 'portfolio'
    ) {
      return value;
    }
    throw new BadRequestException('entityType 必须是 page/product/post/portfolio');
  }

  private async assertOwned(db: DbClient, tenantId: string, type: RevisionEntityType, id: string) {
    const site = await db.site.findFirst({ where: { tenantId }, orderBy: { createdAt: 'asc' }, select: { modules: true } });
    const required = { page: 'pages', product: 'products', post: 'blog', portfolio: 'portfolio' } as const;
    if (!site || !resolveModules(site.modules).includes(required[type])) {
      throw new ForbiddenException('该模块未启用');
    }
    const entity = type === 'page'
      ? await db.page.findFirst({ where: { id, tenantId }, select: { id: true } })
      : type === 'product'
        ? await db.product.findFirst({ where: { id, tenantId }, select: { id: true } })
        : type === 'portfolio'
          // 回收站里的案例也允许看历史/恢复内容版本 —— 那是两件事,
          // 不放 deletedAt 条件,否则误删后连历史都查不到。
          ? await db.portfolioItem.findFirst({ where: { id, tenantId }, select: { id: true } })
          : await db.post.findFirst({ where: { id, tenantId }, select: { id: true } });
    if (!entity) throw new NotFoundException('内容不存在');
  }

  private async validTemplateId(db: DbClient, value: unknown): Promise<string | null> {
    if (typeof value !== 'string') return null;
    return await db.customTemplate.count({ where: { id: value } }) ? value : null;
  }

  private ids(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  }
}
