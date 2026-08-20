import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AppRequest } from '../common/request.types';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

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
