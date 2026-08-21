import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import { SeoService } from './seo.service';
import { PrismaService } from '../prisma/prisma.service';
import { PublicCacheInterceptor } from '../common/cache/public-cache.interceptor';
import type { AppRequest } from '../common/request.types';

// 公开站点 SEO 产物:按子域名 / X-Tenant-Slug 解析租户,无需登录。
// 仅聚合「中间件解析出的当前租户」内容,绝不跨租户。
@Controller('site')
@UseInterceptors(PublicCacheInterceptor)
export class SiteSeoController {
  constructor(
    private readonly seo: SeoService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('sitemap.xml')
  @Header('Content-Type', 'application/xml; charset=utf-8')
  async sitemap(@Req() req: AppRequest): Promise<string> {
    const resolved = this.requireTenant(req);
    const baseUrl = await this.resolveBaseUrl(req, resolved);
    return this.seo.buildSitemap(resolved.tenantId, baseUrl);
  }

  // 分片:/site/sitemap-{类型}-{页码}.xml,由上面的 sitemap index 指向。
  // 参数严格白名单校验 —— 这是公开端点,类型名会进 Prisma 查询分支,
  // 页码会进 skip;两者都不能信任请求方给的原样值。
  @Get('sitemap-:type-:page.xml')
  @Header('Content-Type', 'application/xml; charset=utf-8')
  async sitemapShard(
    @Req() req: AppRequest,
    @Param('type') type: string,
    @Param('page') page: string,
  ): Promise<string> {
    const resolved = this.requireTenant(req);
    const allowed = ['pages', 'posts', 'products', 'portfolio'] as const;
    if (!allowed.includes(type as (typeof allowed)[number])) {
      throw new NotFoundException('sitemap 分片不存在');
    }
    const n = Number(page);
    if (!Number.isInteger(n) || n < 1 || n > 10_000) {
      throw new NotFoundException('sitemap 分片不存在');
    }
    const baseUrl = await this.resolveBaseUrl(req, resolved);
    return this.seo.buildSitemapShard(
      resolved.tenantId,
      baseUrl,
      type as (typeof allowed)[number],
      n,
    );
  }

  @Get('robots.txt')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  async robots(@Req() req: AppRequest): Promise<string> {
    const resolved = this.requireTenant(req);
    const baseUrl = await this.resolveBaseUrl(req, resolved);
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: resolved.tenantId },
      select: { plan: true },
    });
    return this.seo.buildRobots(
      resolved.tenantId,
      baseUrl,
      tenant?.plan ?? 'free',
    );
  }

  private requireTenant(req: AppRequest) {
    const resolved = req.resolvedTenant;
    if (!resolved) {
      throw new ForbiddenException('未解析到租户(缺少子域名或 X-Tenant-Slug)');
    }
    if (resolved.status === 'SUSPENDED' || resolved.status === 'CANCELLED') {
      throw new ForbiddenException('租户已停用');
    }
    return resolved;
  }

  // baseUrl 优先用站点自定义域名,否则退化为「校验过的」请求 host;无尾斜杠。
  // P2-3:Host / X-Forwarded-Proto 可伪造,退化路径必须校验,防 sitemap <loc> 被投毒指向攻击者域名。
  private async resolveBaseUrl(
    req: AppRequest,
    resolved: { tenantId: string; slug: string; hostname?: string },
  ): Promise<string> {
    const site = await this.prisma.site.findFirst({
      where: { tenantId: resolved.tenantId },
      orderBy: { createdAt: 'asc' },
      select: { primaryDomain: true },
    });
    if (site?.primaryDomain) {
      const primary = site.primaryDomain
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//i, '')
        .replace(/\/+$/, '');
      const verified = await this.prisma.domain.findFirst({
        where: {
          tenantId: resolved.tenantId,
          hostname: primary,
          status: 'ACTIVE',
        },
        select: { hostname: true },
      });
      if (verified) return `https://${verified.hostname}`;
    }

    // Middleware records a hostname only after resolving a platform subdomain
    // or an ACTIVE custom domain, so it is safe to emit as a canonical origin.
    if (resolved.hostname) return `https://${resolved.hostname}`;

    // 退化:proto 仅接受 http/https;host 仅接受 localhost 或 ROOT_DOMAIN 的子域名,
    // 否则用「规范子域名」({slug}.{ROOT_DOMAIN})兜底,绝不回显任意 Host。
    const rootDomain = (process.env.ROOT_DOMAIN ?? 'localhost').toLowerCase();
    const protoRaw = (req.headers['x-forwarded-proto'] as string)
      ?.split(',')[0]
      ?.trim()
      .toLowerCase();
    const proto = protoRaw === 'http' || protoRaw === 'https' ? protoRaw : 'https';

    const hostRaw = (req.get('host') ?? '').toLowerCase();
    const hostShapeOk = /^[a-z0-9.-]+(:\d+)?$/.test(hostRaw);
    const bareHost = hostRaw.split(':')[0];
    const hostAllowed =
      hostShapeOk &&
      (bareHost === 'localhost' ||
        bareHost === rootDomain ||
        bareHost.endsWith(`.${rootDomain}`));
    const host = hostAllowed ? hostRaw : `${resolved.slug}.${rootDomain}`;
    return `${proto}://${host}`.replace(/\/+$/, '');
  }
}
