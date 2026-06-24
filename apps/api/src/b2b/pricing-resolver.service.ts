import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const Decimal = Prisma.Decimal;

export interface ResolvedPrice {
  unitPrice: Prisma.Decimal; // 解析后有效单价
  basePrice: Prisma.Decimal; // 变体基础价
  tierApplied?: { minQty: number; price: string }; // 命中的阶梯
  moq: number; // 起订量
}

// 定价解析(共享):分组×变体阶梯价 → 有效单价 + MOQ。
//  - effectivePrice: 取 minQty<=qty 中最大 minQty 那档;无匹配/无 group → 回退 variant.basePrice。
//  - MOQ: 该 (group,variant) 阶梯最小 minQty;无阶梯 → product.moq ?? 1。
// 所有金额走 Prisma.Decimal,绝不经 float。
@Injectable()
export class PricingResolverService {
  constructor(private readonly prisma: PrismaService) {}

  // 解析单个 (group,variant,qty) 的有效价 + MOQ。variant 必须属于本租户(调用方先校验或这里兜底)。
  async effectivePrice(
    tenantId: string,
    groupId: string | null | undefined,
    variantId: string,
    qty: number,
  ): Promise<ResolvedPrice> {
    const variant = await this.prisma.productVariant.findFirst({
      where: { id: variantId, product: { tenantId } },
      select: { basePrice: true, product: { select: { moq: true } } },
    });
    if (!variant) {
      // 越权/不存在:由调用方决定如何处理;这里返回 0 价 + MOQ 1 不会被用到。
      // 调用方在门户/后台均会先做归属校验,理论上不会走到这。
      return { unitPrice: new Decimal(0), basePrice: new Decimal(0), moq: 1 };
    }

    const basePrice = variant.basePrice;
    const productMoq = variant.product?.moq ?? 1;

    // 无 group → 无分组价,回退 basePrice;MOQ 用 product.moq。
    if (!groupId) {
      return { unitPrice: basePrice, basePrice, moq: productMoq };
    }

    const tiers = await this.prisma.priceTier.findMany({
      where: { tenantId, groupId, variantId },
      orderBy: { minQty: 'asc' },
      select: { minQty: true, price: true },
    });

    if (tiers.length === 0) {
      // 该组合无阶梯 → 回退 basePrice;MOQ 用 product.moq。
      return { unitPrice: basePrice, basePrice, moq: productMoq };
    }

    const moq = tiers[0].minQty; // 已升序,最小 minQty 即 MOQ

    // 命中 minQty<=qty 中最大 minQty 那档(已升序遍历取最后一个命中)。
    let applied: { minQty: number; price: Prisma.Decimal } | undefined;
    for (const t of tiers) {
      if (t.minQty <= qty) applied = t;
      else break;
    }

    if (!applied) {
      // qty 低于最小阶梯 → 无匹配,回退 basePrice(MOQ 校验由调用方拦截)。
      return { unitPrice: basePrice, basePrice, moq };
    }

    return {
      unitPrice: applied.price,
      basePrice,
      tierApplied: {
        minQty: applied.minQty,
        price: applied.price.toFixed(2),
      },
      moq,
    };
  }
}
