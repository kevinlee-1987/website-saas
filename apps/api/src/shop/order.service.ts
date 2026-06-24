import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../notifications/email.service';
import type { TenantContext } from '../common/contract.types';
import { UpdateOrderDto } from './dto';
import type { OrderDto, OrderStatus } from './shop.types';
import { toOrderDto } from './shop.mappers';

// 订单状态合法跃迁(线性,不可回退)。
const ORDER_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['SUBMITTED'],
  SUBMITTED: ['CONFIRMED'],
  CONFIRMED: ['SHIPPED'],
  SHIPPED: ['COMPLETED'],
  COMPLETED: [],
};

// Order 子域:订单列表/详情/状态机推进 + 状态变更通知买家。
@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
  ) {}

  async listOrders(ctx: TenantContext): Promise<OrderDto[]> {
    const orders = await this.prisma.order.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return orders.map((o) => toOrderDto(o));
  }

  async getOrder(ctx: TenantContext, id: string): Promise<OrderDto> {
    const order = await this.prisma.order.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!order) throw new NotFoundException('订单不存在');
    return toOrderDto(order);
  }

  async updateOrder(
    ctx: TenantContext,
    id: string,
    dto: UpdateOrderDto,
  ): Promise<OrderDto> {
    const order = await this.prisma.order.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true, status: true },
    });
    if (!order) throw new NotFoundException('订单不存在');

    const from = order.status;
    const to = dto.status;
    if (from !== to) {
      const allowed = ORDER_TRANSITIONS[from] ?? [];
      if (!allowed.includes(to)) {
        throw new ConflictException(`非法状态跃迁: ${from} -> ${to}`);
      }
    }

    const updated = await this.prisma.order.update({
      where: { id },
      data: { status: to as OrderStatus as any },
    });

    // 副作用(可选):状态变更时通知买家(有 buyerEmail 才发,fire-and-forget)。
    if (from !== to) {
      this.notifyOrderStatus(updated.id, updated.quoteId, to).catch((e) =>
        this.logger.warn(`订单状态通知失败 (order=${updated.id}): ${String(e)}`),
      );
    }

    return toOrderDto(updated);
  }

  private async notifyOrderStatus(
    orderId: string,
    quoteId: string,
    status: string,
  ): Promise<void> {
    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      select: { buyerEmail: true },
    });
    if (!quote?.buyerEmail) return;
    await this.email.sendOrderStatus(quote.buyerEmail, { orderId, status });
  }
}
