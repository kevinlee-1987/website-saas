import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type {
  ModuleId,
  SiteDto,
  SiteRuntimeConfig,
  TemplateDto,
  TenantContext,
  ThemeConfigDto,
  ThemeTokenSchema,
} from '../common/contract.types';
import { sanitizeAssets, sanitizeTokens } from '../common/json-sanitize';
import { sanitizeBlocks } from '../page/blocks.sanitizer';
import {
  BLUEPRINTS,
  SKINS,
  getBlueprint,
  getSkin,
  type Skin,
} from './blueprints.data';
import { ALL_MODULES, resolveModules } from './modules.util';
import { applyVariantFamily as applyVariantFamilyUtil } from './variant-family.util';
import { composePage } from './section-pool.util';
import {
  UpdateThemeConfigDto,
  UpdateSiteDto,
  UpsertThemeConfigDto,
  LOCALE_RE,
  MAX_LOCALES,
  NAV_LABEL_MAX,
  MAX_NAV_ITEMS,
  MAX_NAV_CHILDREN,
  isValidNavUrl,
} from './dto';
import { EntitlementService } from '../billing/entitlement.service';

// 导航项形状(与 contracts/theme.contract.ts 的 NavItem 对齐)。
type NavItem = { label: string; url: string; children?: NavItem[] };

// 站点语言配置默认语言(新站点未显式设定时默认英文;demo 示范站在 seed 显式设 zh)。
const DEFAULT_LOCALE = 'en';

