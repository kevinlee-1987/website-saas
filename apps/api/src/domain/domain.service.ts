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

    // hostname 全局唯一(一域名只能绑一个租户)。
    const existing = await this.prisma.domain.findUnique({
      where: { hostname },
      select: { id: true },
    });
    if (existing) throw new ConflictException('该域名已被绑定');

    // 1) 先占 DB 唯一约束(claim ownership):并发下只有一方建行成功,失败方在
    //    P2002→409 时就被挡下,**在调用 CF 之前**——杜绝 TOCTOU 下 CF 侧产生
    //    "已创建但本地无记录、永不回收" 的孤儿 custom hostname。
    let row: DomainRow;
    try {
      row = (await this.prisma.domain.create({
        data: { tenantId: ctx.tenantId, hostname, status: 'PENDING' },
        select: { id: true, hostname: true, status: true, createdAt: true },
      })) as DomainRow;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('该域名已被绑定');
      }
      throw e;
    }

    // 2) 拿到归属后再向 CF 签发(createCustomHostname 不抛错,失败返回 error 态)。
    //    回写 cfHostnameId + 状态;每个 hostname 至多一行 → 至多一次 CF create。
    const cf = await this.cf.createCustomHostname(hostname);
    const status = this.mapStatus(cf.status, cf.ssl);
    const updated = await this.prisma.domain.update({
      where: { id: row.id },
      data: { cfHostnameId: cf.id || null, status },
      select: { id: true, hostname: true, status: true, createdAt: true },
    });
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
    return { id: row.id, ok: true as const };
  }
}
