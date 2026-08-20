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
} from '../common/contract.types';
import type { UpdateSubscriptionDto } from './dto';
import { EntitlementService } from './entitlement.service';
import { entitlementSnapshot, isTenantPlan, PLAN_CATALOG } from './plans';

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
    if (!dto.planKey && !dto.status) {
      throw new BadRequestException('planKey 与 status 至少提供一个');
    }
    const fingerprint = JSON.stringify({
      tenantId,
      planKey: dto.planKey ?? null,
      status: dto.status ?? null,
    });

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

        if (
          dto.status &&
          dto.status !== current.status &&
          !STATUS_TRANSITIONS[current.status].includes(dto.status)
        ) {
          throw new ConflictException(
            `订阅状态不能从 ${current.status} 变更为 ${dto.status}`,
          );
        }

        const lifecycleData = this.lifecycleData(current.status, dto.status);

        const updated = await tx.subscription.update({
          where: { id: current.id },
          data: {
            ...(dto.planKey && {
              planKey: dto.planKey,
              entitlements: entitlementSnapshot(dto.planKey) as unknown as Prisma.InputJsonValue,
            }),
            ...(dto.status && { status: dto.status }),
            ...lifecycleData,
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
            type: 'PLATFORM_UPDATE',
            requestFingerprint: fingerprint,
            actorId,
            resultVersion: updated.version,
          },
        });
        return updated;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return this.toDto(subscription);
    } catch (error) {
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
    };
  }
}
