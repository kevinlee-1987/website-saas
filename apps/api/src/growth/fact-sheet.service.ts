import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

// 事实清单:自动生成内容唯一允许引用的事实来源。
//
// 为什么不复用 TenantContextService 的快照:那份快照是为**省 token** 做的裁剪版
// (描述截 120 字、总长封顶 4000),用来给模型找感觉够用,但**没法逐条回验**——
// 它是一段揉在一起的散文,事后无从判断"320gsm 这个数是模型抄来的还是编的"。
//
// 这里要的是相反的东西:把租户自己的数据拆成**原子事实**,每条带稳定 id 和来源指针。
// 生成时只喂这些事实并要求逐句标注引用,生成后按 id 回验。
// 这样"不编造"才是一个能被程序判定的性质,而不是提示词里的一句祈使。
//
// 全部取自租户自己已有的数据(产品规格、变体属性、MOQ/交期、案例、公司信息),
// 不引入任何外部知识——外贸场景里编造的参数或资质会直接害到客户的生意。

export type FactKind =
  | 'site'      // 公司/站点基本信息
  | 'product'   // 产品本身(标题、类型、描述)
  | 'spec'      // 规格参数(最容易被编造,也最要命)
  | 'variant'   // SKU 属性与价格
  | 'trade'     // MOQ / 交期等交易条件
  | 'portfolio' // 交付案例(客户、行业、地区、年份、规模)
  | 'category'; // 经营品类

export interface Fact {
  /** 稳定短 id(f1、f2…),模型在正文里用 [[f1]] 引用 */
  id: string;
  kind: FactKind;
  /** 事实本身,一句话可独立成立 */
  text: string;
  /** 来源指针:审阅页据此跳回原始数据 */
  source: { type: string; id?: string; field?: string };
  /** 该事实里出现的数字/型号 token,核验时用来判断正文里的数字是否有出处 */
  numbers: string[];
}

export interface FactSheet {
  facts: Fact[];
  /** 事实太少时不该硬写——宁可不发,也不让模型靠常识填空 */
  sufficient: boolean;
}

// 单次生成喂进去的事实条数上限。太多会挤爆 prompt 预算,也会让模型引用变随意。
const MAX_FACTS = 80;
const MAX_PRODUCTS = 20;
const MAX_PORTFOLIO = 10;
// 低于这个条数就认为"素材不足"。凭 3 条事实写一篇技术文章,模型必然要靠编来凑长度。
const MIN_FACTS_FOR_ARTICLE = 8;

// 抽出数字与型号 token(320gsm / 1000 / ISO9001 / 12mm)。
// 核验阶段拿正文里的数字跟这些比对——正文出现了事实清单里没有的数字,就是无出处断言。
function numberTokens(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/\d+(?:[.,]\d+)?/g)) {
    out.add(m[0].replace(/,/g, ''));
  }
  return [...out];
}

