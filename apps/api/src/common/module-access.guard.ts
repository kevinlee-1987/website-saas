import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { resolveModules } from '../theme/modules.util';
import type { AppRequest } from './request.types';
import type { ModuleId } from './contract.types';
import { REQUIRE_MODULE_KEY } from './decorators';

// 行业模板模块门控守卫(后端强制,非仅前端隐藏)。
// 读取 @RequireModule('xxx') 标注 → 查当前租户站点启用的模块 → 未启用则拦截:
//   - 已认证后台请求(req.tenant 已由 TenantRoleGuard 注入)→ 403 该模块未启用。
//   - 公开前台请求 → 404(对外不暴露"该模块存在但被关"的信息)。
// 用法:在已挂 TenantRoleGuard 的后台控制器上追加在其后(顺序保证 req.tenant 先注入);
//       公开 /site 控制器直接 @UseGuards(ModuleGuard) 即可(用 req.resolvedTenant)。
@Injectable()
export class ModuleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    // 合并类级 + 方法级所需模块(叠加,需全部启用);未标注的路由不受门控。
    const required = this.reflector.getAllAndMerge<ModuleId[]>(
      REQUIRE_MODULE_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (!required || required.length === 0) return true;

    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const isAdmin = !!req.tenant;
    const tenantId = req.tenant?.tenantId ?? req.resolvedTenant?.tenantId;
    if (!tenantId) {
      // 公开前台未解析到租户:与既有 requireTenant 行为一致返回 403。
      throw new ForbiddenException('未解析到租户');
    }

    const site = await this.prisma.site.findFirst({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      select: { modules: true },
    });
    // 无 Site = 站点未初始化,无法提供任何内容;不 fail-open(deny-by-default)。
    // 正常租户由 createTenant 建好默认 Site,这里走不到。
    if (!site) {
      if (isAdmin) throw new ForbiddenException('站点未初始化');
      throw new NotFoundException();
    }

    const modules = resolveModules(site.modules);
    if (required.some((m) => !modules.includes(m))) {
      if (isAdmin) throw new ForbiddenException('该模块未启用');
      throw new NotFoundException();
    }
    return true;
  }
}
