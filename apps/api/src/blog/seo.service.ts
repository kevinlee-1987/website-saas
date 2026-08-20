import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';
import {
  generateRobots,
  generateSitemap,
  type SitemapEntry,
} from '../../../../packages/seo/dist';
import { AttachSeoDto } from './dto';
import {
  sanitizeHreflang,
  sanitizeJsonLd,
  sanitizeSeoText,
  sanitizeSeoUrl,
} from './seo-sanitize';

// P2-5:单个 sitemap 文件 URL 上限(协议上限 5 万)。MVP 各类型各封顶,超量记日志提示。
const SITEMAP_TYPE_CAP = 25_000;

// 前台 storefront 挂在 /site 下(canonical 也是 `https://{host}/site/...`)。
// sitemap / robots 的路径必须带这个前缀 —— 否则条目全部指向 404,且与 canonical 不一致时
// 会被 isIndexable 当成「canonical 指向他处」直接剔除。节点 7 验收发现并修复。
const STOREFRONT_BASE = '/site';

@Injectable()
export class SeoService {
  private readonly logger = new Logger(SeoService.name);
  constructor(private readonly prisma: PrismaService) {}

  // ---------- POST /admin/seo/attach ----------
  // 给文章或产品挂 SeoMeta(1:1)。建 SeoMeta + 连接外键放一个事务。
  // 不信 body.target 之外的任何东西;targetId 必须属于当前租户。
  // target='product' 时只更新 Product.seoMetaId 外键,不碰产品其它字段、不 import B 的 service。
  async attach(ctx: TenantContext, dto: AttachSeoDto) {
    const seo = dto.seo;
    const jsonLd = sanitizeJsonLd(seo.jsonLd);
    const hreflang = sanitizeHreflang(seo.hreflang);

    const seoData = {
      // P1-4:标量字段清洗(剥 <>" + 限长;url 限 http(s)// 或 / 开头)
      metaTitle: sanitizeSeoText(seo.metaTitle, 300) ?? null,
      metaDesc: sanitizeSeoText(seo.metaDesc, 1000) ?? null,
      ogImage: sanitizeSeoUrl(seo.ogImage) ?? null,
      canonicalUrl: sanitizeSeoUrl(seo.canonicalUrl) ?? null,
      noIndex: seo.noIndex ?? false,
      jsonLd: (jsonLd ?? Prisma.JsonNull) as Prisma.InputJsonValue | typeof Prisma.JsonNull,
      hreflang: (hreflang ?? Prisma.JsonNull) as
        | Prisma.InputJsonValue
        | typeof Prisma.JsonNull,
    };

    if (dto.target === 'post') {
      return this.attachToPost(ctx, dto.targetId, seoData);
    }
    return this.attachToProduct(ctx, dto.targetId, seoData);
  }

