import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';
import type { ResolvedTenant } from '../common/request.types';
import { assertPublishTransition } from '../common/publish-state';
import { SetPageStatusDto, SetTranslationsDto, UpsertPageDto } from './dto';
import { sanitizeBlocks } from './blocks.sanitizer';
import { sanitizeCustomHtml, sanitizeCustomCss } from './custom-html.sanitizer';
import { CustomTemplateService } from '../custom-template/custom-template.service';
import { EntitlementService } from '../billing/entitlement.service';
import { ContentRevisionService } from '../content-revision/content-revision.service';

// Prisma 唯一约束冲突码
const P2002 = 'P2002';
// 外键不存在(绑了一个查无此物的 customTemplateId)。
const P2003 = 'P2003';

// 页面可译字段白名单 + 各字段限长(覆盖式合并前强制收口)
const TRANSLATABLE_FIELDS = {
  title: 300,
  content: 100000,
} as const;
type TranslatableField = keyof typeof TRANSLATABLE_FIELDS;

@Injectable()
export class PageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly customTemplates: CustomTemplateService,
    private readonly entitlements: EntitlementService,
    private readonly revisions: ContentRevisionService,
  ) {}

  // ---------- CRUD(强制 tenantId 隔离) ----------
  async listPages(ctx: TenantContext) {
    const pages = await this.prisma.page.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return pages.map((p) => this.toPageDto(p));
  }

  async getPage(ctx: TenantContext, id: string) {
    const page = await this.prisma.page.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!page) throw new NotFoundException('页面不存在');
    return this.toPageDto(page);
  }

  async createPage(ctx: TenantContext, dto: UpsertPageDto) {
    try {
      // 用户可控 JSON,经 registry 驱动的白名单清洗后才入库;未传则不写 blocks。
      const blocks = sanitizeBlocks(dto.blocks);
      const page = await this.entitlements.withCreatePermit(
        ctx.tenantId,
        'pages',
        async (tx) => {
          const page = await tx.page.create({ data: {
          tenantId: ctx.tenantId,
          title: dto.title,
          slug: dto.slug,
          content: dto.content,
          ...(blocks !== undefined
            ? { blocks: blocks as unknown as Prisma.InputJsonValue }
            : {}),
          ...this.customPageData(ctx, dto),
          revisionVersion: 1,
          // 新建即 DRAFT,发布走 status 接口
          } });
          await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'page', entityId: page.id,
            version: 1, actorId: ctx.userId, action: 'CREATE', snapshot: this.revisions.snapshot('page', page) });
          return page;
        },
      );
      return this.toPageDto(page);
    } catch (e) {
      this.handleUnique(e, 'slug 已存在(租户内唯一)');
    }
  }

  async updatePage(ctx: TenantContext, id: string, dto: UpsertPageDto) {
    // 越权防护:页面必须属于当前租户
    const existing = await this.prisma.page.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('页面不存在');

    try {
      // blocks 传则覆盖(清洗后),不传则保持原值不动。
      const blocks = sanitizeBlocks(dto.blocks);
      const page = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.page.update({ where: { id }, data: {
          title: dto.title,
          slug: dto.slug,
          content: dto.content,
          ...(blocks !== undefined
            ? { blocks: blocks as unknown as Prisma.InputJsonValue }
            : {}),
          ...this.customPageData(ctx, dto),
          revisionVersion: { increment: 1 },
        } });
        await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'page', entityId: id,
          version: updated.revisionVersion, actorId: ctx.userId, action: 'EDIT',
          snapshot: this.revisions.snapshot('page', updated) });
        return updated;
      });
      return this.toPageDto(page);
    } catch (e) {
      this.handleUnique(e, 'slug 已存在(租户内唯一)');
    }
  }

  // ---------- 状态机:DRAFT → SCHEDULED → PUBLISHED → ARCHIVED ----------
  async setPageStatus(ctx: TenantContext, id: string, dto: SetPageStatusDto) {
    const page = await this.prisma.page.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!page) throw new NotFoundException('页面不存在');

    // 状态机:校验合法跃迁(ARCHIVED 不可直跳 PUBLISHED/SCHEDULED),与产品统一
    assertPublishTransition(page.status, dto.status);

    const data: Prisma.PageUpdateInput = { status: dto.status };

    if (dto.status === 'SCHEDULED') {
      if (!dto.publishAt) {
        throw new BadRequestException('SCHEDULED 必须提供 publishAt');
      }
      const when = new Date(dto.publishAt);
      if (Number.isNaN(when.getTime())) {
        throw new BadRequestException('publishAt 不是合法时间');
      }
      // 定时发布时间落到 publishedAt(到点执行的后台任务 MVP 不做,字段结构落地)
      data.publishedAt = when;
    } else if (dto.status === 'PUBLISHED') {
      // 立即发布:publishedAt 取当前时间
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
      const liveSnapshot = this.revisions.snapshot('page', page);
      let publishedEntity: any = page;
      if (page.renderMode === 'custom' && page.customTemplateId) {
        const template = await this.customTemplates.resolveEffective(page.customTemplateId);
        if (template) publishedEntity = { ...page, customHtml: template.customHtml,
          customCss: template.customCss, customTemplateId: null };
      }
      const publishedSnapshot = this.revisions.snapshot('page', publishedEntity);
      // publishedSlug 上另有 @@unique([tenantId, publishedSlug]):页面改过 slug 之后,
      // 另一个页面完全可以合法地占用它的旧 slug,发布时才撞上 —— 不接住就是 500,
      // 而这是一个用户改个 slug 就能自己解决的冲突。
      try {
        updated = await this.prisma.$transaction(async (tx) => {
          let version = page.revisionVersion;
          if (version === 0) {
            const bumped = await tx.page.update({ where: { id }, data: { revisionVersion: { increment: 1 } } });
            version = bumped.revisionVersion;
            await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'page', entityId: id,
              version, actorId: ctx.userId, action: 'BASELINE', snapshot: liveSnapshot });
          }
          return tx.page.update({ where: { id }, data: { ...data, publishedSlug: page.slug,
            publishedSnapshot, publishedRevisionVersion: version } });
        });
      } catch (e) {
        this.handleUnique(e, '发布地址已被另一个页面占用,请修改 slug 后重试');
      }
    } else {
      updated = await this.prisma.page.update({ where: { id }, data });
    }
    return this.toPageDto(updated);
  }

  // ---------- 多语言译文(EDITOR+;覆盖式合并某语言的可译字段) ----------
  async setTranslations(ctx: TenantContext, id: string, dto: SetTranslationsDto) {
    const page = await this.prisma.page.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!page) throw new NotFoundException('页面不存在');

    // 白名单 + 限长:只接受 title/content,值须为字符串且不超长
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
    const current = this.normalizeTranslations(page.translations);
    const merged: Record<string, Record<string, string>> = { ...current };
    merged[dto.locale] = { ...(current[dto.locale] ?? {}), ...incoming };

    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.page.update({ where: { id },
        data: { translations: merged as Prisma.InputJsonValue, revisionVersion: { increment: 1 } } });
      await this.revisions.record(tx, { tenantId: ctx.tenantId, entityType: 'page', entityId: id,
        version: changed.revisionVersion, actorId: ctx.userId, action: 'TRANSLATION',
        snapshot: this.revisions.snapshot('page', changed) });
      return changed;
    });
    return this.toPageDto(updated);
  }

  // ---------- 公开读(无需登录,仅暴露当前 resolvedTenant 的 PUBLISHED 页面) ----------
  // 多租户隔离铁律:tenantId 一律取 resolved.tenantId,绝不信任 query/param。
  // 轻量:仅返回 PUBLISHED 页的渲染模式(供 web middleware 判定 custom → 无 JS 独立渲染路径)。
  async getPublicPageMode(
    resolved: ResolvedTenant,
    slug: string,
  ): Promise<{ renderMode: 'blocks' | 'custom' }> {
    const page = await this.prisma.page.findFirst({
      where: { tenantId: resolved.tenantId, publishedSlug: slug, status: 'PUBLISHED' },
      select: { renderMode: true, publishedSnapshot: true },
    });
    if (!page) throw new NotFoundException('页面不存在');
    const snapshot = page.publishedSnapshot as Record<string, unknown> | null;
    const renderMode = snapshot?.renderMode ?? page.renderMode;
    return { renderMode: renderMode === 'custom' ? 'custom' : 'blocks' };
  }

  async getPublicPageBySlug(resolved: ResolvedTenant, slug: string, lang?: string) {
    const page = await this.prisma.page.findFirst({
      where: {
        tenantId: resolved.tenantId,
        publishedSlug: slug,
        status: 'PUBLISHED',
      },
    });
    if (!page) throw new NotFoundException('页面不存在');

    // 生效解析(仅公开读路径):custom 页绑定了已发布模板 → 用模板内容覆盖内联。
    // 模板不存在/未发布 → 回退页内联。web 渲染层无需改动(仍消费 customHtml/customCss)。
    let effective = page.publishedSnapshot
      ? { ...page, ...(page.publishedSnapshot as Record<string, unknown>) }
      : page;
    if (!page.publishedSnapshot && page.renderMode === 'custom' && page.customTemplateId) {
      const tpl = await this.customTemplates.resolveEffective(page.customTemplateId);
      if (tpl) {
        effective = { ...page, customHtml: tpl.customHtml, customCss: tpl.customCss };
      }
    }

    // 详情按 lang 叠加 title/content(无 translations[lang] 则返回基础)。
    // toPageDto 会对生效后的 customHtml/customCss 再消毒(读出兜底)。
    return this.applyLang(this.toPageDto(effective), effective.translations, lang);
  }

  // 写入失败的收口:唯一约束 → 409;外键不存在 → 400。
  // 不映射 P2003 的话,绑一个不存在的模板 id 会直接冒成 500(Prisma 原始异常),
  // 前端只能看到"服务器错误",而这明明是一条用户可以自己改对的输入。
  private handleUnique(e: unknown, msg: string): never {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === P2002) throw new ConflictException(msg);
      if (e.code === P2003) {
        throw new BadRequestException('绑定的自定义模板不存在,请重新选择');
      }
    }
    throw e;
  }

  // custom 字段写入:仅 ADMIN+(受信运营方)可写 renderMode/customHtml/customCss;
  // EDITOR/VIEWER 提交 → 403(EDITOR 仍可编辑 blocks 页)。写入前服务端消毒。
  private customPageData(
    ctx: TenantContext,
    dto: UpsertPageDto,
  ): {
    renderMode?: 'blocks' | 'custom';
    customHtml?: string;
    customCss?: string;
    customTemplateId?: string | null;
  } {
    const touchesCustom =
      dto.renderMode !== undefined ||
      dto.customHtml !== undefined ||
      dto.customCss !== undefined ||
      dto.customTemplateId !== undefined;
    if (!touchesCustom) return {};
    if (ctx.role !== 'OWNER' && ctx.role !== 'ADMIN') {
      throw new ForbiddenException('自定义 HTML 页仅 ADMIN 及以上可编辑');
    }
    const out: {
      renderMode?: 'blocks' | 'custom';
      customHtml?: string;
      customCss?: string;
      customTemplateId?: string | null;
    } = {};
    if (dto.renderMode !== undefined) out.renderMode = dto.renderMode;
    if (dto.customHtml !== undefined) out.customHtml = sanitizeCustomHtml(dto.customHtml);
    if (dto.customCss !== undefined) out.customCss = sanitizeCustomCss(dto.customCss);
    // 绑定/解绑模板:传 null 解绑(FK 置空,回退内联);传 id 绑定。存在性不在此校验,
    // 生效解析在公开读路径按「是否已发布」处理(未发布/不存在 → 回退内联)。
    if (dto.customTemplateId !== undefined) out.customTemplateId = dto.customTemplateId;
    return out;
  }

  private toPageDto(p: any) {
    // 读出再过一遍 sanitize:防 DB 脏数据(历史写入/直改库)外泄到公开站点。
    // 非数组 → undefined。
    const blocks = sanitizeBlocks(p.blocks);
    const renderMode: 'blocks' | 'custom' = p.renderMode === 'custom' ? 'custom' : 'blocks';
    return {
      id: p.id,
      title: p.title,
      slug: p.slug,
      content: p.content,
      ...(blocks !== undefined ? { blocks } : {}),
      renderMode,
      // custom 内容读出兜底再消毒(防历史脏数据/直改库)。
      ...(p.customHtml != null ? { customHtml: sanitizeCustomHtml(p.customHtml) } : {}),
      ...(p.customCss != null ? { customCss: sanitizeCustomCss(p.customCss) } : {}),
      // 当前绑定的模板 id(供 admin 编辑器 picker 回显);null → 不返回。
      ...(p.customTemplateId != null ? { customTemplateId: p.customTemplateId } : {}),
      status: p.status,
      translations: this.normalizeTranslations(p.translations),
      publishedAt: p.publishedAt ? p.publishedAt.toISOString() : undefined,
      revisionVersion: p.revisionVersion ?? 0,
      publishedRevisionVersion: p.publishedRevisionVersion ?? undefined,
      hasUnpublishedChanges: (p.revisionVersion ?? 0) > (p.publishedRevisionVersion ?? 0),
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

  // 公开读叠加:lang 命中 translations[lang] 时,用译文覆盖 title/content。
  // lang 不传 / 无该语言译文 → 原样返回基础。
  private applyLang<T extends { title: string; content: string }>(
    base: T,
    rawTranslations: unknown,
    lang: string | undefined,
  ): T {
    if (!lang) return base;
    const t = this.normalizeTranslations(rawTranslations)[lang];
    if (!t) return base;
    const out: any = { ...base };
    if (typeof t.title === 'string') out.title = t.title;
    if (typeof t.content === 'string') out.content = t.content;
    return out;
  }
}
