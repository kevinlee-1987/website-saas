import {
  Body,
  Controller,
  ForbiddenException,
  HttpException,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import type { AppRequest } from '../common/request.types';
import { AiFeaturesService } from './ai-features.service';
import { AiChatDto } from './dto';
import { openSse, sseEvent, sseError, abortOnClose } from './sse.util';
import { PrismaService } from '../prisma/prisma.service';
import { EntitlementService } from '../billing/entitlement.service';

// 公开询价 AI 客服:按子域名 / X-Tenant-Slug 解析租户,无需登录(不挂租户守卫)。
// 防滥用:① @Throttle 收紧(10 次/分钟/IP);② message 长度上限 + history 服务端只取最近 6 轮(DTO/service);
//        ③ 额度不足返友好 reply 不调用模型/不扣费;④ 经 gateway 计量烧租户额度。
@Controller('site')
export class SiteChatController {
  constructor(
    private readonly features: AiFeaturesService,
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
  ) {}

  @Post('ai-chat')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async chat(@Req() req: AppRequest, @Body() dto: AiChatDto) {
    const resolved = this.resolve(req);
    await this.assertPublicAiEnabled(resolved.tenantId);
    return this.features.chat(resolved, dto);
  }

  // chat 的 SSE 流式版(公开,X-Tenant-Slug):逐 token `data: {"delta":"..."}`;
  // 结束 `event: done` 带 {creditsConsumed};审核拦截/错误 `event: error`。
  // 沿用 chat 全套防护:限流(10/分钟/IP)+ 净化 + PII 脱敏 + 上下文 + 逐段输出审核。
  // 输出审核命中(有害 / 疑似 system prompt 泄露)→ 中止吐字并发 error(不把可疑内容流给访客)。
  // 客户端断开 → abort 模型调用 → 按已生成结算。
  @Post('ai-chat/stream')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async chatStream(
    @Req() req: AppRequest,
    @Body() dto: AiChatDto,
    @Res() res: Response,
  ) {
    const resolved = this.resolve(req);
    await this.assertPublicAiEnabled(resolved.tenantId);
    openSse(res);
    const ac = new AbortController();
    abortOnClose(req, ac);
    let errored = false;
    try {
      const r = await this.features.streamChat(
        resolved,
        dto,
        (delta) => sseEvent(res, undefined, { delta }),
        () => {
          // 审核命中:发 error 事件(替换为安全提示),并标记不再发 done。
          errored = true;
          sseError(res, '该回复包含不适内容,已为您转人工跟进,请直接提交询价单。');
        },
        ac.signal,
      );
      if (!errored) {
        sseEvent(res, 'done', { creditsConsumed: r.creditsConsumed });
      }
    } catch {
      // 公开访客:不透传内部错误,仅给一条通用 error 事件。
      if (!errored) sseError(res, '客服暂不可用,请稍后再试或直接提交询价单。');
    } finally {
      res.end();
    }
  }

  // 统一租户解析 + 状态校验(同步/流式共用)。
  private resolve(req: AppRequest) {
    const resolved = req.resolvedTenant;
    if (!resolved) {
      throw new ForbiddenException('未解析到租户(缺少子域名或 X-Tenant-Slug)');
    }
    if (resolved.status === 'SUSPENDED' || resolved.status === 'CANCELLED') {
      throw new ForbiddenException('租户已停用');
    }
    return resolved;
  }

  private async assertPublicAiEnabled(tenantId: string): Promise<void> {
    await this.entitlements.assertFeature(tenantId, 'publicAi');
    const site = await this.prisma.site.findFirst({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        publicAiEnabled: true,
        publicAiDailyRequestLimit: true,
      },
    });
    if (!site?.publicAiEnabled) {
      throw new ForbiddenException('站点 AI 客服未启用');
    }

    const now = new Date();
    const utcDay = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const accepted = await this.prisma.$queryRaw<{ requestCount: number }[]>`
      INSERT INTO "PublicAiDailyUsage" ("siteId", "day", "requestCount")
      VALUES (${site.id}, ${utcDay}, 1)
      ON CONFLICT ("siteId", "day") DO UPDATE
      SET "requestCount" = "PublicAiDailyUsage"."requestCount" + 1
      WHERE "PublicAiDailyUsage"."requestCount" < ${site.publicAiDailyRequestLimit}
      RETURNING "requestCount"
    `;
    if (accepted.length === 0) {
      throw new HttpException('站点 AI 已达今日调用上限', 429);
    }
  }
}
