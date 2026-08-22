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
import { isApexHost, wwwVariant } from '../common/domain-name';

// 直接用契约,不再手抄本地形态 —— 抄一份的代价是契约加了字段/状态时它不会跟着变,
// 类型检查只在"用了新值的地方"报错,不会提示"这里有份副本忘了改"。
// (与 content-revision 里那处同样的问题,一并收敛。)
import type {
  DomainDto,
  DomainStatus,
  DomainDnsRecordDto,
} from '../../../../contracts/dist/tenant.contract';

interface DomainRow {
  id: string;
  hostname: string;
  status: DomainStatus;
  createdAt: Date;
  verificationRecords?: unknown;
  sslStatus?: string | null;
}

// 查询列:多处要用同一份,散着写迟早漏字段(漏了就是 DTO 里静默少一块)。
const DOMAIN_SELECT = {
  id: true,
  hostname: true,
  status: true,
  createdAt: true,
  verificationRecords: true,
  sslStatus: true,
} as const;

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
    const ssl = sslStatus ?? row.sslStatus ?? undefined;
    const certReady = row.status === 'READY' || row.status === 'ACTIVE';
    const apex = isApexHost(row.hostname);
    return {
      id: row.id,
      hostname: row.hostname,
      status: row.status,
      cnameTarget: cname || undefined,
      sslStatus: ssl,
      certReady,
      records: this.records(row, cname),
      isApex: apex,
      wwwAlternative: apex ? wwwVariant(row.hostname) : undefined,
      createdAt: row.createdAt.toISOString(),
    };
  }

  // 当前这一步该让客户去加哪些记录。
  //
  // **分两步下发是这套流程的全部意义所在**:
  // 证书没签好之前只给 TXT(加了不影响任何现有解析,老网站照常跑);
  // 证书好了才给 CNAME(这一条才会真正切走流量)。
  // 一次把两条都甩给客户,他多半会一起加上 —— 那就退化成了会中断的老流程。
  private records(row: DomainRow, cname: string): DomainDnsRecordDto[] {
    const stored = (row.verificationRecords ?? null) as
      | { ownership?: { name: string; value: string }; cert?: { name: string; value: string } }
      | null;

    if (row.status === 'ACTIVE') return [];

    if (row.status === 'READY') {
      if (!cname) return [];
      // 根域不能用普通 CNAME。文案必须说清这一点并给出出路,
      // 否则客户会拿着一条 DNS 面板直接拒绝的记录,卡在那里不知道发生了什么。
      const apexHint =
        '证书已经准备好了。注意:根域名不能用普通 CNAME —— ' +
        '如果你的域名服务商支持「CNAME 展平」「ALIAS」或「ANAME」,按这条添加即可;' +
        `如果面板不让加,改用 ${wwwVariant(row.hostname)} 绑定(我们会另外指引)。` +
        '加上之后网站就切到新站点,之前的网站会停止显示。';
      return [
        {
          purpose: 'ROUTING',
          type: 'CNAME',
          name: row.hostname,
          value: cname,
          hint: isApexHost(row.hostname)
            ? apexHint
            : '证书已经准备好了。加上这条,网站就切到新站点——之前的网站会停止显示。',
        },
      ];
    }

    const out: DomainDnsRecordDto[] = [];
    if (stored?.ownership) {
      out.push({
        purpose: 'OWNERSHIP',
        type: 'TXT',
        name: stored.ownership.name,
        value: stored.ownership.value,
        hint: '证明这个域名是你的。加这条不会影响你现在的网站和邮箱。',
      });
    }
    if (stored?.cert) {
      out.push({
        purpose: 'CERT',
        type: 'TXT',
        name: stored.cert.name,
        value: stored.cert.value,
        hint: '用来申请 HTTPS 证书。同样不影响现有网站和邮箱。',
      });
    }
    return out;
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
    // 证书签好了但 hostname 还没 active = TXT 验证已过、CNAME 还没指过来。
    // 这正是"可以安全切换"的时刻,必须单独成一态 ——
    // 混在 PENDING 里的话,客户无从知道什么时候切 CNAME 才不会中断。
    if (ssl === 'active') return 'READY';
    return 'PENDING';
  }

  // CF 回传的验证记录 → 落库结构。取不到不算错误:
  // validation_records 在创建后不一定立刻有值,轮询时会再来一次。
  private toStoredRecords(cf: {
    ownership?: { name: string; value: string };
    certValidation?: { name: string; value: string };
  }): Prisma.InputJsonValue | undefined {
    if (!cf.ownership && !cf.certValidation) return undefined;
    return {
      ...(cf.ownership ? { ownership: cf.ownership } : {}),
      ...(cf.certValidation ? { cert: cf.certValidation } : {}),
    } as Prisma.InputJsonValue;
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
      // 必须带上 verificationRecords —— 漏了的话列表里每个域名的"该加哪条记录"
      // 都会静默变成空数组,而接入流程全靠这份记录。
      select: DOMAIN_SELECT,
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
    const stored = this.toStoredRecords(cf);
    const updated = await this.prisma.domain.update({
      where: { id: row.id },
      data: {
        cfHostnameId: cf.id || null,
        status,
        sslStatus: cf.ssl,
        ...(stored ? { verificationRecords: stored } : {}),
      },
      select: DOMAIN_SELECT,
    });
    await this.syncPrimaryDomain(ctx.tenantId);
    return this.toDto(updated as DomainRow, cf.ssl);
  }

  // refresh:查 CF 最新状态、更新行。domain 必须属本租户,否则 404。
  async refresh(ctx: TenantContext, id: string): Promise<DomainDto> {
    const row = await this.prisma.domain.findUnique({
      where: { id },
      select: { ...DOMAIN_SELECT, tenantId: true, cfHostnameId: true },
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
    const stored = this.toStoredRecords(cf);
    const updated = await this.prisma.domain.update({
      where: { id: row.id },
      data: {
        status,
        sslStatus: cf.ssl,
        // 只在拿到值时覆盖 —— CF 偶尔不回传这些字段,
        // 直接写会把已经给过客户的记录抹成空。
        ...(stored ? { verificationRecords: stored } : {}),
      },
      select: DOMAIN_SELECT,
    });
    await this.syncPrimaryDomain(ctx.tenantId);
    return this.toDto(updated as DomainRow, cf.ssl);
  }

  // 后台轮询用:不带租户上下文(定时任务没有登录用户),按 id 直接查。
  // 与 refresh 共用同一段状态推进逻辑,避免两条路径把状态算出两种结果。
  async pollOne(id: string): Promise<DomainDto | null> {
    const row = await this.prisma.domain.findUnique({
      where: { id },
      select: { ...DOMAIN_SELECT, tenantId: true, cfHostnameId: true },
    });
    if (!row?.cfHostnameId) return null;

    const cf = await this.cf.getCustomHostname(row.cfHostnameId);
    const status = this.mapStatus(cf.status, cf.ssl);
    const stored = this.toStoredRecords(cf);
    const updated = await this.prisma.domain.update({
      where: { id },
      data: {
        status,
        sslStatus: cf.ssl,
        ...(stored ? { verificationRecords: stored } : {}),
      },
      select: DOMAIN_SELECT,
    });
    // 状态变 ACTIVE 时要顺带把站点主域同步过去,否则前台还认不出这个域名。
    if (status !== row.status) await this.syncPrimaryDomain(row.tenantId);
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
