import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AppRequest } from '../common/request.types';

// 审计日志保留期(月)。默认 24:够覆盖典型的安全取证与合规追溯窗口,
// 又不至于让表无限增长、也不至于把个人数据留到没有正当理由的时候。
//
// **这是个需要法务确认的数字**,所以做成可配 —— 但绝不做成"不清理":
// 此前审计事件从不删除,实际保留期是"永久",而隐私政策里对此只字未提。
// 用户行使删除权后审计事件仍被保留(这本身属合法利益例外,是有意设计),
// 但不告诉他保留多久就说不过去了。
const RETENTION_MONTHS = Math.max(
  1,
  Number.parseInt(process.env.AUDIT_RETENTION_MONTHS ?? '24', 10) || 24,
);

export const AUDIT_RETENTION_MONTHS = RETENTION_MONTHS;

// 保留期起点。抽成纯函数是为了能单测 —— 这类"到期才发生"的逻辑
// 写错一个月份要等很久才暴露,而暴露方式是"审计日志没了"或"表撑爆了"。
export function auditCutoff(now: Date, months: number): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  return cutoff;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  // 按**时间**整段过期,绝不按条件挑着删 ——
  // 审计日志"只追加、不可改删"的前提说的是不能篡改或选择性抹掉某几条,
  // 到期整体清理与它不冲突;但如果允许按 actor/path 删,那前提就没了。
  async purgeExpired(now: Date = new Date()): Promise<number> {
    const res = await this.prisma.auditEvent.deleteMany({
      where: { createdAt: { lt: auditCutoff(now, RETENTION_MONTHS) } },
    });
    return res.count;
  }

  record(request: AppRequest, statusCode: number) {
    const actor = request.authPayload;
    if (!actor) return Promise.resolve();
    const rawPath = request.originalUrl || request.url;
    return this.prisma.auditEvent.create({
      data: {
        tenantId: request.tenant?.tenantId,
        resellerId: request.reseller?.resellerId,
        actorType: actor.type,
        actorId: actor.sub,
        actorEmail: actor.email,
        method: request.method.toUpperCase(),
        path: rawPath.split('?')[0]!.slice(0, 500),
        statusCode,
        requestId: request.id,
        ip: request.ip?.slice(0, 64),
      },
    }).then(() => undefined);
  }

  async listTenant(tenantId: string) {
    return {
      items: await this.prisma.auditEvent.findMany({
        where: { tenantId }, orderBy: { createdAt: 'desc' }, take: 100,
      }),
    };
  }

  async listReseller(resellerId: string) {
    return {
      items: await this.prisma.auditEvent.findMany({
        where: { resellerId }, orderBy: { createdAt: 'desc' }, take: 100,
      }),
    };
  }

  async listPlatform() {
    return {
      items: await this.prisma.auditEvent.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }),
    };
  }
}
