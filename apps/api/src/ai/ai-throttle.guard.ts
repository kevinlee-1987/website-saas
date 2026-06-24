import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AppRequest } from '../common/request.types';

// 贵端点的「按租户」限流守卫:
//   全局 ThrottlerGuard(APP_GUARD)按 IP 兜底;本守卫按 tenantId 收紧贵端点,
//   避免同租户在限额内突发把贵调用打爆(只靠额度兜底不够、且额度耗尽前已烧成本)。
//
// 复用 @nestjs/throttler:只覆盖 getTracker 改用 tenantId 作为限流键;
// 触发自动 429(ThrottlerException)。沿用全局 skipIf(THROTTLE_DISABLED=1)→ e2e 不被误伤。
// 具体每端点的 limit/ttl 由各 handler 的 @Throttle 指定(粒度合理:见 admin-ai.controller)。
@Injectable()
export class AiTenantThrottlerGuard extends ThrottlerGuard {
  // 限流键:优先 tenantId(TenantRoleGuard 注入的 req.tenant);兜底 IP。
  // 注意:守卫执行顺序为 UseGuards 声明顺序,TenantRoleGuard 在前已注入 req.tenant。
  protected async getTracker(req: AppRequest): Promise<string> {
    const tenantId = req.tenant?.tenantId;
    if (tenantId) return `tenant:${tenantId}`;
    const ip =
      (req.ips && req.ips.length ? req.ips[0] : req.ip) ?? 'unknown';
    return `ip:${ip}`;
  }

  // key 加前缀,避免与全局 IP 限流桶串桶。
  protected generateKey(
    context: ExecutionContext,
    suffix: string,
    name: string,
  ): string {
    return `ai-tenant:${name}:${suffix}`;
  }
}
