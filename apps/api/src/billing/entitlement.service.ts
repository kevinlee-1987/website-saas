import { ConflictException, HttpException, Injectable } from '@nestjs/common';
import { Prisma, type Subscription } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  EntitlementSnapshot,
  SubscriptionUsage,
} from '../common/contract.types';

export type NumericEntitlement =
  | 'members'
  | 'customDomains'
  | 'products'
  | 'pages'
  | 'forms';

type DbClient = PrismaService | Prisma.TransactionClient;

@Injectable()
export class EntitlementService {
  constructor(private readonly prisma: PrismaService) {}

  async assertCanAdd(
    tenantId: string,
    key: NumericEntitlement,
    db: DbClient = this.prisma,
  ): Promise<void> {
    const subscription = await db.subscription.findUnique({ where: { tenantId } });
    if (!subscription || !this.isWriteActive(subscription)) {
      throw new HttpException(
        {
          statusCode: 402,
          code: 'SUBSCRIPTION_INACTIVE',
          message: '订阅当前不可用，请续费或联系平台恢复',
        },
        402,
      );
    }

    const entitlements = subscription.entitlements as unknown as EntitlementSnapshot;
    const limit = entitlements[key];
    if (!Number.isInteger(limit)) {
      throw new HttpException(
        {
          statusCode: 402,
          code: 'ENTITLEMENT_MISSING',
          message: `订阅缺少 ${key} 权益`,
        },
        402,
      );
    }
    if (limit < 0) return;

    const usage = await this.countOne(db, tenantId, key);
    if (usage >= limit) {
      throw new HttpException(
        {
          statusCode: 402,
          code: 'ENTITLEMENT_LIMIT',
          entitlement: key,
          limit,
          usage,
          message: `${key} 已达到当前套餐上限`,
        },
        402,
      );
    }
  }

  async assertFeature(
    tenantId: string,
    key: 'publicAi',
    db: DbClient = this.prisma,
  ): Promise<void> {
    const subscription = await db.subscription.findUnique({ where: { tenantId } });
    if (!subscription || !this.isWriteActive(subscription)) {
      throw new HttpException(
        {
          statusCode: 402,
          code: 'SUBSCRIPTION_INACTIVE',
          message: '订阅当前不可用，请续费或联系平台恢复',
        },
        402,
      );
    }
    const entitlements = subscription.entitlements as unknown as EntitlementSnapshot;
    if (entitlements[key] !== true) {
      throw new HttpException(
        {
          statusCode: 402,
          code: 'ENTITLEMENT_DISABLED',
          entitlement: key,
          message: `${key} 未包含在当前套餐中`,
        },
        402,
      );
    }
  }

  async withCreatePermit<T>(
    tenantId: string,
    key: NumericEntitlement,
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          await this.assertCanAdd(tenantId, key, tx);
          return operation(tx);
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        if (
          attempt === 0 &&
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034'
        ) {
          continue;
        }
        throw error;
      }
    }
    throw new ConflictException(`${key} 权益发生并发冲突，请重试`);
  }

  async usage(tenantId: string, db: DbClient = this.prisma): Promise<SubscriptionUsage> {
    const [members, customDomains, products, pages, forms] = await Promise.all([
      db.membership.count({ where: { tenantId } }),
      db.domain.count({ where: { tenantId } }),
      db.product.count({ where: { tenantId, deletedAt: null } }),
      db.page.count({ where: { tenantId } }),
      db.form.count({ where: { tenantId } }),
    ]);
    return { members, customDomains, products, pages, forms };
  }

  async usageMany(tenantIds: string[]): Promise<Map<string, SubscriptionUsage>> {
    const result = new Map(
      tenantIds.map((tenantId) => [tenantId, {
        members: 0, customDomains: 0, products: 0, pages: 0, forms: 0,
      } satisfies SubscriptionUsage]),
    );
    if (tenantIds.length === 0) return result;

    const [members, customDomains, products, pages, forms] = await Promise.all([
      this.prisma.membership.groupBy({
        by: ['tenantId'], where: { tenantId: { in: tenantIds } }, _count: { _all: true },
      }),
      this.prisma.domain.groupBy({
        by: ['tenantId'], where: { tenantId: { in: tenantIds } }, _count: { _all: true },
      }),
      this.prisma.product.groupBy({
        by: ['tenantId'], where: { tenantId: { in: tenantIds }, deletedAt: null }, _count: { _all: true },
      }),
      this.prisma.page.groupBy({
        by: ['tenantId'], where: { tenantId: { in: tenantIds } }, _count: { _all: true },
      }),
      this.prisma.form.groupBy({
        by: ['tenantId'], where: { tenantId: { in: tenantIds } }, _count: { _all: true },
      }),
    ]);

    for (const row of members) result.get(row.tenantId)!.members = row._count._all;
    for (const row of customDomains) result.get(row.tenantId)!.customDomains = row._count._all;
    for (const row of products) result.get(row.tenantId)!.products = row._count._all;
    for (const row of pages) result.get(row.tenantId)!.pages = row._count._all;
    for (const row of forms) result.get(row.tenantId)!.forms = row._count._all;
    return result;
  }

  private countOne(db: DbClient, tenantId: string, key: NumericEntitlement) {
    if (key === 'members') return db.membership.count({ where: { tenantId } });
    if (key === 'customDomains') return db.domain.count({ where: { tenantId } });
    if (key === 'products') return db.product.count({ where: { tenantId, deletedAt: null } });
    if (key === 'pages') return db.page.count({ where: { tenantId } });
    return db.form.count({ where: { tenantId } });
  }

  private isWriteActive(subscription: Subscription): boolean {
    const now = Date.now();
    if (subscription.status === 'TRIALING') {
      return !!subscription.trialEndsAt && subscription.trialEndsAt.getTime() > now;
    }
    if (subscription.status === 'PAST_DUE') {
      return !!subscription.graceEndsAt && subscription.graceEndsAt.getTime() > now;
    }
    if (subscription.status !== 'ACTIVE') return false;
    return !subscription.currentPeriodEnd || subscription.currentPeriodEnd.getTime() > now;
  }
}
