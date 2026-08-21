import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

// 边缘缓存清除(Cloudflare)。
//
// 与其余外部依赖同一套惯例:**没配凭据就是 no-op**,本地/CI 完整链路照跑。
//
// 最要紧的一条设计约束:**按主机名清,绝不整站清**。
// 所有客户站点都跑在平台的同一个 zone 上 —— 整站 purge 会把**其他所有租户**的
// 边缘缓存一起清掉。一个客户改一行字,全平台回源,这在客户多起来之后是灾难。
// Cloudflare 的 purge by hostname 正好对应"一个租户"这个粒度。
//
// 另外 purge 接口有速率限制,而发布是会连着来的(改标题、改正文、再发布)。
// 所以调用方按分钟做了幂等键收敛,一分钟内的多次失效只会真的清一次。

const PURGE_ENDPOINT = (zoneId: string) =>
  `https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`;

const TIMEOUT_MS = 10_000;

@Injectable()
export class CdnPurgeService {
  private readonly logger = new Logger(CdnPurgeService.name);

  constructor(private readonly prisma: PrismaService) {}

  // 复用域名模块既有的 CF_* 变量(同一个 zone、同一个账号) ——
  // 另起一套 CLOUDFLARE_* 只会让运维配了一半然后纳闷另一半为什么不生效。
  // 只有在你想给"清缓存"单独发一个最小权限 token 时,才用 CDN_PURGE_TOKEN 覆盖。
  private get token(): string {
    return (
      process.env.CDN_PURGE_TOKEN?.trim() ||
      process.env.CF_API_TOKEN?.trim() ||
      ''
    );
  }

  private get zoneId(): string {
    return process.env.CF_ZONE_ID?.trim() || '';
  }

  get isLive(): boolean {
    return !!(this.token && this.zoneId);
  }

  // 清掉某租户所有生效域名的边缘缓存。
  // 返回实际清了几个主机名(0 = 未配置凭据,或该租户还没有生效域名)。
  async purgeTenant(tenantId: string): Promise<number> {
    if (!this.isLive) return 0;

    const domains = await this.prisma.domain.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { hostname: true },
    });
    if (domains.length === 0) return 0;

    const hosts = domains.map((d) => d.hostname);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(PURGE_ENDPOINT(this.zoneId), {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          authorization: `Bearer ${this.token}`,
          'content-type': 'application/json',
        },
        // hosts 而不是 purge_everything —— 见文件顶部说明。
        body: JSON.stringify({ hosts }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
      }
      this.logger.log(`CDN 已清除 tenant=${tenantId} hosts=${hosts.join(',')}`);
      return hosts.length;
    } finally {
      clearTimeout(timer);
    }
  }
}
