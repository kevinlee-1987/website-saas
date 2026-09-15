import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  EntitlementSnapshot,
  SubscriptionDto,
  SubscriptionStatus,
  TenantPlan,
  ManualBillingInput,
  ManualBillingRecord,
} from '../common/contract.types';
import type { UpdateSubscriptionDto } from './dto';
import { EntitlementService } from './entitlement.service';
import { entitlementSnapshot, isTenantPlan, PLAN_CATALOG } from './plans';
import { validateManualBilling, assertRefundLimit, normalizeManualBilling } from './manual-billing';

const STATUS_TRANSITIONS: Record<SubscriptionStatus, SubscriptionStatus[]> = {
  TRIALING: ['ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELED', 'EXPIRED'],
  ACTIVE: ['PAST_DUE', 'SUSPENDED', 'CANCELED', 'EXPIRED'],
  PAST_DUE: ['ACTIVE', 'SUSPENDED', 'CANCELED', 'EXPIRED'],
  SUSPENDED: ['ACTIVE', 'CANCELED'],
  CANCELED: ['ACTIVE'],
  EXPIRED: ['ACTIVE'],
};

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
  ) {}

  catalog() {
    return Object.values(PLAN_CATALOG).map((plan) => ({
      ...plan,
      entitlements: { ...plan.entitlements },
    }));
  }

  initialSubscription(planValue?: string) {
    const plan: TenantPlan = planValue && isTenantPlan(planValue) ? planValue : 'free';
    return {
      planKey: plan,
      status: 'TRIALING' as const,
      entitlements: entitlementSnapshot(plan) as unknown as Prisma.InputJsonValue,
      trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    };
  }

  async get(tenantId: string): Promise<SubscriptionDto> {
    const subscription = await this.prisma.subscription.findUnique({ where: { tenantId } });
    if (!subscription) throw new NotFoundException('订阅不存在');
    return this.toDto(subscription);
  }

  async list() {
    const rows = await this.prisma.subscription.findMany({
      orderBy: { updatedAt: 'desc' },
      include: { tenant: { select: { id: true, slug: true, name: true } } },
    });
    const usageByTenant = await this.entitlements.usageMany(rows.map((row) => row.tenantId));
    return Promise.all(rows.map(async (row) => ({
      ...(await this.toDto(row, usageByTenant.get(row.tenantId))),
      tenant: row.tenant,
    })));
  }

  async update(
    tenantId: string,
    dto: UpdateSubscriptionDto,
    actorId: string,
  ): Promise<SubscriptionDto> {
    if (!dto.planKey && !dto.status && !dto.manual && dto.cancelAtPeriodEnd === undefined) {
      throw new BadRequestException('planKey 与 status 至少提供一个');
    }
    dto = { ...dto, ...(dto.manual && { manual: normalizeManualBilling(dto.manual) }) };
    const nextStatus = dto.manual?.action === 'RECEIPT' ? 'ACTIVE'
      : dto.manual?.action === 'CANCEL' && !dto.cancelAtPeriodEnd ? 'CANCELED' : dto.status;
    const fingerprint = JSON.stringify({
      tenantId,
      planKey: dto.planKey ?? null,
      status: nextStatus ?? null,
      manual: dto.manual ?? null,
      cancelAtPeriodEnd: dto.cancelAtPeriodEnd ?? null,
    });

    for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const subscription = await this.prisma.$transaction(async (tx) => {
        const tenant = await tx.tenant.findUnique({ where: { id: tenantId }, select: { id: true } });
        if (!tenant) throw new NotFoundException('Workspace 不存在');
        const current = await tx.subscription.findUnique({ where: { tenantId } });
        if (!current) throw new NotFoundException('订阅不存在');

        const replay = await tx.subscriptionEvent.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
        });
        if (replay) {
          if (replay.subscriptionId !== current.id || replay.requestFingerprint !== fingerprint) {
            throw new ConflictException('幂等键已用于不同的订阅变更');
          }
          return current;
        }

        if (dto.manual) validateManualBilling(dto.manual);
        if (dto.manual?.action === 'RECEIPT' && ((dto.status && dto.status !== 'ACTIVE') || dto.cancelAtPeriodEnd)) {
          throw new BadRequestException('确认收款开通时状态必须为 ACTIVE，且不能同时取消');
        }
        if (dto.manual?.action === 'CANCEL' && dto.status && dto.status !== (dto.cancelAtPeriodEnd ? current.status : 'CANCELED')) {
          throw new BadRequestException('取消方式与订阅状态冲突');
        }
        if (dto.cancelAtPeriodEnd && (!current.currentPeriodEnd || current.currentPeriodEnd.getTime() <= Date.now() ||
          !['ACTIVE', 'PAST_DUE'].includes(current.status) || (nextStatus && nextStatus !== current.status))) {
          throw new BadRequestException('只有具有未来到期日的有效订阅可以选择到期取消');
        }
        if (dto.manual) {
          const records = await tx.subscriptionEvent.findMany({
            where: { subscriptionId: current.id, type: { in: ['MANUAL_RECEIPT', 'MANUAL_REFUND', 'MANUAL_CANCEL'] } },
          });
          if (dto.manual.reference) {
            // A single external transfer cannot activate two tenants. Serializable
            // isolation also protects this predicate from concurrent inserts.
            const duplicate = await tx.subscriptionEvent.findFirst({ where: {
              type: `MANUAL_${dto.manual.action}`,
              AND: [
                { metadata: { path: ['reference'], equals: dto.manual.reference } },
                { metadata: { path: ['currency'], equals: dto.manual.currency! } },
              ],
            } });
            if (duplicate) throw new ConflictException('此外部流水号已登记，请检查现有记录');
          }
          if (dto.manual.action === 'REFUND') {
            const receipt = records.find((row) => row.id === dto.manual!.receiptId)?.metadata as unknown as ManualBillingInput | undefined;
            const refunds = records.map((row) => row.metadata as unknown as ManualBillingInput)
              .filter((row) => row?.action === 'REFUND' && row.receiptId === dto.manual!.receiptId);
            assertRefundLimit(receipt, refunds, dto.manual);
          }
        }

        if (
          nextStatus &&
          nextStatus !== current.status &&
          !STATUS_TRANSITIONS[current.status].includes(nextStatus)
        ) {
          throw new ConflictException(
            `订阅状态不能从 ${current.status} 变更为 ${nextStatus}`,
          );
        }

        const lifecycleData = this.lifecycleData(current.status, nextStatus);

        const updated = await tx.subscription.update({
          where: { id: current.id },
          data: {
            ...(dto.planKey && {
              planKey: dto.planKey,
              entitlements: entitlementSnapshot(dto.planKey) as unknown as Prisma.InputJsonValue,
            }),
            ...(nextStatus && { status: nextStatus }),
            ...lifecycleData,
            ...(dto.cancelAtPeriodEnd !== undefined && { cancelAtPeriodEnd: dto.cancelAtPeriodEnd }),
            ...(dto.manual?.action === 'RECEIPT' && {
              currentPeriodStart: new Date(dto.manual.periodStart!),
              currentPeriodEnd: new Date(dto.manual.periodEnd!),
              cancelAtPeriodEnd: false,
              graceEndsAt: null,
            }),
            version: { increment: 1 },
          },
        });
        if (dto.planKey) {
          await tx.tenant.update({ where: { id: tenantId }, data: { plan: dto.planKey } });
        }
        await tx.subscriptionEvent.create({
          data: {
            subscriptionId: updated.id,
            idempotencyKey: dto.idempotencyKey,
            type: dto.manual ? `MANUAL_${dto.manual.action}` : 'PLATFORM_UPDATE',
            ...(dto.manual && { metadata: dto.manual as unknown as Prisma.InputJsonValue }),
            requestFingerprint: fingerprint,
            actorId,
            resultVersion: updated.version,
          },
        });
        return updated;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return this.toDto(subscription);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        if (attempt < 2) continue;
        throw new ConflictException('账务记录发生并发更新，请用相同幂等键重试');
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const replay = await this.prisma.subscriptionEvent.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
        });
        if (replay?.requestFingerprint === fingerprint) return this.get(tenantId);
        throw new ConflictException('幂等键已用于不同的订阅变更');
      }
      throw error;
    }
    }
    throw new ConflictException('账务更新未完成，请用相同幂等键重试');
  }

  async syncLegacyPlan(tenantId: string, plan: TenantPlan): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.tenant.update({ where: { id: tenantId }, data: { plan } }),
      this.prisma.subscription.update({
        where: { tenantId },
        data: {
          planKey: plan,
          entitlements: entitlementSnapshot(plan) as unknown as Prisma.InputJsonValue,
          version: { increment: 1 },
        },
      }),
    ]);
  }

  private lifecycleData(
    current: SubscriptionStatus,
    next?: SubscriptionStatus,
  ): Prisma.SubscriptionUpdateInput {
    if (!next || next === current) return {};
    if (next === 'TRIALING') {
      return { trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) };
    }
    if (next === 'PAST_DUE') {
      return { graceEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) };
    }
    if (next === 'ACTIVE') {
      return { graceEndsAt: null };
    }
    return { graceEndsAt: null };
  }

  private async toDto(subscription: {
    id: string;
    tenantId: string;
    planKey: string;
    status: SubscriptionStatus;
    entitlements: Prisma.JsonValue;
    trialEndsAt: Date | null;
    currentPeriodStart: Date;
    currentPeriodEnd: Date | null;
    graceEndsAt: Date | null;
    cancelAtPeriodEnd: boolean;
    version: number;
    updatedAt: Date;
  }, usageOverride?: SubscriptionDto['usage']): Promise<SubscriptionDto> {
    if (!isTenantPlan(subscription.planKey)) {
      throw new ConflictException('订阅套餐无效');
    }
    const entitlements = subscription.entitlements as unknown as EntitlementSnapshot;
    const usage = usageOverride ?? await this.entitlements.usage(subscription.tenantId);
    const events = await this.prisma.subscriptionEvent.findMany({
      where: { subscriptionId: subscription.id, type: { in: ['MANUAL_RECEIPT', 'MANUAL_REFUND', 'MANUAL_CANCEL'] } },
      orderBy: { createdAt: 'desc' }, take: 100,
    });
    const manualRecords: ManualBillingRecord[] = events.map((event) => ({
      ...(event.metadata as unknown as ManualBillingInput), id: event.id,
      actorId: event.actorId ?? '', createdAt: event.createdAt.toISOString(),
    }));
    const overLimit = Object.entries(usage)
      .filter(([key, value]) => {
        const limit = entitlements[key as keyof typeof usage];
        return typeof limit === 'number' && limit >= 0 && value > limit;
      })
      .map(([key]) => key);
    return {
      id: subscription.id,
      tenantId: subscription.tenantId,
      planKey: subscription.planKey,
      status: subscription.status,
      entitlements,
      usage,
      overLimit,
      trialEndsAt: subscription.trialEndsAt?.toISOString(),
      currentPeriodStart: subscription.currentPeriodStart.toISOString(),
      currentPeriodEnd: subscription.currentPeriodEnd?.toISOString(),
      graceEndsAt: subscription.graceEndsAt?.toISOString(),
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      version: subscription.version,
      updatedAt: subscription.updatedAt.toISOString(),
      manualRecords,
    };
  }
}
