import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import type { AppRequest } from '../common/request.types';

/**
 * Resolves the request's tenant from one of three scopes:
 * 1. X-Tenant-Slug for authenticated/admin calls and local development.
 * 2. X-Site-Host forwarded by the Next storefront to preserve the browser Host.
 * 3. The direct request Host when the API is itself behind the storefront proxy.
 *
 * Custom domains resolve only while their Domain row is ACTIVE. The indexed
 * lookup is deliberately not process-cached: verification, revocation, and
 * tenant suspension must take effect on the next request on every instance.
 */
@Injectable()
export class TenantResolveMiddleware implements NestMiddleware {
  private readonly rootDomain = (
    process.env.ROOT_DOMAIN ?? 'localhost'
  ).toLowerCase();

  constructor(private readonly prisma: PrismaService) {}

  private explicitSlug(req: AppRequest): string | null {
    const header = req.header('x-tenant-slug');
    return header?.trim() ? header.trim().toLowerCase() : null;
  }

  private normalizeHost(raw: string | undefined): string {
    if (!raw) return '';
    const first = raw.split(',')[0]?.trim().toLowerCase() ?? '';
    if (!/^[a-z0-9.-]+(?::\d{1,5})?$/.test(first)) return '';
    return first.split(':')[0].replace(/\.$/, '');
  }

  private hostOf(req: AppRequest): string {
    return this.normalizeHost(req.header('host') || req.hostname);
  }

  private forwardedSiteHost(req: AppRequest): string {
    return this.normalizeHost(req.header('x-site-host'));
  }

  private slugFromHost(host: string): string | null {
    if (host === this.rootDomain || host === `www.${this.rootDomain}`) return null;
    const suffix = `.${this.rootDomain}`;
    if (!host.endsWith(suffix)) return null;
    const slug = host.slice(0, -suffix.length).split('.')[0];
    return slug && slug !== 'www' ? slug : null;
  }

  private isPlatformHost(host: string): boolean {
    return (
      host === this.rootDomain ||
      host === `www.${this.rootDomain}` ||
      host.endsWith(`.${this.rootDomain}`)
    );
  }

  private async resolveSlug(slug: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug },
      select: { id: true, slug: true, status: true },
    });
    return tenant
      ? { tenantId: tenant.id, slug: tenant.slug, status: tenant.status }
      : null;
  }

  private async resolveCustomDomain(hostname: string) {
    const domain = await this.prisma.domain.findFirst({
      where: { hostname, status: 'ACTIVE' },
      select: {
        tenant: { select: { id: true, slug: true, status: true } },
      },
    });
    return domain
      ? {
          tenantId: domain.tenant.id,
          slug: domain.tenant.slug,
          status: domain.tenant.status,
        }
      : null;
  }

  async use(req: AppRequest, _res: Response, next: NextFunction) {
    const explicitSlug = this.explicitSlug(req);
    if (explicitSlug) {
      const tenant = await this.resolveSlug(explicitSlug);
      if (tenant) req.resolvedTenant = tenant;
      return next();
    }

    const hostname = this.forwardedSiteHost(req) || this.hostOf(req);
    if (!hostname) return next();

    const hostSlug = this.slugFromHost(hostname);
    const tenant = hostSlug
      ? await this.resolveSlug(hostSlug)
      : this.isPlatformHost(hostname)
        ? null
        : await this.resolveCustomDomain(hostname);

    if (tenant) req.resolvedTenant = { ...tenant, hostname };
    next();
  }
}
