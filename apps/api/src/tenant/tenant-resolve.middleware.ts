import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import type { AppRequest } from '../common/request.types';

// 多租户解析:
//   生产:子域名 {slug}.{ROOT_DOMAIN}  (从 Host 头解析)
//   本地:localhost 无法发子域名 → X-Tenant-Slug header 兜底
//   自定义域名:Host 既非 ROOT_DOMAIN 子域名也无 slug 命中时,
//               按 Domain.hostname(status=ACTIVE)反查租户(Cloudflare for SaaS)。
// 解析成功则注入 req.resolvedTenant;解析不到不报错(交由 TenantRoleGuard 决定是否必需)。
@Injectable()
export class TenantResolveMiddleware implements NestMiddleware {
  private readonly rootDomain = (process.env.ROOT_DOMAIN ?? 'localhost').toLowerCase();

  // 每请求查库不理想:加 hostname → 租户的简单内存缓存(TTL 60s)。
  // 命中 ACTIVE 域名才缓存;未命中也缓存(避免对垃圾 Host 反复打库)。
  // 单进程内存即可,后续多实例可换 Redis。
  private static readonly DOMAIN_TTL_MS = 60_000;
  private readonly domainCache = new Map<
    string,
    { value: { tenantId: string; slug: string; status: string } | null; exp: number }
  >();

  constructor(private readonly prisma: PrismaService) {}

  private extractSlug(req: AppRequest): string | null {
    const header = req.header('x-tenant-slug');
    if (header && header.trim()) return header.trim().toLowerCase();

    const host = this.hostOf(req);
    if (!host) return null;
    if (host === this.rootDomain || host === `www.${this.rootDomain}`) return null;
    const suffix = `.${this.rootDomain}`;
    if (host.endsWith(suffix)) {
      const sub = host.slice(0, -suffix.length);
      // 仅取最左一级子域名,排除 www
      const slug = sub.split('.')[0];
      if (slug && slug !== 'www') return slug;
    }
    return null;
  }

  private hostOf(req: AppRequest): string {
    return (req.hostname || req.header('host') || '').toLowerCase().split(':')[0];
  }

  // Host 是否平台域名或其子域名(不应作为自定义域名反查)。
  private isPlatformHost(host: string): boolean {
    return (
      host === this.rootDomain ||
      host === `www.${this.rootDomain}` ||
      host.endsWith(`.${this.rootDomain}`)
    );
  }

  private async resolveByCustomDomain(host: string) {
    const now = Date.now();
    const cached = this.domainCache.get(host);
    if (cached && cached.exp > now) return cached.value;

    const domain = await this.prisma.domain.findFirst({
      where: { hostname: host, status: 'ACTIVE' },
      select: { tenant: { select: { id: true, slug: true, status: true } } },
    });
    const value = domain
      ? {
          tenantId: domain.tenant.id,
          slug: domain.tenant.slug,
          status: domain.tenant.status,
        }
      : null;
    this.domainCache.set(host, {
      value,
      exp: now + TenantResolveMiddleware.DOMAIN_TTL_MS,
    });
    return value;
  }

  async use(req: AppRequest, _res: Response, next: NextFunction) {
    const slug = this.extractSlug(req);
    if (slug) {
      const tenant = await this.prisma.tenant.findUnique({
        where: { slug },
        select: { id: true, slug: true, status: true },
      });
      if (tenant) {
        req.resolvedTenant = {
          tenantId: tenant.id,
          slug: tenant.slug,
          status: tenant.status,
        };
        return next();
      }
    }

    // slug 未命中,且 Host 非平台域名 → 尝试自定义域名反查。
    if (!req.resolvedTenant) {
      const host = this.hostOf(req);
      if (host && !this.isPlatformHost(host)) {
        const byDomain = await this.resolveByCustomDomain(host);
        if (byDomain) {
          req.resolvedTenant = {
            tenantId: byDomain.tenantId,
            slug: byDomain.slug,
            status: byDomain.status,
          };
        }
      }
    }

    next();
  }
}