function clean(s: unknown, max = 200): string | null {
  if (typeof s !== 'string') return null;
  // 去掉 markdown/HTML 残留,事实要能独立成句地读。
  const t = s
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_`>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return null;
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

@Injectable()
export class FactSheetService {
  constructor(private readonly prisma: PrismaService) {}

  // 组装本租户的事实清单。只读,强 tenantId 隔离。
  async build(tenantId: string): Promise<FactSheet> {
    const facts: Fact[] = [];
    let seq = 0;
    const push = (
      kind: FactKind,
      text: string | null,
      source: Fact['source'],
    ): void => {
      if (!text || facts.length >= MAX_FACTS) return;
      seq += 1;
      facts.push({ id: `f${seq}`, kind, text, source, numbers: numberTokens(text) });
    };

    const [site, products, portfolio, categories] = await Promise.all([
      this.prisma.site.findFirst({
        where: { tenantId },
        select: { name: true, defaultLocale: true },
      }),
      // 只取已发布产品:草稿产品的参数还没定稿,拿它当事实会把未定的东西写进对外文章。
      this.prisma.product.findMany({
        where: { tenantId, status: 'PUBLISHED', deletedAt: null },
        select: {
          id: true,
          title: true,
          description: true,
          type: true,
          moq: true,
          leadTime: true,
          specs: true,
          category: { select: { name: true } },
          variants: {
            select: { sku: true, attrs: true, basePrice: true },
            take: 5,
          },
        },
        orderBy: { createdAt: 'desc' },
        take: MAX_PRODUCTS,
      }),
      this.prisma.portfolioItem.findMany({
        where: { tenantId, status: 'PUBLISHED', deletedAt: null },
        select: {
          id: true,
          title: true,
          summary: true,
          client: true,
          industry: true,
          location: true,
          year: true,
          scale: true,
        },
        orderBy: { sortOrder: 'desc' },
        take: MAX_PORTFOLIO,
      }),
      this.prisma.category.findMany({
        where: { tenantId },
        select: { name: true },
        take: 20,
      }),
    ]);

    if (site?.name) {
      push('site', `本公司站点名称为「${site.name}」。`, { type: 'site', field: 'name' });
    }
    if (categories.length) {
      push(
        'category',
        `本公司经营的产品品类包括:${categories.map((c) => c.name).join('、')}。`,
        { type: 'category' },
      );
    }

    for (const p of products) {
      const src = { type: 'product', id: p.id };
      const cat = p.category?.name ? `(品类:${p.category.name})` : '';
      push('product', `本公司有产品「${p.title}」${cat}。`, { ...src, field: 'title' });

      const desc = clean(p.description);
      if (desc) push('product', `产品「${p.title}」的官方描述:${desc}`, { ...src, field: 'description' });

      // 规格参数是最容易被编造、后果也最严重的一类,逐条拆开而不是打包成一句,
      // 这样核验能精确到"是哪一条参数没出处"。
      const specs = Array.isArray(p.specs) ? p.specs : [];
      for (const raw of specs.slice(0, 8)) {
        const label = clean((raw as any)?.label, 40);
        const value = clean((raw as any)?.value, 60);
        if (label && value) {
          push('spec', `产品「${p.title}」的${label}为 ${value}。`, { ...src, field: `specs.${label}` });
        }
      }

      if (p.moq != null) {
        push('trade', `产品「${p.title}」的最小起订量为 ${p.moq}。`, { ...src, field: 'moq' });
      }
      const lead = clean(p.leadTime, 60);
      if (lead) {
        push('trade', `产品「${p.title}」的交期为 ${lead}。`, { ...src, field: 'leadTime' });
      }

      for (const v of p.variants) {
        const attrs = v.attrs && typeof v.attrs === 'object' ? v.attrs : null;
        const attrText = attrs
          ? Object.entries(attrs as Record<string, unknown>)
              .filter(([, val]) => val != null && String(val).trim())
              .map(([k, val]) => `${k}:${String(val).trim()}`)
              .join('、')
          : '';
        if (attrText) {
          push('variant', `产品「${p.title}」有规格 ${v.sku}(${attrText})。`, {
            type: 'product',
            id: p.id,
            field: `variant.${v.sku}`,
          });
        }
      }
    }

    for (const c of portfolio) {
      const src = { type: 'portfolio', id: c.id };
      const bits: string[] = [];
      if (c.industry) bits.push(`行业 ${c.industry}`);
      if (c.location) bits.push(`地区 ${c.location}`);
      if (c.year) bits.push(`${c.year} 年交付`);
      if (c.scale) bits.push(`规模 ${clean(c.scale, 60)}`);
      // 客户名很多项目不便具名,有才写——不能因为"案例更有说服力"就替客户编一个甲方。
      if (c.client) bits.push(`客户 ${c.client}`);
      push(
        'portfolio',
        `本公司交付过案例「${c.title}」${bits.length ? `(${bits.join(',')})` : ''}。`,
        { ...src, field: 'title' },
      );
      const summary = clean(c.summary);
      if (summary) {
        push('portfolio', `案例「${c.title}」概要:${summary}`, { ...src, field: 'summary' });
      }
    }

    return { facts, sufficient: facts.length >= MIN_FACTS_FOR_ARTICLE };
  }

  // 渲染成喂给模型的编号清单。编号即引用键,模型只能引用这里出现过的 id。
  render(sheet: FactSheet): string {
    return sheet.facts.map((f) => `[${f.id}] ${f.text}`).join('\n');
  }
}