@Injectable()
export class ThemeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
  ) {}

  // ---------- 平台:模板 ----------
  async listTemplates(): Promise<TemplateDto[]> {
    const tpls = await this.prisma.template.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return tpls.map((t) => this.toTemplateDto(t));
  }

  // 租户:只读已上架模板列表(供后台模板选择器,跨租户共享蓝本,不按 tenantId 过滤)
  async listPublishedTemplates(): Promise<TemplateDto[]> {
    const tpls = await this.prisma.template.findMany({
      where: { isPublished: true },
      orderBy: { createdAt: 'asc' },
    });
    return tpls.map((t) => this.toTemplateDto(t));
  }

  async setTemplatePublish(id: string, isPublished: boolean): Promise<TemplateDto> {
    const exists = await this.prisma.template.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('模板不存在');
    const t = await this.prisma.template.update({
      where: { id },
      data: { isPublished },
    });
    return this.toTemplateDto(t);
  }

  private toTemplateDto(t: any): TemplateDto {
    return {
      id: t.id,
      key: t.key,
      name: t.name,
      category: t.category,
      schemaJson: t.schemaJson as ThemeTokenSchema,
      previewUrl: t.previewUrl ?? undefined,
      isPublished: t.isPublished,
    };
  }

  // ---------- 租户:站点 ----------
  async getSite(ctx: TenantContext): Promise<SiteDto> {
    const site = await this.prisma.site.findFirst({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'asc' },
      include: { template: true },
    });
    if (!site) throw new NotFoundException('站点不存在');
    return this.toSiteDto(site);
  }

  async updateSite(ctx: TenantContext, dto: UpdateSiteDto): Promise<SiteDto> {
    if (dto.publicAiEnabled === true) {
      await this.entitlements.assertFeature(ctx.tenantId, 'publicAi');
    }
    const site = await this.prisma.site.findFirst({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'asc' },
    });
    if (!site) throw new NotFoundException('站点不存在');

    // 切换 activeThemeId:必须是本租户的主题(防跨租户引用)
    if (dto.activeThemeId !== undefined) {
      const theme = await this.prisma.themeConfig.findFirst({
        where: { id: dto.activeThemeId, tenantId: ctx.tenantId },
        select: { id: true },
      });
      if (!theme) throw new BadRequestException('activeThemeId 非法或不属于本租户');
    }

    // 切换 templateId:必须是已上架模板
    if (dto.templateId !== undefined) {
      const tpl = await this.prisma.template.findFirst({
        where: { id: dto.templateId, isPublished: true },
        select: { id: true },
      });
      if (!tpl) throw new BadRequestException('templateId 非法或模板未上架');
    }

    // 语言配置:locales 去重 + 校验;defaultLocale 自动并入 locales;都空时回退 zh。
    const localeData = this.buildLocaleUpdate(dto, site);

    // 导航:DTO 已校验,这里再做纵深防御归一化(过滤非法项 + 截断 + 限项)后存 Json。
    const navData: { headerNav?: NavItem[]; footerNav?: NavItem[] } = {};
    if (dto.headerNav !== undefined) navData.headerNav = this.normalizeNav(dto.headerNav);
    if (dto.footerNav !== undefined) navData.footerNav = this.normalizeNav(dto.footerNav);

    // A canonical custom domain is infrastructure state, not free-form content.
    // Only a domain verified ACTIVE for this tenant may become primary.
    let verifiedPrimaryDomain: string | undefined;
    if (dto.primaryDomain !== undefined) {
      const hostname = dto.primaryDomain
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//i, '')
        .replace(/\/+$/, '');
      const domain = await this.prisma.domain.findFirst({
        where: { tenantId: ctx.tenantId, hostname, status: 'ACTIVE' },
        select: { hostname: true },
      });
      if (!domain) {
        throw new BadRequestException(
          'primaryDomain 必须是本租户已验证的 ACTIVE 域名',
        );
      }
      verifiedPrimaryDomain = domain.hostname;
    }

    const updated = await this.prisma.site.update({
      where: { id: site.id },
      data: {
        publicAiEnabled: dto.publicAiEnabled ?? undefined,
        publicAiDailyRequestLimit: dto.publicAiDailyRequestLimit ?? undefined,
        name: dto.name ?? undefined,
        primaryDomain: verifiedPrimaryDomain,
        templateId: dto.templateId ?? undefined,
        activeThemeId: dto.activeThemeId ?? undefined,
        ...localeData,
        ...navData,
      },
      include: { template: true },
    });
    return this.toSiteDto(updated);
  }

  // 计算本次要写入的语言字段。仅在 dto 提供 defaultLocale / locales 任一时才动 DB。
  private buildLocaleUpdate(
    dto: UpdateSiteDto,
    current: { defaultLocale: string | null; locales: unknown },
  ): { defaultLocale?: string; locales?: string[] } {
    if (dto.defaultLocale === undefined && dto.locales === undefined) return {};

    // 现有值作为未提供字段的基准。
    const currentLocales = this.normalizeLocales(current.locales);
    const currentDefault = current.defaultLocale || DEFAULT_LOCALE;

    let locales =
      dto.locales !== undefined
        ? this.normalizeLocales(dto.locales)
        : currentLocales;
    let defaultLocale =
      dto.defaultLocale !== undefined ? dto.defaultLocale : currentDefault;

    // defaultLocale 必须在 locales 内,否则自动并入。
    if (defaultLocale && !locales.includes(defaultLocale)) {
      locales = [defaultLocale, ...locales];
    }

    // 都空时回退默认 zh。
    if (locales.length === 0) {
      locales = [DEFAULT_LOCALE];
    }
    if (!defaultLocale) {
      defaultLocale = locales[0] ?? DEFAULT_LOCALE;
    }

    return { defaultLocale, locales };
  }

  // 去重 + 过滤非法项(纵深防御:DTO 已校验,这里再防旁路写脏)。最多 MAX_LOCALES 项。
  private normalizeLocales(input: unknown): string[] {
    if (!Array.isArray(input)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of input) {
      if (typeof item !== 'string') continue;
      if (!LOCALE_RE.test(item)) continue;
      if (seen.has(item)) continue;
      seen.add(item);
      out.push(item);
      if (out.length >= MAX_LOCALES) break;
    }
    return out;
  }

  // 归一化导航数组(纵深防御:DTO 已校验,这里再防旁路写脏 / 读出脏 JSON)。
  // 过滤非对象、空 label、非法 url;label 截断到上限;最多 MAX_NAV_ITEMS 项。
  private normalizeNav(input: unknown, allowChildren = true): NavItem[] {
    if (!Array.isArray(input)) return [];
    const out: NavItem[] = [];
    for (const item of input) {
      if (!item || typeof item !== 'object') continue;
      const label = (item as any).label;
      const url = (item as any).url;
      if (typeof label !== 'string') continue;
      const trimmedLabel = label.trim();
      if (trimmedLabel.length === 0) continue;
      if (!isValidNavUrl(url)) continue;
      const node: NavItem = { label: trimmedLabel.slice(0, NAV_LABEL_MAX), url: url.trim() };
      // 仅顶层允许 children(一级子菜单);孙级递归时 allowChildren=false 被丢弃。
      if (allowChildren) {
        const kids = this.normalizeNav((item as any).children, false).slice(
          0,
          MAX_NAV_CHILDREN,
        );
        if (kids.length > 0) node.children = kids;
      }
      out.push(node);
      if (out.length >= MAX_NAV_ITEMS) break;
    }
    return out;
  }

  private toSiteDto(s: any): SiteDto {
    const locales = this.normalizeLocales(s.locales);
    return {
      id: s.id,
      name: s.name,
      primaryDomain: s.primaryDomain ?? undefined,
      templateId: s.templateId,
      activeThemeId: s.activeThemeId ?? undefined,
      publicAiEnabled: s.publicAiEnabled,
      publicAiDailyRequestLimit: s.publicAiDailyRequestLimit,
      defaultLocale: s.defaultLocale || DEFAULT_LOCALE,
      locales: locales.length > 0 ? locales : [DEFAULT_LOCALE],
      headerNav: this.normalizeNav(s.headerNav),
      footerNav: this.normalizeNav(s.footerNav),
      // 模块门控:租户级 Site.modules(缺省 null=全开)。已从平台共享 Template 迁出,各租户独立。
      modules: resolveModules(s.modules),
    };
  }

  // ---------- 租户:主题配置 CRUD ----------
  async listThemes(ctx: TenantContext): Promise<ThemeConfigDto[]> {
    const themes = await this.prisma.themeConfig.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'asc' },
    });
    return themes.map((t) => this.toThemeDto(t));
  }

  async createTheme(
    ctx: TenantContext,
    dto: UpsertThemeConfigDto,
  ): Promise<ThemeConfigDto> {
    await this.assertTemplateKey(dto.templateKey);
    const tokens = sanitizeTokens(dto.tokens);
    const assets = sanitizeAssets(dto.assets);

    const created = await this.prisma.$transaction(async (tx) => {
      const theme = await tx.themeConfig.create({
        data: {
          tenantId: ctx.tenantId,
          name: dto.name,
          templateKey: dto.templateKey,
          tokens,
          assets,
          isDefault: !!dto.setDefault,
        },
      });
      if (dto.setDefault) {
        await tx.themeConfig.updateMany({
          where: { tenantId: ctx.tenantId, id: { not: theme.id } },
          data: { isDefault: false },
        });
      }
      return theme;
    });
    return this.toThemeDto(created);
  }

  async updateTheme(
    ctx: TenantContext,
    id: string,
    dto: UpdateThemeConfigDto,
  ): Promise<ThemeConfigDto> {
    // 越权防护:主题必须属于当前租户
    const theme = await this.prisma.themeConfig.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!theme) throw new NotFoundException('主题不存在');

    if (dto.templateKey) await this.assertTemplateKey(dto.templateKey);

    const data: any = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.templateKey !== undefined) data.templateKey = dto.templateKey;
    if (dto.tokens !== undefined) data.tokens = sanitizeTokens(dto.tokens);
    if (dto.assets !== undefined) data.assets = sanitizeAssets(dto.assets);
    // 任意内容变更都递增版本号(主题文件版本化)
    if (
      dto.tokens !== undefined ||
      dto.assets !== undefined ||
      dto.templateKey !== undefined
    ) {
      data.version = { increment: 1 };
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const t = await tx.themeConfig.update({ where: { id }, data });
      if (dto.setDefault) {
        await tx.themeConfig.updateMany({
          where: { tenantId: ctx.tenantId, id: { not: id } },
          data: { isDefault: false },
        });
        await tx.themeConfig.update({
          where: { id },
          data: { isDefault: true },
        });
        return tx.themeConfig.findUniqueOrThrow({ where: { id } });
      }
      return t;
    });
    return this.toThemeDto(updated);
  }

  private async assertTemplateKey(key: string) {
    const tpl = await this.prisma.template.findUnique({
      where: { key },
      select: { id: true },
    });
    if (!tpl) throw new BadRequestException('templateKey 不存在');
  }

  private toThemeDto(t: any): ThemeConfigDto {
    return {
      id: t.id,
      name: t.name,
      templateKey: t.templateKey,
      tokens: (t.tokens ?? {}) as Record<string, string | number>,
      assets: (t.assets ?? {}) as Record<string, string>,
      version: t.version,
      isDefault: t.isDefault,
    };
  }

  // ---------- 公开:运行时配置 (按子域名,前端换肤) ----------
  async getRuntimeConfig(tenantId: string): Promise<SiteRuntimeConfig> {
    const site = await this.prisma.site.findFirst({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      include: { template: true },
    });
    if (!site) throw new NotFoundException('站点不存在');

    // 取启用主题;未指定则取默认;再退化为该租户首个主题
    let theme = null as any;
    if (site.activeThemeId) {
      theme = await this.prisma.themeConfig.findFirst({
        where: { id: site.activeThemeId, tenantId },
      });
    }
    if (!theme) {
      theme = await this.prisma.themeConfig.findFirst({
        where: { tenantId, isDefault: true },
      });
    }
    if (!theme) {
      theme = await this.prisma.themeConfig.findFirst({
        where: { tenantId },
        orderBy: { createdAt: 'asc' },
      });
    }

    // 输出前再次白名单清洗(纵深防御:即使 DB 被旁路写脏也不外泄注入向量)
    const tokens = theme ? sanitizeTokens(theme.tokens) : {};
    const assets = theme ? sanitizeAssets(theme.assets) : {};

    // Search Console 验证令牌:前台渲染成 meta 标签,Google 据此确认站点所有权。
    // 直接查而不经 GscService,避免 ThemeModule 反向依赖 GrowthModule 造成循环。
    const gsc = await this.prisma.gscConnection.findUnique({
      where: { tenantId },
      select: { verificationToken: true },
    });

    return {
      site: this.toSiteDto(site),
      template: {
        key: site.template.key,
        category: site.template.category as any,
      },
      theme: { tokens, assets },
      siteVerification: gsc?.verificationToken ?? undefined,
    };
  }

  // ============================================================
  // 行业模板 v2:蓝图 / 皮肤 列表 + 应用引擎
  // ============================================================
  listBlueprints() {
    return BLUEPRINTS.map((b) => {
      const landing = b.pages.find((p) => p.slug === b.landingSlug) ?? b.pages[0];
      return {
        key: b.key,
        label: b.label,
        // 适合什么业务。**必须从数据出来** —— 开通引导原来自己维护了一份写死的说明,
        // 只覆盖最早那 3 套;加了 11 套行业蓝图之后,选型器里 11 项没有说明文字,
        // 而这正是客户唯一用来判断"我该选哪个"的信息。
        fit: b.fit,
        modules: b.modules,
        defaultSkin: b.defaultSkin,
        // 选型向导实时预览用:landing 页区块(过白名单)。
        preview: sanitizeBlocks(landing?.blocks ?? []) ?? [],
      };
    });
  }
  listSkins() {
    return SKINS.map((s) => ({
      id: s.id,
      label: s.label,
      tokens: s.tokens,
      layout: s.layout,
      variantFamily: s.variantFamily,
    }));
  }

  // 皮肤 → ThemeConfig tokens(主色/背景 + 布局枚举,flatten 存 Json,经 sanitizeTokens 白名单)。
  // 皮肤 → ThemeConfig.tokens。**把整套 token 都发出去**,不只是两个颜色。
  // 只发 primary/bg 的话,六套皮肤共用同一套默认排版,差别只剩颜色和三个版式枚举 ——
  // 而排版(字体/字号/留白/圆角)比颜色更能决定气质:同样的蓝,紧凑小圆角是工程报价单,
  // 宽松大圆角是消费品牌。词汇表本来就支持,只是一直没接上。
  private skinTokens(skin: Skin): Record<string, string | number> {
    return {
      primary: skin.tokens.primary,
      bg: skin.tokens.bg,
      fontHead: skin.tokens.fontHead,
      fontBody: skin.tokens.fontBody,
      typeScale: skin.tokens.typeScale,
      spacing: skin.tokens.spacing,
      radius: skin.tokens.radius,
      navLayout: skin.layout.navLayout,
      heroLayout: skin.layout.heroLayout,
      cardLayout: skin.layout.cardLayout,
    };
  }
  // 按变体族统一编排区块变体(给 AI 建站向导用)。
  //
  // 向导不套皮肤 —— 它的颜色和版式 token 是自己选的。但区块变体如果也各选各的,
  // 页面就会散:首屏是极简风、下面的 features 却是大卡片、cta 又是通栏。
  // 皮肤里那份 variantFamily 是设计时一起定的,这里只借它,不动 token。
  // skinId 非法 → 原样返回,绝不因为一个拼错的 id 把页面打乱。
  applyVariantFamily(
    blocks: unknown[],
    skinId: string | undefined,
    seed?: string,
  ): unknown[] {
    return applyVariantFamilyUtil(Array.isArray(blocks) ? blocks : [], skinId, seed);
  }

  // 按皮肤 variantFamily 覆盖各区块变体:仅改 variant,props 一律原样保留。
  // 自带变体白名单校验(只在皮肤为该 type 指定了合法 variant 时才覆盖),
  // 因此换肤路径无需再过 sanitizeBlocks —— 避免重跑清洗误改租户已有 props(select 兜底/截断/丢字段)。
  // 换肤路径与 AI 建站路径共用同一份实现 —— 两份逻辑分叉的话,
  // "换肤时协调、AI 生成时不协调"这种差异不会有人发现。
  private applySkinVariants(blocks: any[], skin: Skin, seed?: string): any[] {
    return applyVariantFamilyUtil(Array.isArray(blocks) ? blocks : [], skin.id, seed);
  }
  // 确保 Template 行存在(平台共享蓝本):存在即复用,不存在才创建。不再写 modules(已迁租户级)。
  private async ensureTemplate(
    key: string,
    label: string,
    primary: string,
    bg: string,
  ): Promise<string> {
    const category = key.startsWith('b2b') ? 'b2b' : key.startsWith('blog') ? 'blog' : 'landing';
    // Template 是跨租户共享的平台蓝本:存在即直接复用,租户套蓝图绝不改它
    // (模块门控已迁到租户级 Site.modules;上下架是平台超管职权)。
    const existing = await this.prisma.template.findUnique({ where: { key } });
    if (existing) return existing.id;
    // 仅当该 key 尚未 seed 时按需创建(当前三套蓝图均已 seed,正常走不到这)。
    const created = await this.prisma.template.create({
      data: {
        key,
        name: label,
        category,
        isPublished: true,
        schemaJson: {
          colors: [
            { key: 'primary', label: '主色', default: primary },
            { key: 'bg', label: '背景', default: bg },
          ],
          fonts: [],
        } as object,
      },
    });
    return created.id;
  }

  // 只增不减地打开模块。
  //
  // 给 AI 建站向导用:向导能自由规划栏目,却无权打开对应模块 —— 于是 AI 出了"案例"栏目、
  // 页面也建好了,导航里却不显示、访客点进去 404,因为 portfolio 模块是关的。
  //
  // **只加不减**是刻意的:关模块等于把客户已有内容的入口整个撤掉
  // (关了 blog,已发布的文章就全部访问不到)。AI 觉得用不上不等于客户用不上,
  // 这种破坏性动作不该由一次生成顺手做掉。
  //
  // Site.modules 为 null/非数组时语义是"全开"(见 modules.util),此时什么都不用做 ——
  // 写一个显式数组反而会把原本全开的站点收窄成只剩这几项。
  async ensureModules(ctx: TenantContext, wanted: ModuleId[]): Promise<void> {
    const site = await this.prisma.site.findFirst({
      where: { tenantId: ctx.tenantId },
      select: { id: true, modules: true },
    });
    if (!site) return;
    if (!Array.isArray(site.modules)) return; // 已是全开,不动
    const current = resolveModules(site.modules);
    const merged = Array.from(new Set([...current, ...wanted.filter((m) => ALL_MODULES.includes(m))]));
    if (merged.length === current.length) return; // 没有新增,不写库
    await this.prisma.site.update({
      where: { id: site.id },
      data: { modules: merged as object },
    });
  }

  // 应用行业蓝图:确保模板(含 modules)+ 套默认皮肤主题 + 建默认页(草稿,冲突保留租户的)+ 设 Site nav/template。
  async applyBlueprint(ctx: TenantContext, key: string) {
    const bp = getBlueprint(key);
    if (!bp) throw new BadRequestException('未知行业模板');
    const skin = getSkin(bp.defaultSkin);
    if (!skin) throw new BadRequestException('蓝图默认皮肤无效');

    const templateId = await this.ensureTemplate(
      bp.key,
      bp.label,
      skin.tokens.primary,
      skin.tokens.bg,
    );

    const theme = await this.createTheme(ctx, {
      name: `${bp.label} · ${skin.label}`,
      templateKey: bp.key,
      tokens: this.skinTokens(skin),
      setDefault: true,
    });

    // 默认页:草稿 upsert,冲突保留租户已有(update:{} 不覆盖)。
    let created = 0;
    for (const page of bp.pages) {
      // 骨架 + 按租户抽选的池区块。种子用 tenantId:
      // 同一租户重复套用必然得到同一个站(幂等),不同租户才不同。
      // 用随机数的话客户点两次"套用模板"页面组成就变了,他会以为系统坏了,
      // 而且出问题永远无法复现。
      const composed = composePage(page, ctx.tenantId);
      const blocks = sanitizeBlocks(this.applySkinVariants(composed, skin, ctx.tenantId)) ?? [];
      const exists = await this.prisma.page.findFirst({
        where: { tenantId: ctx.tenantId, slug: page.slug },
        select: { id: true },
      });
      if (exists) continue;
      await this.prisma.page.create({
        data: {
          tenantId: ctx.tenantId,
          title: page.title,
          slug: page.slug,
          content: '',
          status: 'DRAFT',
          blocks: blocks as object,
        },
      });
      created++;
    }

    const siteData = {
      templateId,
      activeThemeId: theme.id,
      headerNav: bp.header as object,
      footerNav: bp.footer as object,
      // 模块门控写到租户级(不再污染共享 Template):每租户独立。
      modules: bp.modules as object,
    };
    // 建站若缺:租户无 Site 时不再静默 no-op(updateMany 命中 0 行问题),改为现建。
    // 正常情况下 createTenant 已建好默认 Site,这里走 update 分支。
    const existing = await this.prisma.site.findFirst({
      where: { tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (existing) {
      await this.prisma.site.update({ where: { id: existing.id }, data: siteData });
    } else {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: ctx.tenantId },
        select: { name: true },
      });
      await this.prisma.site.create({
        data: {
          tenantId: ctx.tenantId,
          name: tenant?.name ?? ctx.slug,
          defaultLocale: 'en',
          ...siteData,
        },
      });
    }

    return { applied: bp.key, skin: bp.defaultSkin, themeId: theme.id, pagesCreated: created, modules: bp.modules };
  }

  // 换皮肤(不改蓝图):新建/设默认主题 + 重排现有页面区块变体(仅 variant,props 不动)。
  async applySkin(ctx: TenantContext, skinId: string) {
    const skin = getSkin(skinId);
    if (!skin) throw new BadRequestException('未知皮肤');
    const site = await this.prisma.site.findFirst({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'asc' },
      include: { template: true },
    });
    if (!site) throw new NotFoundException('站点不存在');

    // 同一套皮肤**复用同一条主题**,不要每次换肤都新建一条。
    //
    // 原来是无条件 createTheme:老板在"专业蓝 / 极简黑白 / 暖色亲和"之间来回试几轮,
    // 主题列表里就攒出一堆同名条目(实测测试时攒到 33 条),而且每条都当过一次默认。
    // 他下次想换回某一套时,面对的是五个都叫「专业蓝(B2B)」的选项 —— 分不清哪个是哪个,
    // 也不敢删。这不是脏数据的问题,是把一个可逆操作变得不可逆。
    //
    // 按 (templateKey, 皮肤名) 找已有的那条:找到就刷新它的 token 并设为默认。
    // 覆盖是对的 —— "应用这套皮肤"本来就是在要求一套原样的皮肤 token;
    // 如果老板在主题编辑器里改过颜色,再点一次换肤就该回到皮肤原样,这符合直觉。
    const tokens = this.skinTokens(skin);
    const existingTheme = await this.prisma.themeConfig.findFirst({
      where: { tenantId: ctx.tenantId, templateKey: site.template.key, name: skin.label },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    const theme = existingTheme
      ? await this.updateTheme(ctx, existingTheme.id, { tokens, setDefault: true })
      : await this.createTheme(ctx, {
          name: skin.label,
          templateKey: site.template.key,
          tokens,
          setDefault: true,
        });

    const pages = await this.prisma.page.findMany({
      where: { tenantId: ctx.tenantId },
      select: { id: true, blocks: true },
    });
    for (const p of pages) {
      if (!Array.isArray(p.blocks)) continue;
      // 只重排变体,不重跑 sanitizeBlocks:换肤绝不动租户已有 props/文案/图。
      //
      // **刻意不传租户种子**:换肤只该改"皮肤有意见"的那些区块。
      // 传了种子的话,皮肤没意见的区块也会被重新抽一遍 ——
      // 老板只是想换个配色,结果页面上一半区块的版式跟着变了,
      // 他会觉得换肤是个不敢碰的按钮。差异化在套蓝图时定一次就够了。
      const rewritten = this.applySkinVariants(p.blocks as any[], skin);
      await this.prisma.page.update({ where: { id: p.id }, data: { blocks: rewritten as object } });
    }

    await this.prisma.site.updateMany({
      where: { tenantId: ctx.tenantId },
      data: { activeThemeId: theme.id },
    });

    return { skin: skin.id, themeId: theme.id };
  }
}