  private async attachToPost(
    ctx: TenantContext,
    postId: string,
    seoData: any,
  ) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, tenantId: ctx.tenantId },
      select: { id: true, seoMetaId: true },
    });
    if (!post) throw new NotFoundException('文章不存在');

    const seoMeta = await this.prisma.$transaction(async (tx) => {
      if (post.seoMetaId) {
        // 已挂:原地更新同一条 SeoMeta(1:1 复用,不新建避免孤儿)
        return tx.seoMeta.update({ where: { id: post.seoMetaId }, data: seoData });
      }
      const created = await tx.seoMeta.create({
        data: { ...seoData, tenantId: ctx.tenantId },
      });
      await tx.post.update({
        where: { id: postId },
        data: { seoMetaId: created.id },
      });
      return created;
    });
    return this.toSeoDto(seoMeta);
  }

  private async attachToProduct(
    ctx: TenantContext,
    productId: string,
    seoData: any,
  ) {
    // 只读校验产品归属(共享 schema 只读),只写 Product.seoMetaId 外键,绝不碰 B 的字段。
    const product = await this.prisma.product.findFirst({
      where: { id: productId, tenantId: ctx.tenantId },
      select: { id: true, seoMetaId: true },
    });
    if (!product) throw new NotFoundException('产品不存在');

    const seoMeta = await this.prisma.$transaction(async (tx) => {
      if (product.seoMetaId) {
        return tx.seoMeta.update({
          where: { id: product.seoMetaId },
          data: seoData,
        });
      }
      const created = await tx.seoMeta.create({
        data: { ...seoData, tenantId: ctx.tenantId },
      });
      // 仅更新 seoMetaId 外键
      await tx.product.update({
        where: { id: productId },
        data: { seoMetaId: created.id },
      });
      return created;
    });
    return this.toSeoDto(seoMeta);
  }

  // ---------- GET /site/sitemap.xml ----------
  // 聚合「当前租户」全部 status=PUBLISHED 的 Post + Product。绝不跨租户。
  async buildSitemap(tenantId: string, baseUrl: string): Promise<string> {
    const contentSelect = {
      slug: true,
      publishedSlug: true,
      publishedAt: true,
      seoMeta: {
        select: { noIndex: true, canonicalUrl: true, hreflang: true },
      },
    } as const;

    const [posts, products, pages, portfolio] = await Promise.all([
      this.prisma.post.findMany({
        where: { tenantId, status: 'PUBLISHED' },
        select: contentSelect,
        orderBy: { publishedAt: 'desc' },
        take: SITEMAP_TYPE_CAP,
      }),
      // 只读共享 schema 查 product,不 import B 的 service
      this.prisma.product.findMany({
        where: { tenantId, status: 'PUBLISHED' },
        select: contentSelect,
        orderBy: { publishedAt: 'desc' },
        take: SITEMAP_TYPE_CAP,
      }),
      // 通用页(关于/服务…)同属可收录内容,此前一直漏收 —— 节点 7 验收补上。
      this.prisma.page.findMany({
        where: { tenantId, status: 'PUBLISHED' },
        select: contentSelect,
        orderBy: { publishedAt: 'desc' },
        take: SITEMAP_TYPE_CAP,
      }),
      // 案例/工程业绩:B2B 采购方常直接搜「行业 + 案例」,必须可收录。
      this.prisma.portfolioItem.findMany({
        where: { tenantId, status: 'PUBLISHED', deletedAt: null },
        select: contentSelect,
        orderBy: { publishedAt: 'desc' },
        take: SITEMAP_TYPE_CAP,
      }),
    ]);

    // P2-5:命中上限说明被截断,记日志提示(后续应上 sitemap index 分片)。
    if (
      posts.length === SITEMAP_TYPE_CAP ||
      products.length === SITEMAP_TYPE_CAP ||
      pages.length === SITEMAP_TYPE_CAP ||
      portfolio.length === SITEMAP_TYPE_CAP
    ) {
      this.logger.warn(
        `sitemap 截断 (tenant=${tenantId}): posts=${posts.length} products=${products.length} pages=${pages.length} portfolio=${portfolio.length} 命中上限 ${SITEMAP_TYPE_CAP},需上 sitemap index 分片`,
      );
    }

    const entries: SitemapEntry[] = [
      // 站点首页(此前 sitemap 里没有首页)。
      { path: STOREFRONT_BASE, priority: 1.0 },
      ...pages.map((p) =>
        this.toEntry(
          `${STOREFRONT_BASE}/pages/${p.publishedSlug ?? p.slug}`,
          p.publishedAt,
          p.seoMeta,
          0.6,
        ),
      ),
      ...posts.map((p) =>
        this.toEntry(
          `${STOREFRONT_BASE}/blog/${p.publishedSlug ?? p.slug}`,
          p.publishedAt,
          p.seoMeta,
          0.7,
        ),
      ),
      ...products.map((p) =>
        this.toEntry(
          `${STOREFRONT_BASE}/products/${p.publishedSlug ?? p.slug}`,
          p.publishedAt,
          p.seoMeta,
          0.8,
        ),
      ),
      ...portfolio.map((p) =>
        this.toEntry(
          `${STOREFRONT_BASE}/portfolio/${p.publishedSlug ?? p.slug}`,
          p.publishedAt,
          p.seoMeta,
          0.7,
        ),
      ),
    ];

    return generateSitemap({ site: { baseUrl }, entries });
  }

  // ---------- GET /site/robots.txt ----------
  // 屏蔽该租户所有 noIndex 的 PUBLISHED 内容页;免费版可整站不收录(MVP:按 plan 简化)。
  async buildRobots(
    tenantId: string,
    baseUrl: string,
    plan: string,
  ): Promise<string> {
    // MVP:free 计划整站不收录,其余允许。
    const allowIndexing = plan !== 'free';

    let disallowPaths: string[] = [];
    if (allowIndexing) {
      const noIndexWhere = {
        tenantId,
        status: 'PUBLISHED' as const,
        seoMeta: { is: { noIndex: true } },
      };
      const noIndexSelect = { slug: true, publishedSlug: true } as const;

      const [posts, products, pages, portfolio] = await Promise.all([
        this.prisma.post.findMany({ where: noIndexWhere, select: noIndexSelect }),
        this.prisma.product.findMany({ where: noIndexWhere, select: noIndexSelect }),
        this.prisma.page.findMany({ where: noIndexWhere, select: noIndexSelect }),
        this.prisma.portfolioItem.findMany({
          where: { ...noIndexWhere, deletedAt: null },
          select: noIndexSelect,
        }),
      ]);
      disallowPaths = [
        ...pages.map((p) => `${STOREFRONT_BASE}/pages/${p.publishedSlug ?? p.slug}`),
        ...posts.map((p) => `${STOREFRONT_BASE}/blog/${p.publishedSlug ?? p.slug}`),
        ...products.map((p) => `${STOREFRONT_BASE}/products/${p.publishedSlug ?? p.slug}`),
        ...portfolio.map((p) => `${STOREFRONT_BASE}/portfolio/${p.publishedSlug ?? p.slug}`),
      ];
    }

    return generateRobots({
      site: { baseUrl },
      allowIndexing,
      disallowPaths,
    });
  }

  private toEntry(
    path: string,
    publishedAt: Date | null,
    seoMeta: { noIndex: boolean; canonicalUrl: string | null; hreflang: any } | null,
    priority: number,
  ): SitemapEntry {
    return {
      path,
      lastmod: publishedAt ? publishedAt.toISOString() : undefined,
      changefreq: 'weekly',
      priority,
      noIndex: seoMeta?.noIndex ?? false,
      canonicalUrl: seoMeta?.canonicalUrl ?? undefined,
      hreflang: this.parseHreflang(seoMeta?.hreflang),
    };
  }

  // DB 里的 hreflang 是 Json;读出时再次防御性归一化(纵深防御)。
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

  private toSeoDto(s: any) {
    return {
      id: s.id,
      metaTitle: s.metaTitle ?? undefined,
      metaDesc: s.metaDesc ?? undefined,
      ogImage: s.ogImage ?? undefined,
      canonicalUrl: s.canonicalUrl ?? undefined,
      noIndex: s.noIndex,
      jsonLd: s.jsonLd ?? undefined,
      hreflang: s.hreflang ?? undefined,
    };
  }
}
