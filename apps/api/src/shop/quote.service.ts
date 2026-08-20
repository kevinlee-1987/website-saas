import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../notifications/email.service';
import type { TenantContext } from '../common/contract.types';
import type { ResolvedTenant } from '../common/request.types';
import { CreateQuoteDto, QuotePricingDto } from './dto';
import { priceQuote } from './pricing';
import type { OrderDto, QuoteDto } from './shop.types';
import { isUniqueViolation, toOrderDto, toQuoteDto } from './shop.mappers';
import { CrmService } from '../crm/crm.service';

const Decimal = Prisma.Decimal;

// Quote 子域:前台询价提交 → 后台出报价 → 转订单。
@Injectable()
export class QuoteService {
  private readonly logger = new Logger(QuoteService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly crm: CrmService,
  ) {}

  // 公开提交:tenant 作用域来自中间件解析的 resolvedTenant,绝不信任 body。
  async createQuote(
    resolved: ResolvedTenant,
    dto: CreateQuoteDto,
  ): Promise<QuoteDto> {
    const productIds = [...new Set(dto.items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, tenantId: resolved.tenantId },
      select: { id: true, status: true },
    });
    const found = new Map(products.map((p) => [p.id, p]));
    for (const id of productIds) {
      const p = found.get(id);
      if (!p) throw new BadRequestException(`产品不存在或不属于本站点: ${id}`);
      if (p.status !== 'PUBLISHED') {
        throw new BadRequestException(`产品未上架,不可询价: ${id}`);
      }
    }

    const created = await this.prisma.quote.create({
      data: {
        tenantId: resolved.tenantId,
        buyerName: dto.buyerName,
        buyerEmail: dto.buyerEmail,
        incoterm: dto.incoterm,
        currency: dto.currency ?? 'USD',
        status: 'PENDING',
        items: {
          create: dto.items.map((i) => ({
            productId: i.productId,
            qty: i.qty,
            unitPrice: new Decimal(0), // 待后台出报价
          })),
        },
      },
      include: { items: true },
    });

    // 节点 7.2:公开询价 → CRM 线索(内部已吞异常,不阻断询价提交)。
    await this.crm.captureFromQuote(resolved.tenantId, created);

    // 副作用:通知租户 OWNER 收到新询价(fire-and-forget,失败不影响业务返回)。
    this.notifyQuoteToOwners(resolved.tenantId, created).catch((e) =>
      this.logger.warn(`询价通知失败 (quote=${created.id}): ${String(e)}`),
    );

    return toQuoteDto(created);
  }

  private async notifyQuoteToOwners(
    tenantId: string,
    quote: { id: string; buyerName: string; buyerEmail: string },
  ): Promise<void> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        memberships: {
          where: { role: 'OWNER' },
          select: { user: { select: { email: true } } },
        },
      },
    });
    if (!tenant) return;
    for (const m of tenant.memberships) {
      await this.email.sendQuoteNotification(m.user.email, {
        buyerName: quote.buyerName,
        buyerEmail: quote.buyerEmail,
        tenantName: tenant.name,
        quoteId: quote.id,
      });
    }
  }

  async listQuotes(ctx: TenantContext): Promise<QuoteDto[]> {
    const quotes = await this.prisma.quote.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'desc' },
      include: { items: true },
    });
    return quotes.map((q) => toQuoteDto(q));
  }

  // 出报价:填各产品单价 + Incoterm 费用项,计价引擎算 total,状态 PENDING -> QUOTED。
  async priceQuote(
    ctx: TenantContext,
    id: string,
    dto: QuotePricingDto,
  ): Promise<QuoteDto> {
    const quote = await this.prisma.quote.findFirst({
      where: { id, tenantId: ctx.tenantId },
      include: { items: true },
    });
    if (!quote) throw new NotFoundException('询价单不存在');

    if (quote.status !== 'PENDING' && quote.status !== 'QUOTED') {
      throw new ConflictException(
        `当前状态 ${quote.status} 不可出报价(仅 PENDING/QUOTED)`,
      );
    }

    const priceMap = new Map(dto.items.map((i) => [i.productId, i.unitPrice]));
    for (const item of quote.items) {
      if (!priceMap.has(item.productId)) {
        throw new BadRequestException(`缺少产品单价: ${item.productId}`);
      }
    }

    const lines = quote.items.map((item) => ({
      qty: item.qty,
      unitPrice: priceMap.get(item.productId)!,
    }));

    let result;
    try {
      result = priceQuote(quote.incoterm, lines, {
        freight: dto.freight,
        insuranceRate: dto.insuranceRate,
        dutyRate: dto.dutyRate,
        taxRate: dto.taxRate,
      });
    } catch (e) {
      // P2-2:不把内部异常 message 透传给客户端,仅服务端记录。
      this.logger.warn(`priceQuote 计价失败 (quote=${id}): ${String(e)}`);
      throw new BadRequestException('计价失败:请检查单价与 Incoterm 费用项');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const item of quote.items) {
        await tx.quoteItem.update({
          where: { id: item.id },
          data: { unitPrice: new Decimal(priceMap.get(item.productId)!) },
        });
      }
      await tx.quote.update({
        where: { id },
        data: { total: result.total, status: 'QUOTED' },
      });
      return tx.quote.findUniqueOrThrow({
        where: { id },
        include: { items: true },
      });
    });

    // 节点 7.2:出报价推进对应线索到 QUOTED(仅阶段变化时写流水)。
    await this.crm.syncStageFromQuote(ctx.tenantId, id, 'QUOTED', ctx.userId);

    return toQuoteDto(updated);
  }

  // 转订单:仅 QUOTED/ACCEPTED 可转,且一个 quote 只能转一次(Order.quoteId @unique)。
  async quoteToOrder(ctx: TenantContext, id: string): Promise<OrderDto> {
    const quote = await this.prisma.quote.findFirst({
      where: { id, tenantId: ctx.tenantId },
      include: { order: true },
    });
    if (!quote) throw new NotFoundException('询价单不存在');

    if (quote.status !== 'QUOTED' && quote.status !== 'ACCEPTED') {
      throw new ConflictException(
        `当前状态 ${quote.status} 不可转订单(仅 QUOTED/ACCEPTED)`,
      );
    }
    if (quote.order) {
      throw new ConflictException('该询价单已转过订单');
    }
    if (quote.total === null) {
      throw new BadRequestException('询价单尚无报价金额,无法转订单');
    }

    try {
      const order = await this.prisma.$transaction(async (tx) => {
        const created = await tx.order.create({
          data: {
            tenantId: ctx.tenantId,
            quoteId: quote.id,
            status: 'DRAFT',
            total: quote.total!,
          },
        });
        if (quote.status === 'QUOTED') {
          await tx.quote.update({
            where: { id: quote.id },
            data: { status: 'ACCEPTED' },
          });
        }
        return created;
      });
      // 节点 7.2:转订单 = 赢单,推进线索到 WON。
      await this.crm.syncStageFromQuote(ctx.tenantId, quote.id, 'ACCEPTED', ctx.userId);

      return toOrderDto(order);
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('该询价单已转过订单');
      }
      throw e;
    }
  }
}
