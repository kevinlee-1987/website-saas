import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CloudflareService } from './cloudflare.service';
import { FQDN_RE } from './domain.dto';
import type { TenantContext } from '../common/contract.types';
import { EntitlementService } from '../billing/entitlement.service';

// contracts/tenant.contract.ts DomainDto / DomainStatus 的本地形态。
type DomainStatus = 'PENDING' | 'ACTIVE' | 'ERROR';
interface DomainDto {
  id: string;
  hostname: string;
  status: DomainStatus;
  cnameTarget?: string;
  sslStatus?: string;
  createdAt: string;
}

interface DomainRow {
  id: string;
  hostname: string;
  status: DomainStatus;
  createdAt: Date;
}

@Injectable()
export class DomainService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cf: CloudflareService,
    private readonly entitlements: EntitlementService,
  ) {}

  // ROOT_DOMAIN 及其子域名不可作为自定义域名绑定(防抢占平台域)。
  private get rootDomain(): string {
    return (process.env.ROOT_DOMAIN ?? 'localhost').toLowerCase();
  }

  private normalizeHostname(raw: string): string {
    const host = raw.trim().toLowerCase();
    if (!FQDN_RE.test(host)) {
      throw new BadRequestException('hostname 不是合法 FQDN');
    }
    const root = this.rootDomain;
    if (host === root || host === `www.${root}` || host.endsWith(`.${root}`)) {
      throw new BadRequestException('不可绑定平台域名或其子域名');
    }
    return host;
  }

  // cnameTarget 始终取 CF fallback origin(客户把自有域 CNAME 指向它)。
  private toDto(row: DomainRow, sslStatus?: string): DomainDto {
    const cname = this.cf.fallbackOrigin;
    return {
      id: row.id,
      hostname: row.hostname,
      status: row.status,
      cnameTarget: cname || undefined,
      sslStatus,
      createdAt: row.createdAt.toISOString(),
    };
  }

  // CF status/ssl → DomainStatus。
  private mapStatus(cfStatus: string, sslStatus: string): DomainStatus {
    const s = cfStatus.toLowerCase();
    const ssl = sslStatus.toLowerCase();
    if (s === 'active' && ssl === 'active') return 'ACTIVE';
    if (
      s.includes('error') ||
      s === 'deleted' ||
      ssl.includes('error') ||
      ssl === 'timed_out' ||
      ssl === 'validation_timed_out'
    ) {
      return 'ERROR';
    }
    return 'PENDING';
  }

  /** Keep Site.primaryDomain aligned with a currently verified domain. */
  private async syncPrimaryDomain(tenantId: string): Promise<void> {
    const site = await this.prisma.site.findFirst({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, primaryDomain: true },
    });
    if (!site) return;

    const current = site.primaryDomain
      ? await this.prisma.domain.findFirst({
          where: {
            tenantId,
            hostname: site.primaryDomain,
            status: 'ACTIVE',
          },
          select: { hostname: true },
        })
      : null;
    if (current) return;

    const next = await this.prisma.domain.findFirst({
      where: { tenantId, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      select: { hostname: true },
    });
    await this.prisma.site.update({
      where: { id: site.id },
      data: { primaryDomain: next?.hostname ?? null },
    });
  }

  async list(ctx: TenantContext): Promise<DomainDto[]> {
    const rows = await this.prisma.domain.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, hostname: true, status: true, createdAt: true },
    });
    return rows.map((r) => this.toDto(r as DomainRow));
  }

  async create(ctx: TenantContext, rawHostname: string): Promise<DomainDto> {
    const hostname = this.normalizeHostname(rawHostname);

    // Entitlement count + hostname claim share a SERIALIZABLE transaction.
    // This prevents concurrent requests from exceeding the plan before either
    // one calls Cloudflare, while the unique hostname remains the ownership lock.
    let row: DomainRow | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        row = (await this.prisma.$transaction(async (tx) => {
          await this.entitlements.assertCanAdd(ctx.tenantId, 'customDomains', tx);
          const existing = await tx.domain.findUnique({
            where: { hostname },
            select: { id: true },
          });
          if (existing) throw new ConflictException('该域名已被绑定');
          return tx.domain.create({
            data: { tenantId: ctx.tenantId, hostname, status: 'PENDING' },
            select: { id: true, hostname: true, status: true, createdAt: true },
          });
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })) as DomainRow;
        break;
      } catch (error) {
        if (
          attempt === 0 &&
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034'
        ) {
          continue;
        }
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictException('该域名已被绑定');
        }
        throw error;
      }
    }
    if (!row) throw new ConflictException('域名权益发生并发冲突，请重试');

    // 2) 拿到归属后再向 CF 签发(createCustomHostname 不抛错,失败返回 error 态)。
    //    回写 cfHostnameId + 状态;每个 hostname 至多一行 → 至多一次 CF create。
    const cf = await this.cf.createCustomHostname(hostname);
    const status = this.mapStatus(cf.status, cf.ssl);
    const updated = await this.prisma.domain.update({
      where: { id: row.id },
      data: { cfHostnameId: cf.id || null, status },
      select: { id: true, hostname: true, status: true, createdAt: true },
    });
    await this.syncPrimaryDomain(ctx.tenantId);
    return this.toDto(updated as DomainRow, cf.ssl);
  }

  // refresh:查 CF 最新状态、更新行。domain 必须属本租户,否则 404。
  async refresh(ctx: TenantContext, id: string): Promise<DomainDto> {
    const row = await this.prisma.domain.findUnique({
      where: { id },
      select: {
        id: true,
        tenantId: true,
        hostname: true,
        cfHostnameId: true,
        status: true,
        createdAt: true,
      },
    });
    if (!row || row.tenantId !== ctx.tenantId) {
      throw new NotFoundException('域名不存在');
    }

    if (!row.cfHostnameId) {
      // 无 CF id(建时 CF 失败)→ 保持 ERROR,不回查。
      return this.toDto(row as DomainRow);
    }

    const cf = await this.cf.getCustomHostname(row.cfHostnameId);
    const status = this.mapStatus(cf.status, cf.ssl);
    const updated = await this.prisma.domain.update({
      where: { id: row.id },
      data: { status },
      select: { id: true, hostname: true, status: true, createdAt: true },
    });
    await this.syncPrimaryDomain(ctx.tenantId);
    return this.toDto(updated as DomainRow, cf.ssl);
  }

  // delete:调 CF 删 custom hostname(若有 cfHostnameId)+ 删行,属本租户校验。
  async remove(ctx: TenantContext, id: string): Promise<{ id: string; ok: true }> {
    const row = await this.prisma.domain.findUnique({
      where: { id },
      select: { id: true, tenantId: true, cfHostnameId: true },
    });
    if (!row || row.tenantId !== ctx.tenantId) {
      throw new NotFoundException('域名不存在');
    }
    if (row.cfHostnameId) {
      await this.cf.deleteCustomHostname(row.cfHostnameId);
    }
    await this.prisma.domain.delete({ where: { id: row.id } });
    await this.syncPrimaryDomain(ctx.tenantId);
    return { id: row.id, ok: true as const };
  }
}
