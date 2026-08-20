import {
  Controller,
  ForbiddenException,
  Get,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import { ThemeService } from './theme.service';
import { PublicCacheInterceptor } from '../common/cache/public-cache.interceptor';
import type { AppRequest } from '../common/request.types';

// 公开渲染接口:按子域名 / X-Tenant-Slug 解析租户,无需登录。
@Controller('site')
@UseInterceptors(PublicCacheInterceptor)
export class SiteRuntimeController {
  constructor(private readonly theme: ThemeService) {}

  @Get('runtime-config')
  runtimeConfig(@Req() req: AppRequest) {
    const resolved = req.resolvedTenant;
    if (!resolved) {
      throw new ForbiddenException('未解析到租户(缺少子域名或 X-Tenant-Slug)');
    }
    if (resolved.status === 'SUSPENDED' || resolved.status === 'CANCELLED') {
      throw new ForbiddenException('租户已停用');
    }
    return this.theme.getRuntimeConfig(resolved.tenantId);
  }
}
