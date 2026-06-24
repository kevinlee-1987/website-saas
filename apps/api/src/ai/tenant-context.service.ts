import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';

// 租户业务上下文快照:供 content / seo / topic / product_opt 注入 prompt 用。
// 复用 chat / agent 的快照思路(只读、强 ctx.tenantId 隔离、字段精简、条数封顶),
// 额外严控 token 预算(总长上限 + 各字段限长),避免无谓消耗用户 credits。

// 条数封顶(喂 LLM 的快照行,控成本)。
const MAX_PRODUCTS = 25;
const MAX_POSTS = 8;
const MAX_CATEGORIES = 30;

// 各字段限长(单位:字符,粗略≈token×1.5~2,够紧凑即可)。
const PRODUCT_DESC_LEN = 120;
const POST_EXCERPT_LEN = 120;
const SITE_NAME_LEN = 80;

// 整段上下文文本总长上限(超出截断,硬护栏防 prompt 膨胀)。
const TOTAL_BUDGET = 4000;

export interface TenantContextProductSnap {
  title: string;
  description?: string;
  price?: number; // 代表价(首个变体 basePrice;无变体省略)
  moq?: number;
}
export interface TenantContextPostSnap {
  title: string;
  excerpt?: string;
}
export interface TenantContextSnapshot {
  siteName?: string;
  locales: string[];
  categories: string[];
  products: TenantContextProductSnap[];
  posts: TenantContextPostSnap[];
}

export interface BuildTenantContextOpts {
  // 是否纳入产品(默认 true)。topic 不需要逐条产品时可关。
  includeProducts?: boolean;
  // 是否纳入已发布文章(默认 true)。
  includePosts?: boolean;
  // 是否纳入分类(默认 true)。
  includeCategories?: boolean;
  // 仅取已发布产品(默认 false:产品文案/优化也会用到草稿态自家产品)。
  publishedProductsOnly?: boolean;
  // 覆盖产品封顶(默认 MAX_PRODUCTS)。
  maxProducts?: number;
  // 覆盖文章封顶(默认 MAX_POSTS)。
  maxPosts?: number;
}

