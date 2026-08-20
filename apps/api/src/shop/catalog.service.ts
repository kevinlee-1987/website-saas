import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SrcsetService } from '../media/srcset.service';
import { sanitizeImages } from './images-sanitize';
import { sanitizeSpecs, sanitizeDocuments } from './specs-sanitize';
import { sanitizeBlocks } from '../page/blocks.sanitizer';
import type { TenantContext } from '../common/contract.types';
import type { ResolvedTenant } from '../common/request.types';
import { assertPublishTransition } from '../common/publish-state';
import {
  ProductListQueryDto,
  SetProductStatusDto,
  SetTranslationsDto,
  UpsertCategoryDto,
  UpsertProductDto,
} from './dto';
import type {
  CategoryDto,
  ProductDto,
  PublicList,
  PublicProductDetail,
  TranslationsMap,
} from './shop.types';
import {
  applyLang,
  buildVariantCreate,
  isUniqueViolation,
  readTranslations,
  sanitizeTranslationFields,
  toCategoryDto,
  toProductDto,
  toSeoMetaDto,
} from './shop.mappers';
import { EntitlementService } from '../billing/entitlement.service';
import { ContentRevisionService } from '../content-revision/content-revision.service';

// Catalog 子域:分类 + 产品 + 变体 + 发布状态机 + 译文 + 公开前台读。
@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
    private readonly revisions: ContentRevisionService,
    private readonly srcsets: SrcsetService,
  ) {}

  // ============================================================
  // 分类
  // ============================================================
  async listCategories(ctx: TenantContext): Promise<CategoryDto[]> {
    const cats = await this.prisma.category.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { name: 'asc' },
    });
    return cats.map((c) => toCategoryDto(c));
  }

  async createCategory(
    ctx: TenantContext,
    dto: UpsertCategoryDto,
  ): Promise<CategoryDto> {
    if (dto.parentId) {
      const parent = await this.prisma.category.findFirst({
        where: { id: dto.parentId, tenantId: ctx.tenantId },
        select: { id: true },
      });
      if (!parent) throw new BadRequestException('parentId 非法或不属于本租户');
    }
    try {
      const created = await this.prisma.category.create({
        data: {
          tenantId: ctx.tenantId,
          name: dto.name,
          slug: dto.slug,
          parentId: dto.parentId ?? null,
        },
      });
      return toCategoryDto(created);
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('分类 slug 在该租户内已存在');
      }
      throw e;
    }
  }

  async updateCategory(
    ctx: TenantContext,
    id: string,
    dto: UpsertCategoryDto,
  ): Promise<CategoryDto> {
    const exist = await this.prisma.category.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!exist) throw new NotFoundException('分类不存在');
    if (dto.parentId) {
      if (dto.parentId === id) throw new BadRequestException('父分类不能是自己');
      const parent = await this.prisma.category.findFirst({
        where: { id: dto.parentId, tenantId: ctx.tenantId },
        select: { id: true },
      });
      if (!parent) throw new BadRequestException('parentId 非法或不属于本租户');
    }
    try {
      const updated = await this.prisma.category.update({
        where: { id },
        data: { name: dto.name, slug: dto.slug, parentId: dto.parentId ?? null },
      });
      return toCategoryDto(updated);
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('分类 slug 在该租户内已存在');
      }
      throw e;
    }
  }

  // 删除分类:先把关联产品 categoryId 置空、子分类 parentId 置空(不丢产品),再删。
  async deleteCategory(ctx: TenantContext, id: string): Promise<{ id: string }> {
    const exist = await this.prisma.category.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!exist) throw new NotFoundException('分类不存在');
    await this.prisma.$transaction([
      this.prisma.product.updateMany({
        where: { tenantId: ctx.tenantId, categoryId: id },
        data: { categoryId: null },
      }),
      this.prisma.category.updateMany({
        where: { tenantId: ctx.tenantId, parentId: id },
        data: { parentId: null },
      }),
      this.prisma.category.delete({ where: { id } }),
    ]);
    return { id };
  }

  // ============================================================
  // 产品
  // ============================================================
  // 后台产品列表:筛选(状态/类型/分类/品牌)+ 搜索 + 排序 + 分页 + 回收站。
  // 默认排除回收站(deletedAt 非空);deleted=true 时只返回回收站项。
  async listProducts(
    ctx: TenantContext,
    q: ProductListQueryDto = {},
  ): Promise<PublicList<ProductDto>> {
    const page = Math.max(1, parseInt(q.page ?? '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(q.pageSize ?? '20', 10) || 20));
    const deleted = q.deleted === 'true';
    const search = q.q?.trim();

    const where: Prisma.ProductWhereInput = {
      tenantId: ctx.tenantId,
      deletedAt: deleted ? { not: null } : null,
      ...(q.status ? { status: q.status } : {}),
      ...(q.type ? { type: q.type } : {}),
      ...(q.categoryId ? { categoryId: q.categoryId } : {}),
      ...(q.brandId ? { brandId: q.brandId } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { slug: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const sort = q.sort === 'title' ? 'title' : 'createdAt';
    const dir = q.dir === 'asc' ? 'asc' : 'desc';

    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy: { [sort]: dir },
        include: { variants: true },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items: products.map((p) => toProductDto(p)), total, page, pageSize };
  }

  async getProduct(ctx: TenantContext, id: string): Promise<ProductDto> {
    const product = await this.prisma.product.findFirst({
      where: { id, tenantId: ctx.tenantId },
      include: { variants: true },
    });
    if (!product) throw new NotFoundException('产品不存在');
    return toProductDto(product);
  }

  async createProduct(
    ctx: TenantContext,
    dto: UpsertProductDto,
  ): Promise<ProductDto> {
    await this.assertCategory(ctx, dto.categoryId);
    await this.assertBrand(ctx, dto.brandId);
    const variants = buildVariantCreate(dto);
    const images = dto.images !== undefined ? sanitizeImages(dto.images) : undefined;
    const blocks = sanitizeBlocks(dto.blocks);
    const specs = dto.specs !== undefined ? sanitizeSpecs(dto.specs) : undefined;
    const documents =
      dto.documents !== undefined ? sanitizeDocuments(dto.documents) : undefined;

    try {
      const created = await this.entitlements.withCreatePermit(
        ctx.tenantId,
        'products',
        async (tx) => {
          const product = await tx.product.create({ data: {
          tenantId: ctx.tenantId,
          title: dto.title,
          slug: dto.slug,
          description: dto.description ?? null,
          type: dto.type ?? 'IN_STOCK',
          categoryId: dto.categoryId ?? null,
          brandId: dto.brandId ?? null,
          moq: dto.moq ?? null,
          leadTime: dto.leadTime ?? null,
          ...(images !== undefined ? { images: images as Prisma.InputJsonValue } : {}),
          ...(blocks !== undefined
            ? { blocks: blocks as unknown as Prisma.InputJsonValue }
            : {}),
          ...(specs !== undefined
            ? { specs: specs as unknown as Prisma.InputJsonValue }
            : {}),
          ...(documents !== undefined
            ? { documents: documents as unknown as Prisma.InputJsonValue }
            : {}),
          revisionVersion: 1,
          variants: { create: variants },
          },
          include: { variants: true },
          });
          await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'product',
            entityId: product.id, version: 1, actorId: ctx.userId, action: 'CREATE',
            snapshot: this.revisions.snapshot('product', product) });
          return product;
        },
      );
      return toProductDto(created);
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('产品 slug 在该租户内已存在');
      }
      throw e;
    }
  }

  async updateProduct(
    ctx: TenantContext,
    id: string,
    dto: UpsertProductDto,
  ): Promise<ProductDto> {
    const existing = await this.prisma.product.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('产品不存在');

    await this.assertCategory(ctx, dto.categoryId);
    await this.assertBrand(ctx, dto.brandId);
    const variants = buildVariantCreate(dto);
    const images = dto.images !== undefined ? sanitizeImages(dto.images) : undefined;
    const blocks = sanitizeBlocks(dto.blocks);
    const specs = dto.specs !== undefined ? sanitizeSpecs(dto.specs) : undefined;
    const documents =
      dto.documents !== undefined ? sanitizeDocuments(dto.documents) : undefined;

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        await tx.product.update({
          where: { id },
          data: {
            title: dto.title,
            slug: dto.slug,
            description: dto.description ?? null,
            type: dto.type ?? 'IN_STOCK',
            categoryId: dto.categoryId ?? null,
            brandId: dto.brandId ?? null,
            moq: dto.moq ?? null,
            leadTime: dto.leadTime ?? null,
            ...(images !== undefined
              ? { images: images as Prisma.InputJsonValue }
              : {}),
            ...(blocks !== undefined
              ? { blocks: blocks as unknown as Prisma.InputJsonValue }
              : {}),
            ...(specs !== undefined
              ? { specs: specs as unknown as Prisma.InputJsonValue }
              : {}),
            ...(documents !== undefined
              ? { documents: documents as unknown as Prisma.InputJsonValue }
              : {}),
            revisionVersion: { increment: 1 },
          },
        });
        await tx.productVariant.deleteMany({ where: { productId: id } });
        if (variants.length > 0) {
          await tx.productVariant.createMany({
            data: variants.map((v) => ({ ...v, productId: id })),
          });
        }
        const product = await tx.product.findUniqueOrThrow({
          where: { id },
          include: { variants: true },
        });
        await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'product', entityId: id,
          version: product.revisionVersion, actorId: ctx.userId, action: 'EDIT',
          snapshot: this.revisions.snapshot('product', product) });
        return product;
      });
      return toProductDto(updated);
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('产品 slug 在该租户内已存在');
      }
      throw e;
    }
  }

  async setProductStatus(
    ctx: TenantContext,
    id: string,
    dto: SetProductStatusDto,
  ): Promise<ProductDto> {
    const product = await this.prisma.product.findFirst({
      where: { id, tenantId: ctx.tenantId },
      include: { variants: true },
    });
    if (!product) throw new NotFoundException('产品不存在');

    const from = product.status;
    const to = dto.status;
    assertPublishTransition(from, to);

    const data: Prisma.ProductUpdateInput = { status: to as any };

    if (to === 'PUBLISHED') {
      data.publishedAt = new Date();
    } else if (to === 'SCHEDULED') {
      if (!dto.publishAt) {
        throw new BadRequestException('SCHEDULED 状态必须提供 publishAt');
      }
      const when = new Date(dto.publishAt);
      if (Number.isNaN(when.getTime())) {
        throw new BadRequestException('publishAt 非法日期');
      }
      data.publishedAt = when;
    } else if (to === 'DRAFT' || to === 'ARCHIVED') {
      data.publishedAt = null;
      data.publishedSlug = null;
      data.publishedSnapshot = Prisma.DbNull;
      data.publishedRevisionVersion = null;
    }

    let updated;
    if (to === 'PUBLISHED') {
      const snapshot = this.revisions.snapshot('product', product);
      updated = await this.prisma.$transaction(async (tx) => {
        let version = product.revisionVersion;
        if (version === 0) {
          const bumped = await tx.product.update({ where: { id }, data: { revisionVersion: { increment: 1 } },
            include: { variants: true } });
          version = bumped.revisionVersion;
          await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'product', entityId: id,
            version, actorId: ctx.userId, action: 'BASELINE', snapshot });
        }
        return tx.product.update({ where: { id }, data: { ...data, publishedSlug: product.slug,
          publishedSnapshot: snapshot, publishedRevisionVersion: version }, include: { variants: true } });
      });
    } else {
      updated = await this.prisma.product.update({ where: { id }, data, include: { variants: true } });
    }
    return toProductDto(updated);
  }

  // 保存某语言译文:覆盖式合并(保留其他语言),只接受白名单键 + 限长。
  async setProductTranslations(
    ctx: TenantContext,
    id: string,
    dto: SetTranslationsDto,
  ): Promise<ProductDto> {
    const product = await this.prisma.product.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true, translations: true },
    });
    if (!product) throw new NotFoundException('产品不存在');

    const cleanFields = sanitizeTranslationFields(dto.fields);
    const current = readTranslations(product.translations);
    const merged: TranslationsMap = {
      ...current,
      [dto.locale]: { ...(current[dto.locale] ?? {}), ...cleanFields },
    };

    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.product.update({ where: { id },
        data: { translations: merged as Prisma.InputJsonValue, revisionVersion: { increment: 1 } },
        include: { variants: true } });
      await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'product', entityId: id,
        version: changed.revisionVersion, actorId: ctx.userId, action: 'TRANSLATION',
        snapshot: this.revisions.snapshot('product', changed) });
      return changed;
    });
    return toProductDto(updated);
  }

  // ============================================================
  // 公开前台读(无需登录;tenant 作用域来自中间件 resolvedTenant)
  // ============================================================
  async listPublicProducts(
    resolved: ResolvedTenant,
    opts: { page: number; pageSize: number; categorySlug?: string; lang?: string },
  ): Promise<PublicList<ProductDto>> {
    const { page, pageSize, categorySlug, lang } = opts;

    let categoryId: string | undefined;
    if (categorySlug) {
      const cat = await this.prisma.category.findFirst({
        where: { tenantId: resolved.tenantId, slug: categorySlug },
        select: { id: true },
      });
      if (!cat) {
        return { items: [], total: 0, page, pageSize };
      }
      categoryId = cat.id;
    }

    const where: Prisma.ProductWhereInput = {
      tenantId: resolved.tenantId,
      status: 'PUBLISHED',
      deletedAt: null,
      ...(categoryId ? { categoryId } : {}),
    };

    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy: { publishedAt: 'desc' },
        include: { variants: true },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);

    const items = products.map((p) =>
      applyLang(toProductDto(this.publishedEntity(p)), lang),
    );
    await this.attachSrcsets(resolved.tenantId, items);

    return {
      items,
      total,
      page,
      pageSize,
    };
  }

  async getPublicProductBySlug(
    resolved: ResolvedTenant,
    slug: string,
    lang?: string,
  ): Promise<PublicProductDetail> {
    const product = await this.prisma.product.findFirst({
      where: { tenantId: resolved.tenantId, publishedSlug: slug, status: 'PUBLISHED', deletedAt: null },
      include: { variants: true, seoMeta: true },
    });
    if (!product) throw new NotFoundException('产品不存在');

    const detail: PublicProductDetail = applyLang(toProductDto(this.publishedEntity(product)), lang);
    await this.attachSrcsets(resolved.tenantId, [detail]);
    if (product.seoMeta) {
      detail.seo = toSeoMetaDto(product.seoMeta);
    }
    return detail;
  }

  // 节点 7.3:给公开产品图补响应式 srcset(与 images 同下标)。
  // 一次批量查询覆盖整页,避免 N+1;查不到派生图的位置留空串,前台回退原图。
  private async attachSrcsets(
    tenantId: string,
    items: { images?: string[]; imageSrcset?: string[] }[],
  ): Promise<void> {
    const all = items.flatMap((i) => i.images ?? []);
    if (!all.length) return;
    const map = await this.srcsets.forUrls(tenantId, all);
    if (!map.size) return;
    for (const item of items) {
      if (!item.images?.length) continue;
      item.imageSrcset = item.images.map((u) => map.get(u) ?? '');
    }
  }

  async listPublicCategories(resolved: ResolvedTenant): Promise<CategoryDto[]> {
    const cats = await this.prisma.category.findMany({
      where: { tenantId: resolved.tenantId },
      orderBy: { name: 'asc' },
    });
    return cats.map((c) => toCategoryDto(c));
  }

  // ============================================================
  private async assertCategory(ctx: TenantContext, categoryId?: string) {
    if (!categoryId) return;
    const cat = await this.prisma.category.findFirst({
      where: { id: categoryId, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!cat) throw new BadRequestException('categoryId 非法或不属于本租户');
  }

  private publishedEntity<T extends { publishedSnapshot?: unknown }>(entity: T): T {
    return entity.publishedSnapshot
      ? { ...entity, ...(entity.publishedSnapshot as Record<string, unknown>) }
      : entity;
  }

  private async assertBrand(ctx: TenantContext, brandId?: string) {
    if (!brandId) return;
    const brand = await this.prisma.brand.findFirst({
      where: { id: brandId, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!brand) throw new BadRequestException('brandId 非法或不属于本租户');
  }

  // ============================================================
  // 软删除(回收站):删除→设 deletedAt;恢复→清空;彻底删除→硬删(仅回收站项)。
  // 默认列表(listProducts/公开端点)排除 deletedAt 非空项。
  // ============================================================
  async softDeleteProduct(ctx: TenantContext, id: string): Promise<{ id: string }> {
    const p = await this.prisma.product.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!p) throw new NotFoundException('产品不存在');
    await this.prisma.product.update({ where: { id }, data: { deletedAt: new Date() } });
    return { id };
  }

  async restoreProduct(ctx: TenantContext, id: string): Promise<ProductDto> {
    const p = await this.prisma.product.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!p) throw new NotFoundException('产品不存在');
    const updated = await this.prisma.product.update({
      where: { id },
      data: { deletedAt: null },
      include: { variants: true },
    });
    return toProductDto(updated);
  }

  async purgeProduct(ctx: TenantContext, id: string): Promise<{ id: string }> {
    const p = await this.prisma.product.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true, deletedAt: true },
    });
    if (!p) throw new NotFoundException('产品不存在');
    if (!p.deletedAt) {
      throw new BadRequestException('请先移入回收站,再彻底删除');
    }
    try {
      await this.prisma.product.delete({ where: { id } });
    } catch (e) {
      // 被询价单引用(QuoteItem FK 限制)→ 不可硬删,保护历史。
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
        throw new ConflictException('该产品已被询价单引用,无法彻底删除(可保留在回收站)');
      }
      throw e;
    }
    return { id };
  }
}
