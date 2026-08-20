import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SrcsetService } from '../media/srcset.service';
import type { TenantContext } from '../common/contract.types';
import type { ResolvedTenant } from '../common/request.types';
import { assertPublishTransition } from '../common/publish-state';
import {
  PostListQueryDto,
  SetPostStatusDto,
  SetTranslationsDto,
  UpsertPostCategoryDto,
  UpsertPostDto,
  UpsertTagDto,
} from './dto';
import { sanitizeBlocks } from '../page/blocks.sanitizer';
import { ContentRevisionService } from '../content-revision/content-revision.service';

// Prisma 唯一约束冲突码
const P2002 = 'P2002';

// 公开列表默认/封顶分页
const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 48;

// 封面图 url 白名单:站内 / 或 http(s)。非法 → 丢(返回 null,不写 / 读出归一为 undefined)。
const COVER_URL_RE = /^(\/|https?:\/\/)/i;
const COVER_MAX = 500;

// 封面图清洗:合法返回截断后字符串,非法/非字符串返回 null(写库存 null;读出转 undefined)。
function sanitizeCoverImage(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (!COVER_URL_RE.test(value)) return null;
  return value.length > COVER_MAX ? value.slice(0, COVER_MAX) : value;
}

// 作者署名限长(与 DTO 的 @MaxLength 对齐)。读出再过一遍,防 DB 脏数据超长外泄。
const AUTHOR_MAX = 120;

// 作者清洗:非字符串/空白返回 null(写库存 null;读出转 undefined),否则 trim + 截断。
function sanitizeAuthor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (v.length === 0) return null;
  return v.length > AUTHOR_MAX ? v.slice(0, AUTHOR_MAX) : v;
}

// 文章可译字段白名单 + 各字段限长(覆盖式合并前强制收口)
const TRANSLATABLE_FIELDS = {
  title: 300,
  excerpt: 1000,
  content: 100000,
} as const;
type TranslatableField = keyof typeof TRANSLATABLE_FIELDS;