function clip(s: string | null | undefined, max: number): string | undefined {
  if (typeof s !== 'string') return undefined;
  const t = s.trim();
  if (!t) return undefined;
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

@Injectable()
export class TenantContextService {
  constructor(private readonly prisma: PrismaService) {}

  // 拉取并组装本租户业务上下文(只读,强 ctx.tenantId 隔离)。
  async buildSnapshot(
    ctx: TenantContext,
    opts: BuildTenantContextOpts = {},
  ): Promise<TenantContextSnapshot> {
    const {
      includeProducts = true,
      includePosts = true,
      includeCategories = true,
      publishedProductsOnly = false,
      maxProducts = MAX_PRODUCTS,
      maxPosts = MAX_POSTS,
    } = opts;

    const tenantId = ctx.tenantId;

    const [site, categories, products, posts] = await Promise.all([
      this.prisma.site.findFirst({
        where: { tenantId },
        orderBy: { createdAt: 'asc' },
        select: { name: true, defaultLocale: true, locales: true },
      }),
      includeCategories
        ? this.prisma.category.findMany({
            where: { tenantId },
            orderBy: { name: 'asc' },
            take: MAX_CATEGORIES,
            select: { name: true },
          })
        : Promise.resolve([] as { name: string }[]),
      includeProducts
        ? this.prisma.product.findMany({
            where: {
              tenantId,
              ...(publishedProductsOnly ? { status: 'PUBLISHED' } : {}),
            },
            orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
            take: Math.min(Math.max(maxProducts, 1), MAX_PRODUCTS),
            select: {
              title: true,
              description: true,
              moq: true,
              variants: { take: 1, select: { basePrice: true } },
            },
          })
        : Promise.resolve(
            [] as {
              title: string;
              description: string | null;
              moq: number | null;
              variants: { basePrice: unknown }[];
            }[],
          ),
      includePosts
        ? this.prisma.post.findMany({
            where: { tenantId, status: 'PUBLISHED' },
            orderBy: { publishedAt: 'desc' },
            take: Math.min(Math.max(maxPosts, 1), MAX_POSTS),
            select: { title: true, excerpt: true },
          })
        : Promise.resolve([] as { title: string; excerpt: string | null }[]),
    ]);

    const locales = Array.isArray(site?.locales)
      ? (site!.locales as unknown[]).filter(
          (l): l is string => typeof l === 'string',
        )
      : site?.defaultLocale
        ? [site.defaultLocale]
        : [];

    return {
      siteName: clip(site?.name, SITE_NAME_LEN),
      locales,
      categories: categories.map((c) => c.name).filter(Boolean),
      products: products.map((p) => {
        const price = p.variants[0] ? Number(p.variants[0].basePrice) : undefined;
        return {
          title: p.title,
          description: clip(p.description, PRODUCT_DESC_LEN),
          price: Number.isFinite(price) ? price : undefined,
          moq: typeof p.moq === 'number' ? p.moq : undefined,
        };
      }),
      posts: posts.map((p) => ({
        title: p.title,
        excerpt: clip(p.excerpt, POST_EXCERPT_LEN),
      })),
    };
  }

  // 把快照渲染成紧凑文本块(总长封顶截断),用于嵌进 prompt 的 <业务背景> 区。
  // 空快照返回空串,调用方据此决定是否注入。
  renderContextText(snap: TenantContextSnapshot): string {
    const lines: string[] = [];
    if (snap.siteName) lines.push(`站点名: ${snap.siteName}`);
    if (snap.locales.length) lines.push(`启用语言: ${snap.locales.join(', ')}`);
    if (snap.categories.length) {
      lines.push(`产品分类: ${snap.categories.join('、')}`);
    }
    if (snap.products.length) {
      lines.push('本店产品:');
      for (const p of snap.products) {
        const parts: string[] = [`- ${p.title}`];
        if (p.description) parts.push(`:${p.description}`);
        const meta: string[] = [];
        if (typeof p.price === 'number') meta.push(`价格≈${p.price}`);
        if (typeof p.moq === 'number') meta.push(`MOQ ${p.moq}`);
        if (meta.length) parts.push(`(${meta.join(',')})`);
        lines.push(parts.join(''));
      }
    }
    if (snap.posts.length) {
      lines.push('近期已发布文章:');
      for (const p of snap.posts) {
        lines.push(`- ${p.title}${p.excerpt ? `:${p.excerpt}` : ''}`);
      }
    }
    const text = lines.join('\n');
    return text.length > TOTAL_BUDGET ? text.slice(0, TOTAL_BUDGET) : text;
  }

  // 便捷:一次拿到渲染好的上下文文本(空则返回空串)。
  async buildContextText(
    ctx: TenantContext,
    opts?: BuildTenantContextOpts,
  ): Promise<{ text: string; snapshot: TenantContextSnapshot }> {
    const snapshot = await this.buildSnapshot(ctx, opts);
    return { text: this.renderContextText(snapshot), snapshot };
  }

  // 在快照产品里按 brief 找最匹配的一条(供 product_description 用真实属性)。
  // 简单包含匹配:产品标题 token 命中 brief 即算;返回首个命中项。
  matchProduct(
    snap: TenantContextSnapshot,
    brief: string,
  ): TenantContextProductSnap | undefined {
    const b = (brief ?? '').toLowerCase();
    if (!b) return undefined;
    let best: TenantContextProductSnap | undefined;
    let bestScore = 0;
    for (const p of snap.products) {
      const title = p.title.toLowerCase();
      // 整标题命中优先;否则按标题里的关键词命中数打分。
      if (b.includes(title) && title.length >= 2) return p;
      const tokens = title.split(/[\s,，、/]+/).filter((t) => t.length >= 2);
      const score = tokens.filter((t) => b.includes(t)).length;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return bestScore >= 1 ? best : undefined;
  }
}
