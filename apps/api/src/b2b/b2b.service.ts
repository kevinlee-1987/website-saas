import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';
import type { ResolvedTenant } from '../common/request.types';
import { resolveModules } from '../theme/modules.util';
import { PricingResolverService } from './pricing-resolver.service';
import { priceQuote } from '../shop/pricing';
import { CrmService } from '../crm/crm.service';
import {
  CreateCustomerDto,
  CreatePortalQuoteDto,
  SetVariantPriceTiersDto,
  UpdateCustomerDto,
  UpsertCustomerGroupDto,
} from './dto';
import type {
  CustomerDto,
  CustomerGroupDto,
  CustomerJwtPayload,
  CustomerSessionDto,
  EffectivePriceDto,
  PortalProductPriceDto,
  PortalQuoteDto,
  VariantPriceTiersDto,
} from './b2b.contract.types';

const Decimal = Prisma.Decimal;

@Injectable()
export class B2bService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly pricing: PricingResolverService,
    private readonly crm: CrmService,
  ) {}

  private isUniqueViolation(e: unknown): boolean {
    return (
      e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002'
    );
  }

  // ============================================================
  // 客户分组(ADMIN+)
  // ============================================================
  async listGroups(ctx: TenantContext): Promise<CustomerGroupDto[]> {
    const groups = await this.prisma.customerGroup.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { name: 'asc' },
      include: { _count: { select: { customers: true } } },
    });
    return groups.map((g) => ({
      id: g.id,
      name: g.name,
      slug: g.slug,
      note: g.note ?? undefined,
      customerCount: g._count.customers,
    }));
  }

  async createGroup(
    ctx: TenantContext,
    dto: UpsertCustomerGroupDto,
  ): Promise<CustomerGroupDto> {
    try {
      const created = await this.prisma.customerGroup.create({
        data: {
          tenantId: ctx.tenantId,
          name: dto.name,
          slug: dto.slug,
          note: dto.note ?? null,
        },
      });
      return {
        id: created.id,
        name: created.name,
        slug: created.slug,
        note: created.note ?? undefined,
        customerCount: 0,
      };
    } catch (e) {
      if (this.isUniqueViolation(e)) {
        throw new ConflictException('分组 slug 在该租户内已存在');
      }
      throw e;
    }
  }

  async updateGroup(
    ctx: TenantContext,
    id: string,
    dto: UpsertCustomerGroupDto,
  ): Promise<CustomerGroupDto> {
    const existing = await this.prisma.customerGroup.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('分组不存在');

    try {
      const updated = await this.prisma.customerGroup.update({
        where: { id },
        data: { name: dto.name, slug: dto.slug, note: dto.note ?? null },
        include: { _count: { select: { customers: true } } },
      });
      return {
        id: updated.id,
        name: updated.name,
        slug: updated.slug,
        note: updated.note ?? undefined,
        customerCount: updated._count.customers,
      };
    } catch (e) {
      if (this.isUniqueViolation(e)) {
        throw new ConflictException('分组 slug 在该租户内已存在');
      }
      throw e;
    }
  }

  // 删除策略:有成员则拒删(避免误删导致一批买家失去分组价);需先移出/改组。
  async deleteGroup(ctx: TenantContext, id: string): Promise<{ ok: true }> {
    const group = await this.prisma.customerGroup.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true, _count: { select: { customers: true } } },
    });
    if (!group) throw new NotFoundException('分组不存在');
    if (group._count.customers > 0) {
      throw new ConflictException('该分组仍有买家,请先移出或改组再删除');
    }
    // 阶梯价随 onDelete: Cascade 一并清除。
    await this.prisma.customerGroup.delete({ where: { id } });
    return { ok: true };
  }

  // ============================================================
  // 买家账号(ADMIN+)。返回体绝不含 password 哈希。
  // ============================================================
  private toCustomerDto(c: {
    id: string;
    email: string;
    name: string | null;
    groupId: string | null;
    status: string;
    createdAt: Date;
    group?: { name: string } | null;
  }): CustomerDto {
    return {
      id: c.id,
      email: c.email,
      name: c.name ?? undefined,
      groupId: c.groupId ?? undefined,
      groupName: c.group?.name ?? undefined,
      status: c.status as CustomerDto['status'],
      createdAt: c.createdAt.toISOString(),
    };
  }

  async listCustomers(ctx: TenantContext): Promise<CustomerDto[]> {
    const customers = await this.prisma.customer.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'desc' },
      // 显式 select,绝不带出 password。
      select: {
        id: true,
        email: true,
        name: true,
        groupId: true,
        status: true,
        createdAt: true,
        group: { select: { name: true } },
      },
    });
    return customers.map((c) => this.toCustomerDto(c));
  }

  // 校验 groupId 属于本租户;返回归一后的 groupId(或抛 400)。
  private async assertGroup(
    tenantId: string,
    groupId: string,
  ): Promise<void> {
    const group = await this.prisma.customerGroup.findFirst({
      where: { id: groupId, tenantId },
      select: { id: true },
    });
    if (!group) throw new BadRequestException('groupId 非法或不属于本租户');
  }

  async createCustomer(
    ctx: TenantContext,
    dto: CreateCustomerDto,
  ): Promise<CustomerDto> {
    if (dto.groupId) await this.assertGroup(ctx.tenantId, dto.groupId);

    try {
      const created = await this.prisma.customer.create({
        data: {
          tenantId: ctx.tenantId,
          email: dto.email.toLowerCase(),
          name: dto.name ?? null,
          password: bcrypt.hashSync(dto.password, 10),
          groupId: dto.groupId ?? null,
          status: 'ACTIVE',
        },
        select: {
          id: true,
          email: true,
          name: true,
          groupId: true,
          status: true,
          createdAt: true,
          group: { select: { name: true } },
        },
      });
      return this.toCustomerDto(created);
    } catch (e) {
      if (this.isUniqueViolation(e)) {
        throw new ConflictException('该邮箱在本租户已存在买家');
      }
      throw e;
    }
  }

  async updateCustomer(
    ctx: TenantContext,
    id: string,
    dto: UpdateCustomerDto,
  ): Promise<CustomerDto> {
    const existing = await this.prisma.customer.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('买家不存在');

    const data: Prisma.CustomerUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.password !== undefined) {
      data.password = bcrypt.hashSync(dto.password, 10);
    }
    // groupId: null = 移出;string = 改组(校验归属);undefined = 不动。
    if (dto.groupId !== undefined) {
      if (dto.groupId === null) {
        data.group = { disconnect: true };
      } else {
        await this.assertGroup(ctx.tenantId, dto.groupId);
        data.group = { connect: { id: dto.groupId } };
      }
    }

    const updated = await this.prisma.customer.update({
      where: { id },
      data,
      select: {
        id: true,
        email: true,
        name: true,
        groupId: true,
        status: true,
        createdAt: true,
        group: { select: { name: true } },
      },
    });
    return this.toCustomerDto(updated);
  }

  // 抹除买家账号(GDPR/PIPL 删除权,租户作用域):删除 Customer 行 + 抹除其历史询价里的
  // 个人数据(buyerName/buyerEmail)。Quote.customerId 删除后会 SetNull,但 buyer* 字段留 PII,
  // 故先在同一事务内洗掉。仅 status=DISABLED 的软停用不满足「被遗忘权」,此为真删除。
  async eraseCustomer(
    ctx: TenantContext,
    id: string,
  ): Promise<{ erased: true; scrubbedQuotes: number }> {
    const existing = await this.prisma.customer.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('买家不存在');

    return this.prisma.$transaction(async (tx) => {
      const scrubbed = await tx.quote.updateMany({
        where: { tenantId: ctx.tenantId, customerId: id },
        data: { buyerName: '[已删除]', buyerEmail: '[已删除]' },
      });
      await tx.customer.delete({ where: { id } });
      return { erased: true as const, scrubbedQuotes: scrubbed.count };
    });
  }

  // ============================================================
  // 阶梯价(ADMIN+)
  // ============================================================

  // 校验 group + variant 均属本租户,返回 variant 的 sku/basePrice。
  private async assertGroupAndVariant(
    tenantId: string,
    groupId: string,
    variantId: string,
  ): Promise<{ sku: string; basePrice: Prisma.Decimal }> {
    const group = await this.prisma.customerGroup.findFirst({
      where: { id: groupId, tenantId },
      select: { id: true },
    });
    if (!group) throw new BadRequestException('groupId 非法或不属于本租户');

    const variant = await this.prisma.productVariant.findFirst({
      where: { id: variantId, product: { tenantId } },
      select: { sku: true, basePrice: true },
    });
    if (!variant) {
      throw new BadRequestException('variantId 非法或不属于本租户');
    }
    return variant;
  }

  async getVariantPriceTiers(
    ctx: TenantContext,
    groupId: string,
    variantId: string,
  ): Promise<VariantPriceTiersDto> {
    const variant = await this.assertGroupAndVariant(
      ctx.tenantId,
      groupId,
      variantId,
    );
    const tiers = await this.prisma.priceTier.findMany({
      where: { tenantId: ctx.tenantId, groupId, variantId },
      orderBy: { minQty: 'asc' },
      select: { minQty: true, price: true },
    });
    return {
      groupId,
      variantId,
      sku: variant.sku,
      basePrice: variant.basePrice.toFixed(2),
      tiers: tiers.map((t) => ({ minQty: t.minQty, price: t.price.toFixed(2) })),
    };
  }

  // 覆盖该 (group,variant) 全部阶梯:事务删旧建新。空数组 = 清除。
  async setVariantPriceTiers(
    ctx: TenantContext,
    dto: SetVariantPriceTiersDto,
  ): Promise<VariantPriceTiersDto> {
    const variant = await this.assertGroupAndVariant(
      ctx.tenantId,
      dto.groupId,
      dto.variantId,
    );

    // minQty 去重(覆盖同 minQty 视为冲突,直接拒绝以免静默丢档)。
    const seen = new Set<number>();
    const rows = dto.tiers.map((t) => {
      if (seen.has(t.minQty)) {
        throw new BadRequestException(`minQty 重复: ${t.minQty}`);
      }
      seen.add(t.minQty);
      const price = new Decimal(t.price);
      if (price.lt(0)) throw new BadRequestException('price 不得为负');
      return {
        tenantId: ctx.tenantId,
        groupId: dto.groupId,
        variantId: dto.variantId,
        minQty: t.minQty,
        price: price.toDecimalPlaces(2, Decimal.ROUND_HALF_UP),
      };
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.priceTier.deleteMany({
        where: {
          tenantId: ctx.tenantId,
          groupId: dto.groupId,
          variantId: dto.variantId,
        },
      });
      if (rows.length > 0) {
        await tx.priceTier.createMany({ data: rows });
      }
    });

    const saved = await this.prisma.priceTier.findMany({
      where: {
        tenantId: ctx.tenantId,
        groupId: dto.groupId,
        variantId: dto.variantId,
      },
      orderBy: { minQty: 'asc' },
      select: { minQty: true, price: true },
    });
    return {
      groupId: dto.groupId,
      variantId: dto.variantId,
      sku: variant.sku,
      basePrice: variant.basePrice.toFixed(2),
      tiers: saved.map((t) => ({ minQty: t.minQty, price: t.price.toFixed(2) })),
    };
  }

  // 后台预览有效价。
  async previewEffective(
    ctx: TenantContext,
    variantId: string,
    qty: number,
    groupId?: string,
  ): Promise<EffectivePriceDto> {
    // 校验 variant 归属本租户(防跨租户探测)。
    const variant = await this.prisma.productVariant.findFirst({
      where: { id: variantId, product: { tenantId: ctx.tenantId } },
      select: { id: true },
    });
    if (!variant) throw new BadRequestException('variantId 非法或不属于本租户');
    if (groupId) await this.assertGroup(ctx.tenantId, groupId);

    const resolved = await this.pricing.effectivePrice(
      ctx.tenantId,
      groupId ?? null,
      variantId,
      qty,
    );
    return {
      variantId,
      qty,
      unitPrice: resolved.unitPrice.toFixed(2),
      basePrice: resolved.basePrice.toFixed(2),
      tierApplied: resolved.tierApplied,
    };
  }

  // ============================================================
  // 买家认证(第三身份 type 'customer')
  // ============================================================
  async customerLogin(
    resolved: ResolvedTenant,
    email: string,
    password: string,
  ): Promise<CustomerSessionDto> {
    const customer = await this.prisma.customer.findFirst({
      where: { tenantId: resolved.tenantId, email: email.toLowerCase() },
      include: { group: { select: { id: true, name: true } } },
    });
    // 登录失败统一通用文案,不泄漏账号是否存在 / 是否被停用。
    if (
      !customer ||
      customer.status !== 'ACTIVE' ||
      !bcrypt.compareSync(password, customer.password)
    ) {
      throw new UnauthorizedException('邮箱或密码错误');
    }

    const payload: CustomerJwtPayload = {
      type: 'customer',
      sub: customer.id,
      tenantId: resolved.tenantId,
      email: customer.email,
      groupId: customer.groupId ?? undefined,
      authVersion: customer.authVersion,
    };
    return {
      token: this.jwt.sign(payload),
      customer: {
        id: customer.id,
        email: customer.email,
        name: customer.name ?? undefined,
        groupId: customer.group?.id ?? undefined,
        groupName: customer.group?.name ?? undefined,
      },
    };
  }

  async customerMe(
    payload: CustomerJwtPayload,
  ): Promise<CustomerSessionDto['customer']> {
    const customer = await this.prisma.customer.findFirst({
      where: { id: payload.sub, tenantId: payload.tenantId },
      select: {
        id: true,
        email: true,
        name: true,
        group: { select: { id: true, name: true } },
      },
    });
    if (!customer) throw new UnauthorizedException('买家不存在');
    return {
      id: customer.id,
      email: customer.email,
      name: customer.name ?? undefined,
      groupId: customer.group?.id ?? undefined,
      groupName: customer.group?.name ?? undefined,
    };
  }

  // ============================================================
  // 买家门户(严格按 token 的 tenantId + customerId)
  // ============================================================

  // 门户产品价:仅本租户 PUBLISHED 产品;每变体带 basePrice + 该买家分组 groupPrice + tiers + moq。
  async portalProducts(
    payload: CustomerJwtPayload,
  ): Promise<PortalProductPriceDto[]> {
    const products = await this.prisma.product.findMany({
      where: { tenantId: payload.tenantId, status: 'PUBLISHED' },
      orderBy: { publishedAt: 'desc' },
      include: { variants: true },
    });

    const groupId = payload.groupId ?? null;

    // priceTier 模块未启用时不暴露阶梯价(与门控一致;groupPrice/moq 自然回退到 basePrice / 产品 moq)。
    const site = await this.prisma.site.findFirst({
      where: { tenantId: payload.tenantId },
      select: { modules: true },
    });
    const priceTierOn = resolveModules(site?.modules).includes('priceTier');

    // 一次性拉该分组对这些变体的所有阶梯,内存里组装(避免 N+1)。
    const variantIds = products.flatMap((p) => p.variants.map((v) => v.id));
    const tiersByVariant = new Map<
      string,
      { minQty: number; price: Prisma.Decimal }[]
    >();
    if (priceTierOn && groupId && variantIds.length > 0) {
      const tiers = await this.prisma.priceTier.findMany({
        where: {
          tenantId: payload.tenantId,
          groupId,
          variantId: { in: variantIds },
        },
        orderBy: { minQty: 'asc' },
        select: { variantId: true, minQty: true, price: true },
      });
      for (const t of tiers) {
        const arr = tiersByVariant.get(t.variantId) ?? [];
        arr.push({ minQty: t.minQty, price: t.price });
        tiersByVariant.set(t.variantId, arr);
      }
    }

    return products.map((p) => ({
      productId: p.id,
      slug: p.slug,
      title: p.title,
      variants: p.variants.map((v) => {
        const tiers = tiersByVariant.get(v.id) ?? [];
        const basePrice = v.basePrice;
        // groupPrice = qty=1 解析价:无阶梯/无 group → basePrice;有则取最小阶梯(minQty<=1 通常无,
        // 故 groupPrice 展示最低档价作引导价)。
        let groupPrice = basePrice;
        let moq = p.moq ?? 1;
        if (tiers.length > 0) {
          moq = tiers[0].minQty;
          // qty=1 命中:minQty<=1 的最大档;无则用最低阶梯价作展示引导价。
          const hit = tiers.filter((t) => t.minQty <= 1).pop();
          groupPrice = hit ? hit.price : tiers[0].price;
        }
        return {
          variantId: v.id,
          sku: v.sku,
          attrs: (v.attrs ?? {}) as Record<string, string>,
          basePrice: basePrice.toFixed(2),
          groupPrice: groupPrice.toFixed(2),
          tiers: tiers.map((t) => ({
            minQty: t.minQty,
            price: t.price.toFixed(2),
          })),
          moq,
        };
      }),
    }));
  }

  private toPortalQuoteDto(q: {
    id: string;
    status: string;
    incoterm: string;
    currency: string;
    total: Prisma.Decimal | null;
    createdAt: Date;
    items: { productId: string; qty: number; unitPrice: Prisma.Decimal }[];
    order?: { status: string } | null;
    productTitles?: Map<string, string>;
  }): PortalQuoteDto {
    return {
      id: q.id,
      status: q.status,
      incoterm: q.incoterm,
      currency: q.currency,
      total: q.total !== null ? q.total.toFixed(2) : undefined,
      createdAt: q.createdAt.toISOString(),
      items: q.items.map((i) => ({
        productId: i.productId,
        productTitle: q.productTitles?.get(i.productId),
        qty: i.qty,
        unitPrice: i.unitPrice.toFixed(2),
      })),
      orderStatus: q.order?.status,
    };
  }

  async portalListQuotes(
    payload: CustomerJwtPayload,
  ): Promise<PortalQuoteDto[]> {
    const quotes = await this.prisma.quote.findMany({
      where: { tenantId: payload.tenantId, customerId: payload.sub },
      orderBy: { createdAt: 'desc' },
      include: { items: true, order: { select: { status: true } } },
    });
    const titles = await this.productTitleMap(
      payload.tenantId,
      quotes.flatMap((q) => q.items.map((i) => i.productId)),
    );
    return quotes.map((q) =>
      this.toPortalQuoteDto({ ...q, productTitles: titles }),
    );
  }

  async portalGetQuote(
    payload: CustomerJwtPayload,
    id: string,
  ): Promise<PortalQuoteDto> {
    const quote = await this.prisma.quote.findFirst({
      // 归属校验:必须本租户 + 本买家。
      where: { id, tenantId: payload.tenantId, customerId: payload.sub },
      include: { items: true, order: { select: { status: true } } },
    });
    if (!quote) throw new NotFoundException('报价单不存在');
    const titles = await this.productTitleMap(
      payload.tenantId,
      quote.items.map((i) => i.productId),
    );
    return this.toPortalQuoteDto({ ...quote, productTitles: titles });
  }

  private async productTitleMap(
    tenantId: string,
    productIds: string[],
  ): Promise<Map<string, string>> {
    const ids = [...new Set(productIds)];
    if (ids.length === 0) return new Map();
    const products = await this.prisma.product.findMany({
      where: { id: { in: ids }, tenantId },
      select: { id: true, title: true },
    });
    return new Map(products.map((p) => [p.id, p.title]));
  }

  // 建报价:unitPrice 由 effectivePrice 按买家分组阶梯算;校验每条 qty>=MOQ;total 走 Incoterms 计价。
  async portalCreateQuote(
    payload: CustomerJwtPayload,
    dto: CreatePortalQuoteDto,
  ): Promise<PortalQuoteDto> {
    const incoterm = (dto.incoterm ?? 'FOB').trim().toUpperCase();
    const currency = dto.currency ?? 'USD';

    const lines = await this.resolveQuoteLines(payload, dto.items);

    return this.persistQuote(payload, incoterm, currency, lines);
  }

  // 复购:复制旧报价条目为新 PENDING 报价,unitPrice 按当前分组阶梯重算。
  async portalReorder(
    payload: CustomerJwtPayload,
    quoteId: string,
  ): Promise<PortalQuoteDto> {
    const old = await this.prisma.quote.findFirst({
      where: { id: quoteId, tenantId: payload.tenantId, customerId: payload.sub },
      include: { items: true },
    });
    if (!old) throw new NotFoundException('报价单不存在');
    if (old.items.length === 0) {
      throw new BadRequestException('原报价无条目,无法复购');
    }

    // 复用归属买家的旧条目(productId/qty),按当前分组阶梯重算单价。
    // 旧条目无 variantId(QuoteItem 只存 productId),按 product 的首个变体取价。
    const items = old.items.map((i) => ({
      productId: i.productId,
      qty: i.qty,
    }));
    const lines = await this.resolveQuoteLines(payload, items);
    return this.persistQuote(payload, old.incoterm, old.currency, lines);
  }

  // 解析报价行:校验产品属本租户且 PUBLISHED;按分组阶梯定价;校验 qty>=MOQ。
  private async resolveQuoteLines(
    payload: CustomerJwtPayload,
    items: { productId: string; variantId?: string; qty: number }[],
  ): Promise<
    { productId: string; qty: number; unitPrice: Prisma.Decimal }[]
  > {
    const productIds = [...new Set(items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, tenantId: payload.tenantId },
      select: {
        id: true,
        status: true,
        moq: true,
        variants: { select: { id: true } },
      },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    const groupId = payload.groupId ?? null;
    const out: { productId: string; qty: number; unitPrice: Prisma.Decimal }[] =
      [];

    for (const item of items) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new BadRequestException(
          `产品不存在或不属于本站点: ${item.productId}`,
        );
      }
      if (product.status !== 'PUBLISHED') {
        throw new BadRequestException(`产品未上架,不可下单: ${item.productId}`);
      }

      // 选变体:传了 variantId 则校验属于该产品;否则取首个变体。
      let variantId = item.variantId;
      if (variantId) {
        const ok = product.variants.some((v) => v.id === variantId);
        if (!ok) {
          throw new BadRequestException(
            `变体不存在或不属于该产品: ${variantId}`,
          );
        }
      } else {
        variantId = product.variants[0]?.id;
      }
      if (!variantId) {
        throw new BadRequestException(`产品无可下单变体: ${item.productId}`);
      }

      const resolved = await this.pricing.effectivePrice(
        payload.tenantId,
        groupId,
        variantId,
        item.qty,
      );
      // MOQ 强校验:qty 不足该组合最小起订量 → 400。
      if (item.qty < resolved.moq) {
        throw new BadRequestException(
          `数量低于起订量(MOQ=${resolved.moq}): 产品 ${item.productId}`,
        );
      }
      out.push({
        productId: item.productId,
        qty: item.qty,
        unitPrice: resolved.unitPrice,
      });
    }
    return out;
  }

  // 落库:复用 shop 的 Incoterms 计价求 total。买家自助下单仅纯货值口径(FOB 等),
  // 不接受买家自填运费/保险/税费(防自降总价),total 由 priceQuote 计算。
  private async persistQuote(
    payload: CustomerJwtPayload,
    incoterm: string,
    currency: string,
    lines: { productId: string; qty: number; unitPrice: Prisma.Decimal }[],
  ): Promise<PortalQuoteDto> {
    const result = priceQuote(
      // 非 FOB/EXW 的 incoterm 在无费率时退化为纯货值(CIF/CFR freight=0),
      // 但 DDP/CIF 需 rates,这里买家侧不传 rates → priceQuote 对未知 incoterm 抛错。
      // 为稳妥:买家侧仅按货值合计;incoterm 仅作记录,total 用纯货值。
      'FOB',
      lines.map((l) => ({ qty: l.qty, unitPrice: l.unitPrice })),
    );

    const created = await this.prisma.quote.create({
      data: {
        tenantId: payload.tenantId,
        customerId: payload.sub,
        buyerName: payload.email,
        buyerEmail: payload.email,
        incoterm,
        currency,
        status: 'PENDING',
        total: result.total,
        items: {
          create: lines.map((l) => ({
            productId: l.productId,
            qty: l.qty,
            unitPrice: l.unitPrice,
          })),
        },
      },
      include: { items: true, order: { select: { status: true } } },
    });

    // 节点 7.2:买家门户下单 → CRM 线索(内部已吞异常,不阻断下单)。
    await this.crm.captureFromQuote(payload.tenantId, created);

    const titles = await this.productTitleMap(
      payload.tenantId,
      created.items.map((i) => i.productId),
    );
    return this.toPortalQuoteDto({ ...created, productTitles: titles });
  }
}