@Injectable()
export class BlogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly revisions: ContentRevisionService,
    private readonly srcsets: SrcsetService,
  ) {}

  // ---------- 文章 CRUD ----------
  // 后台文章列表:筛选(状态/分类)+ 搜索(标题/slug)+ 排序 + 分页 + 回收站。
  // 默认排除回收站(deletedAt 非空);deleted=true 时只返回回收站项。
  async listPosts(ctx: TenantContext, q: PostListQueryDto = {}) {
    const page = Math.max(1, parseInt(q.page ?? '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(q.pageSize ?? '20', 10) || 20));
    const deleted = q.deleted === 'true';
    const search = q.q?.trim();

    const where: Prisma.PostWhereInput = {
      tenantId: ctx.tenantId,
      deletedAt: deleted ? { not: null } : null,
      ...(q.status ? { status: q.status } : {}),
      ...(q.categoryId ? { categories: { some: { id: q.categoryId } } } : {}),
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

    const [posts, total] = await this.prisma.$transaction([
      this.prisma.post.findMany({
        where,
        orderBy: { [sort]: dir },
        include: { categories: { select: { id: true } }, tags: { select: { id: true } } },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.post.count({ where }),
    ]);
    return { items: posts.map((p) => this.toPostDto(p)), total, page, pageSize };
  }

  async getPost(ctx: TenantContext, id: string) {
    const post = await this.prisma.post.findFirst({
      where: { id, tenantId: ctx.tenantId },
      include: { categories: { select: { id: true } }, tags: { select: { id: true } } },
    });
    if (!post) throw new NotFoundException('文章不存在');
    return this.toPostDto(post);
  }

  async createPost(ctx: TenantContext, dto: UpsertPostDto) {
    // 校验关联的分类/标签都属于本租户(防跨租户挂接)
    await this.assertCategoriesOwned(ctx, dto.categoryIds);
    await this.assertTagsOwned(ctx, dto.tagIds);

    // 区块正文:用户可控 JSON,经 page 的 registry 驱动白名单清洗后才入库;未传则不写。
    const blocks = sanitizeBlocks(dto.blocks);

    try {
      const post = await this.prisma.$transaction(async (tx) => {
        const created = await tx.post.create({ data: {
          tenantId: ctx.tenantId,
          title: dto.title,
          slug: dto.slug,
          excerpt: dto.excerpt ?? null,
          content: dto.content,
          ...(blocks !== undefined
            ? { blocks: blocks as unknown as Prisma.InputJsonValue }
            : {}),
          ...(dto.coverImage !== undefined
            ? { coverImage: sanitizeCoverImage(dto.coverImage) }
            : {}),
          ...(dto.author !== undefined
            ? { author: sanitizeAuthor(dto.author) }
            : {}),
          // 新建即 DRAFT,发布走 status 接口
          categories: dto.categoryIds?.length
            ? { connect: dto.categoryIds.map((cid) => ({ id: cid })) }
            : undefined,
          tags: dto.tagIds?.length
            ? { connect: dto.tagIds.map((tid) => ({ id: tid })) }
            : undefined,
          revisionVersion: 1,
        },
        include: { categories: { select: { id: true } }, tags: { select: { id: true } } },
        });
        await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'post',
          entityId: created.id, version: 1, actorId: ctx.userId, action: 'CREATE',
          snapshot: this.revisions.snapshot('post', created) });
        return created;
      });
      return this.toPostDto(post);
    } catch (e) {
      this.handleUnique(e, 'slug 已存在(租户内唯一)');
    }
  }

  async updatePost(ctx: TenantContext, id: string, dto: UpsertPostDto) {
    // 越权防护:文章必须属于当前租户
    const existing = await this.prisma.post.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('文章不存在');

    await this.assertCategoriesOwned(ctx, dto.categoryIds);
    await this.assertTagsOwned(ctx, dto.tagIds);

    // 传则覆盖(清洗后),不传则保持原值不动。
    const blocks = sanitizeBlocks(dto.blocks);

    try {
      const post = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.post.update({ where: { id }, data: {
          title: dto.title,
          slug: dto.slug,
          excerpt: dto.excerpt ?? null,
          content: dto.content,
          ...(blocks !== undefined
            ? { blocks: blocks as unknown as Prisma.InputJsonValue }
            : {}),
          ...(dto.coverImage !== undefined
            ? { coverImage: sanitizeCoverImage(dto.coverImage) }
            : {}),
          ...(dto.author !== undefined
            ? { author: sanitizeAuthor(dto.author) }
            : {}),
          // m:n 关系 set:全量覆盖(undefined 表示该次不传则不动;传空数组则清空)
          categories:
            dto.categoryIds !== undefined
              ? { set: dto.categoryIds.map((cid) => ({ id: cid })) }
              : undefined,
          tags:
            dto.tagIds !== undefined
              ? { set: dto.tagIds.map((tid) => ({ id: tid })) }
              : undefined,
          revisionVersion: { increment: 1 },
        },
        include: { categories: { select: { id: true } }, tags: { select: { id: true } } },
        });
        await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'post', entityId: id,
          version: updated.revisionVersion, actorId: ctx.userId, action: 'EDIT',
          snapshot: this.revisions.snapshot('post', updated) });
        return updated;
      });
      return this.toPostDto(post);
    } catch (e) {
      this.handleUnique(e, 'slug 已存在(租户内唯一)');
    }
  }

  // ---------- 状态机:DRAFT → SCHEDULED → PUBLISHED → ARCHIVED ----------
  async setPostStatus(ctx: TenantContext, id: string, dto: SetPostStatusDto) {
    const post = await this.prisma.post.findFirst({
      where: { id, tenantId: ctx.tenantId },
      include: { categories: { select: { id: true } }, tags: { select: { id: true } } },
    });
    if (!post) throw new NotFoundException('文章不存在');

    // 状态机:校验合法跃迁(ARCHIVED 不可直跳 PUBLISHED/SCHEDULED),与产品统一
    assertPublishTransition(post.status, dto.status);

    const data: Prisma.PostUpdateInput = { status: dto.status };

    if (dto.status === 'SCHEDULED') {
      if (!dto.publishAt) {
        throw new BadRequestException('SCHEDULED 必须提供 publishAt');
      }
      const when = new Date(dto.publishAt);
      if (Number.isNaN(when.getTime())) {
        throw new BadRequestException('publishAt 不是合法时间');
      }
      // 定时发布时间落到 publishedAt(到点执行的后台任务 MVP 不做,但字段结构落地)
      data.publishedAt = when;
    } else if (dto.status === 'PUBLISHED') {
      // 立即发布:publishedAt 取当前时间(若已有定时时间且为过去也用当前)
      data.publishedAt = new Date();
    } else if (dto.status === 'DRAFT' || dto.status === 'ARCHIVED') {
      // 回到草稿 / 归档:清空发布时间
      data.publishedAt = null;
      data.publishedSlug = null;
      data.publishedSnapshot = Prisma.DbNull;
      data.publishedRevisionVersion = null;
    }

    let updated;
    if (dto.status === 'PUBLISHED') {
      const snapshot = this.revisions.snapshot('post', post);
      updated = await this.prisma.$transaction(async (tx) => {
        let version = post.revisionVersion;
        if (version === 0) {
          const bumped = await tx.post.update({ where: { id }, data: { revisionVersion: { increment: 1 } },
            include: { categories: { select: { id: true } }, tags: { select: { id: true } } } });
          version = bumped.revisionVersion;
          await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'post', entityId: id,
            version, actorId: ctx.userId, action: 'BASELINE', snapshot });
        }
        return tx.post.update({ where: { id }, data: { ...data, publishedSlug: post.slug,
          publishedSnapshot: snapshot, publishedRevisionVersion: version },
          include: { categories: { select: { id: true } }, tags: { select: { id: true } } } });
      });
    } else {
      updated = await this.prisma.post.update({ where: { id }, data,
        include: { categories: { select: { id: true } }, tags: { select: { id: true } } } });
    }
    return this.toPostDto(updated);
  }

  // ---------- 软删除(回收站) ----------
  async softDeletePost(ctx: TenantContext, id: string): Promise<{ id: string }> {
    const p = await this.prisma.post.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!p) throw new NotFoundException('文章不存在');
    await this.prisma.post.update({ where: { id }, data: { deletedAt: new Date() } });
    return { id };
  }

  async restorePost(ctx: TenantContext, id: string) {
    const p = await this.prisma.post.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!p) throw new NotFoundException('文章不存在');
    const updated = await this.prisma.post.update({
      where: { id },
      data: { deletedAt: null },
      include: { categories: { select: { id: true } }, tags: { select: { id: true } } },
    });
    return this.toPostDto(updated);
  }

  async purgePost(ctx: TenantContext, id: string): Promise<{ id: string }> {
    const p = await this.prisma.post.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true, deletedAt: true },
    });
    if (!p) throw new NotFoundException('文章不存在');
    if (!p.deletedAt) throw new BadRequestException('请先移入回收站,再彻底删除');
    await this.prisma.post.delete({ where: { id } }); // m:n 关联行随删
    return { id };
  }

  // ---------- 多语言译文(EDITOR+;覆盖式合并某语言的可译字段) ----------
  async setTranslations(ctx: TenantContext, id: string, dto: SetTranslationsDto) {
    // 越权防护:文章必须属于当前租户
    const post = await this.prisma.post.findFirst({
      where: { id, tenantId: ctx.tenantId },
      include: { categories: { select: { id: true } }, tags: { select: { id: true } } },
    });
    if (!post) throw new NotFoundException('文章不存在');

    // 白名单 + 限长:只接受 title/excerpt/content,值须为字符串且不超长
    const incoming: Record<string, string> = {};
    for (const [key, value] of Object.entries(dto.fields ?? {})) {
      if (!(key in TRANSLATABLE_FIELDS)) {
        throw new BadRequestException(`不支持的可译字段: ${key}`);
      }
      if (typeof value !== 'string') {
        throw new BadRequestException(`字段 ${key} 的译文必须是字符串`);
      }
      const max = TRANSLATABLE_FIELDS[key as TranslatableField];
      if (value.length > max) {
        throw new BadRequestException(`字段 ${key} 译文超长(<=${max})`);
      }
      incoming[key] = value;
    }

    // 合并:translations[locale] = { ...现有, ...新fields }(覆盖式,逐字段覆盖)
    const current = this.normalizeTranslations(post.translations);
    const merged: Record<string, Record<string, string>> = { ...current };
    merged[dto.locale] = { ...(current[dto.locale] ?? {}), ...incoming };

    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.post.update({ where: { id },
        data: { translations: merged as Prisma.InputJsonValue, revisionVersion: { increment: 1 } },
        include: { categories: { select: { id: true } }, tags: { select: { id: true } } } });
      await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'post', entityId: id,
        version: changed.revisionVersion, actorId: ctx.userId, action: 'TRANSLATION',
        snapshot: this.revisions.snapshot('post', changed) });
      return changed;
    });
    return this.toPostDto(updated);
  }

  // ---------- 公开读(无需登录,仅暴露当前 resolvedTenant 的 PUBLISHED 文章) ----------
  // 多租户隔离铁律:tenantId 一律取 resolved.tenantId,绝不信任 query/param。
  async listPublicPosts(
    resolved: ResolvedTenant,
    opts: { page?: number; pageSize?: number; lang?: string },
  ) {
    const page = Math.max(1, Math.floor(opts.page ?? 0) || 1);
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, Math.floor(opts.pageSize ?? 0) || DEFAULT_PAGE_SIZE),
    );

    const where = {
      tenantId: resolved.tenantId,
      status: 'PUBLISHED' as const,
      deletedAt: null,
    };

    const [rows, total] = await Promise.all([
      this.prisma.post.findMany({
        where,
        orderBy: { publishedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          categories: { select: { id: true } },
          tags: { select: { id: true } },
        },
      }),
      this.prisma.post.count({ where }),
    ]);

    const items = rows.map((p) =>
      this.toPostListItem(this.publishedEntity(p), opts.lang),
    );
    // 节点 7.3:封面图补响应式 srcset(一次批量查询;外链/未转码的留空)。
    const covers = await this.srcsets.forUrls(
      resolved.tenantId,
      items.map((i) => i.coverImage),
    );
    for (const item of items) {
      const set = item.coverImage ? covers.get(item.coverImage) : undefined;
      if (set) item.coverImageSrcset = set;
    }

    return {
      items,
      total,
      page,
      pageSize,
    };
  }

  async getPublicPostBySlug(resolved: ResolvedTenant, slug: string, lang?: string) {
    const post = await this.prisma.post.findFirst({
      where: {
        tenantId: resolved.tenantId,
        publishedSlug: slug,
        status: 'PUBLISHED',
        deletedAt: null,
      },
      include: {
        categories: { select: { id: true } },
        tags: { select: { id: true } },
        seoMeta: true,
      },
    });
    if (!post) throw new NotFoundException('文章不存在');

    // 详情按 lang 叠加 title/excerpt/content(无 translations[lang] 则返回基础)
    const effective = this.publishedEntity(post);
    const dto = this.applyLang(this.toPostDto(effective), effective.translations, lang, true);
    return {
      ...dto,
      coverImageSrcset: await this.srcsets.forUrl(resolved.tenantId, dto.coverImage),
      seo: post.seoMeta ? this.toSeoDto(post.seoMeta) : undefined,
    };
  }

  // ---------- 文章分类 ----------
  async listPostCategories(ctx: TenantContext) {
    const cats = await this.prisma.postCategory.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { name: 'asc' },
    });
    return cats.map((c) => ({ id: c.id, name: c.name, slug: c.slug }));
  }

  async createPostCategory(ctx: TenantContext, dto: UpsertPostCategoryDto) {
    try {
      const cat = await this.prisma.postCategory.create({
        data: { tenantId: ctx.tenantId, name: dto.name, slug: dto.slug },
      });
      return { id: cat.id, name: cat.name, slug: cat.slug };
    } catch (e) {
      this.handleUnique(e, '分类 slug 已存在(租户内唯一)');
    }
  }

  async updatePostCategory(
    ctx: TenantContext,
    id: string,
    dto: UpsertPostCategoryDto,
  ) {
    const exist = await this.prisma.postCategory.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!exist) throw new NotFoundException('分类不存在');
    try {
      const cat = await this.prisma.postCategory.update({
        where: { id },
        data: { name: dto.name, slug: dto.slug },
      });
      return { id: cat.id, name: cat.name, slug: cat.slug };
    } catch (e) {
      this.handleUnique(e, '分类 slug 已存在(租户内唯一)');
    }
  }

  // 删分类:m:n 关联行(PostToCategory)随分类删除自动清理,文章本身不受影响。
  async deletePostCategory(ctx: TenantContext, id: string): Promise<{ id: string }> {
    const exist = await this.prisma.postCategory.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!exist) throw new NotFoundException('分类不存在');
    await this.prisma.postCategory.delete({ where: { id } });
    return { id };
  }

  // ---------- 标签 ----------
  async listTags(ctx: TenantContext) {
    const tags = await this.prisma.tag.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { name: 'asc' },
    });
    return tags.map((t) => ({ id: t.id, name: t.name, slug: t.slug }));
  }

  async createTag(ctx: TenantContext, dto: UpsertTagDto) {
    try {
      const tag = await this.prisma.tag.create({
        data: { tenantId: ctx.tenantId, name: dto.name, slug: dto.slug },
      });
      return { id: tag.id, name: tag.name, slug: tag.slug };
    } catch (e) {
      this.handleUnique(e, '标签 slug 已存在(租户内唯一)');
    }
  }

  // ---------- 内部:租户归属校验 ----------
  private async assertCategoriesOwned(ctx: TenantContext, ids?: string[]) {
    if (!ids || ids.length === 0) return;
    const uniq = Array.from(new Set(ids));
    const count = await this.prisma.postCategory.count({
      where: { id: { in: uniq }, tenantId: ctx.tenantId },
    });
    if (count !== uniq.length) {
      throw new BadRequestException('部分分类不存在或不属于本租户');
    }
  }

  private async assertTagsOwned(ctx: TenantContext, ids?: string[]) {
    if (!ids || ids.length === 0) return;
    const uniq = Array.from(new Set(ids));
    const count = await this.prisma.tag.count({
      where: { id: { in: uniq }, tenantId: ctx.tenantId },
    });
    if (count !== uniq.length) {
      throw new BadRequestException('部分标签不存在或不属于本租户');
    }
  }

  private handleUnique(e: unknown, msg: string): never {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === P2002) {
      throw new ConflictException(msg);
    }
    throw e;
  }

  private toPostDto(p: any) {
    return {
      id: p.id,
      title: p.title,
      slug: p.slug,
      excerpt: p.excerpt ?? undefined,
      author: sanitizeAuthor(p.author) ?? undefined,
      content: p.content,
      status: p.status,
      // 读出再过一遍清洗:防 DB 脏数据(历史写入/直改库)外泄到公开站点。
      blocks: sanitizeBlocks(p.blocks),
      coverImage: sanitizeCoverImage(p.coverImage) ?? undefined,
      categoryIds: (p.categories ?? []).map((c: any) => c.id),
      tagIds: (p.tags ?? []).map((t: any) => t.id),
      seoMetaId: p.seoMetaId ?? undefined,
      translations: this.normalizeTranslations(p.translations),
      publishedAt: p.publishedAt ? p.publishedAt.toISOString() : undefined,
      deletedAt: p.deletedAt ? p.deletedAt.toISOString() : undefined,
      revisionVersion: p.revisionVersion ?? 0,
      publishedRevisionVersion: p.publishedRevisionVersion ?? undefined,
      hasUnpublishedChanges: (p.revisionVersion ?? 0) > (p.publishedRevisionVersion ?? 0),
    };
  }

  // 列表项:不含 content 正文(减小载荷,对齐 PublicPostListItem = Omit<PostDto,'content'>)
  // 公开列表按 lang 叠加 title/excerpt(无 content 字段)。
  private toPostListItem(p: any, lang?: string) {
    const base = {
      id: p.id,
      title: p.title,
      slug: p.slug,
      excerpt: p.excerpt ?? undefined,
      author: sanitizeAuthor(p.author) ?? undefined,
      status: p.status,
      // 列表省正文 blocks 减载荷;封面图缩略必返(读出再过白名单)。
      coverImage: sanitizeCoverImage(p.coverImage) ?? undefined,
      // 节点 7.3:公开列表会在读路径回填;后台列表保持空。
      coverImageSrcset: undefined as string | undefined,
      categoryIds: (p.categories ?? []).map((c: any) => c.id),
      tagIds: (p.tags ?? []).map((t: any) => t.id),
      seoMetaId: p.seoMetaId ?? undefined,
      publishedAt: p.publishedAt ? p.publishedAt.toISOString() : undefined,
    };
    return this.applyLang(base, p.translations, lang, false);
  }

  private publishedEntity<T extends { publishedSnapshot?: unknown }>(entity: T): T {
    if (!entity.publishedSnapshot) return entity;
    const snapshot = entity.publishedSnapshot as Record<string, any>;
    return {
      ...entity,
      ...snapshot,
      categories: Array.isArray(snapshot.categoryIds)
        ? snapshot.categoryIds.map((id: string) => ({ id }))
        : (entity as any).categories,
      tags: Array.isArray(snapshot.tagIds)
        ? snapshot.tagIds.map((id: string) => ({ id }))
        : (entity as any).tags,
    };
  }

  // 把 DB 里的 translations Json 归一化为 { locale: { field: string } }(防御非法形态)
  private normalizeTranslations(
    raw: unknown,
  ): Record<string, Record<string, string>> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, Record<string, string>> = {};
    for (const [locale, fields] of Object.entries(raw as Record<string, unknown>)) {
      if (!fields || typeof fields !== 'object' || Array.isArray(fields)) continue;
      const norm: Record<string, string> = {};
      for (const [k, v] of Object.entries(fields as Record<string, unknown>)) {
        if (k in TRANSLATABLE_FIELDS && typeof v === 'string') norm[k] = v;
      }
      out[locale] = norm;
    }
    return out;
  }

  // 公开读叠加:lang 命中 translations[lang] 时,用译文覆盖基础字段。
  // withContent=true 时也覆盖 content(详情);否则只覆盖 title/excerpt(列表)。
  // lang 不传 / 无该语言译文 → 原样返回基础。
  private applyLang<T extends { title: string; excerpt?: string }>(
    base: T,
    rawTranslations: unknown,
    lang: string | undefined,
    withContent: boolean,
  ): T {
    if (!lang) return base;
    const t = this.normalizeTranslations(rawTranslations)[lang];
    if (!t) return base;
    const out: any = { ...base };
    if (typeof t.title === 'string') out.title = t.title;
    if (typeof t.excerpt === 'string') out.excerpt = t.excerpt;
    if (withContent && typeof t.content === 'string') out.content = t.content;
    return out;
  }

  // 映射 SeoMeta → SeoMetaDto(详情用);hreflang 是 DB Json,读出时防御性归一化。
  private toSeoDto(s: any) {
    return {
      id: s.id,
      metaTitle: s.metaTitle ?? undefined,
      metaDesc: s.metaDesc ?? undefined,
      ogImage: s.ogImage ?? undefined,
      canonicalUrl: s.canonicalUrl ?? undefined,
      noIndex: s.noIndex,
      jsonLd: s.jsonLd ?? undefined,
      hreflang: this.parseHreflang(s.hreflang),
    };
  }

  private parseHreflang(raw: unknown): { lang: string; url: string }[] | undefined {
    if (!raw || !Array.isArray(raw)) return undefined;
    const out: { lang: string; url: string }[] = [];
    for (const item of raw) {
      if (item && typeof item === 'object') {
        const lang = (item as any).lang;
        const url = (item as any).url;
        if (typeof lang === 'string' && typeof url === 'string') {
          out.push({ lang, url });
        }
      }
    }
    return out.length ? out : undefined;
  }
}
