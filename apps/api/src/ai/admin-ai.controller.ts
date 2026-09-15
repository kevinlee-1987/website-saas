import { Headers, Param } from '@nestjs/common';
import { SiteTaskService } from './site-task.service';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { AiTenantThrottlerGuard } from './ai-throttle.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';
import type { AppRequest } from '../common/request.types';
import { openSse, sseEvent, sseError, abortOnClose } from './sse.util';
import { AiService } from './ai.service';
import { AiFeaturesService } from './ai-features.service';
import { SiteGenService } from './site-gen.service';
import { AiReportService } from './ai-report.service';
import { TopupService } from './topup.service';
import {
  AiComposeFieldDto,
  AiGenerateContentDto,
  AiEnrichBlueprintDto,
  AiGenerateSiteDto,
  AiImageDto,
  AiProductOptimizeDto,
  AiRestyleBlocksDto,
  AiSeoMetaDto,
  AiSiteApplyRequestDto,
  AiSiteBriefRequestDto,
  AiSiteProposalsRequestDto,
  AiTopicDto,
  AiTranslateDto,
  CreateTopupRequestDto,
} from './dto';

// 租户层 AI 功能:EDITOR+,经 AiGateway 消耗额度;额度不足 → 402。
@Controller('admin/ai')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminAiController {
  constructor(
    private readonly ai: AiService,
    private readonly tasks: SiteTaskService,
    private readonly features: AiFeaturesService,
    private readonly siteGen: SiteGenService,
    private readonly report: AiReportService,
    private readonly topup: TopupService,
  ) {}

  @Get('generate-site/tasks')
  @TenantRoles('ADMIN')
  listSiteTasks(@CurrentTenant() ctx: TenantContext) { return this.tasks.list(ctx); }

  @Get('generate-site/tasks/:id')
  @TenantRoles('ADMIN')
  getSiteTask(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) { return this.tasks.get(ctx, id); }

  @Post('generate-site/tasks/brief')
  @HttpCode(202)
  @TenantRoles('ADMIN')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  submitbrief(@CurrentTenant() ctx: TenantContext, @Body() dto: AiSiteBriefRequestDto, @Headers('idempotency-key') key: string) {
    return this.tasks.submit(ctx, 'brief', dto, key);
  }

  @Post('generate-site/tasks/proposals')
  @HttpCode(202)
  @TenantRoles('ADMIN')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  submitproposals(@CurrentTenant() ctx: TenantContext, @Body() dto: AiSiteProposalsRequestDto, @Headers('idempotency-key') key: string) {
    return this.tasks.submit(ctx, 'proposals', dto, key);
  }

  @Post('generate-site/tasks/apply')
  @HttpCode(202)
  @TenantRoles('ADMIN')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  submitapply(@CurrentTenant() ctx: TenantContext, @Body() dto: AiSiteApplyRequestDto, @Headers('idempotency-key') key: string) {
    return this.tasks.submit(ctx, 'apply', dto, key);
  }

  // AI 生成是对既有额度的动作(非建资源),统一返 200。
  // 贵端点按租户限流(@UseGuards 在类级守卫之后执行,此时 req.tenant 已注入,限流键用 tenantId)。
  // content 是质量档文本生成:每租户 30 次/分钟(超频 → 429)。e2e 用 THROTTLE_DISABLED=1 跳过。
  @Post('content')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  content(@CurrentTenant() ctx: TenantContext, @Body() dto: AiGenerateContentDto) {
    return this.ai.generateContent(ctx, dto);
  }

  // content 的 SSE 流式版(EDITOR+,Bearer + X-Tenant-Slug):body 同 AiGenerateContentDto。
  // 返回 text/event-stream:逐 token `data: {"delta":"..."}`;结束 `event: done` 带 {creditsConsumed};
  // 错误 `event: error`。复用 content 的安全净化 + 上下文注入 + tone/lang + gateway 同口径计量。
  // 用 @Res() 手动写 SSE(Nest 不自动包 JSON);客户端断开 → abort 模型调用 → 按已生成结算。
  // 限流沿用 content 的 30 次/分钟/租户。
  @Post('content/stream')
  @TenantRoles('EDITOR')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async contentStream(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: AiGenerateContentDto,
    @Req() req: AppRequest,
    @Res() res: Response,
  ) {
    // 额度门前置:不足 → 402(此时尚未开流,可正常返回 HTTP 错误码)。
    await this.ai.assertCredits(ctx);
    openSse(res);
    const ac = new AbortController();
    abortOnClose(req, ac);
    try {
      const r = await this.ai.streamContent(
        ctx,
        dto,
        (delta) => sseEvent(res, undefined, { delta }),
        ac.signal,
      );
      sseEvent(res, 'done', {
        creditsConsumed: r.creditsConsumed,
        cancelled: r.cancelled,
        moderated: r.moderated,
      });
    } catch (e) {
      // 额度不足(402)等:SSE 已开流,只能以 error 事件告知(状态码无法再改)。
      const msg = e instanceof Error ? e.message : 'AI 调用失败';
      sseError(res, msg);
    } finally {
      res.end();
    }
  }

  @Post('seo')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  seo(@CurrentTenant() ctx: TenantContext, @Body() dto: AiSeoMetaDto) {
    return this.ai.seoMeta(ctx, dto);
  }

  @Post('topics')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  topics(@CurrentTenant() ctx: TenantContext, @Body() dto: AiTopicDto) {
    return this.ai.topics(ctx, dto);
  }

  @Post('product-optimize')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  productOptimize(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: AiProductOptimizeDto,
  ) {
    return this.ai.productOptimize(ctx, dto);
  }

  // 翻译(EDITOR+):走文本档,经 gateway 计量扣费。
  @Post('translate')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  translate(@CurrentTenant() ctx: TenantContext, @Body() dto: AiTranslateDto) {
    return this.features.translate(ctx, dto);
  }

  // 整站生成(ADMIN+):跨模块建草稿,单次大消耗 → 按租户严格限流 6 次/分钟。
  @Post('generate-site')
  @HttpCode(200)
  @TenantRoles('ADMIN')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  generateSite(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: AiGenerateSiteDto,
  ) {
    return this.siteGen.generateSite(ctx, dto);
  }

  // 套完蓝图后补个性化(ADMIN+):文案本地化 + 首屏配图。
  //
  // 开通引导用的就是这个:它先 applyBlueprint(纯数据、必成功),再调这里(要额度、允许失败)。
  // 分两步而不是合并进 applyBlueprint,是因为后者在 ThemeService 里,
  // 让它反过来依赖 SiteGenService 会成环。
  //
  // 限流与整站生成同档:同样是"一次调用烧一大笔"的操作。
  @Post('enrich-blueprint')
  @HttpCode(200)
  @TenantRoles('ADMIN')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  enrichBlueprint(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: AiEnrichBlueprintDto,
  ) {
    return this.siteGen.enrichBlueprintSite(ctx, dto.blueprintKey, dto.businessDesc, dto.lang);
  }

  // 向导式整站生成(ADMIN+;三步均消耗 site_gen)。
  // step1:理解需求 → 需求摘要 + 澄清问题(只读不落库)。
  @Post('generate-site/brief')
  @HttpCode(200)
  @TenantRoles('ADMIN')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  siteBrief(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: AiSiteBriefRequestDto,
  ) {
    return this.siteGen.siteBrief(ctx, dto);
  }

  // step2:生成 2-3 套风格方案(只读不落库)。
  @Post('generate-site/proposals')
  @HttpCode(200)
  @TenantRoles('ADMIN')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  siteProposals(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: AiSiteProposalsRequestDto,
  ) {
    return this.siteGen.siteProposals(ctx, dto);
  }

  // step3:选定方案落地(服务端二次清洗 proposal;建主题/产品/文章草稿)。
  @Post('generate-site/apply')
  @HttpCode(200)
  @TenantRoles('ADMIN')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  siteApply(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: AiSiteApplyRequestDto,
  ) {
    return this.siteGen.siteApply(ctx, dto);
  }

  // 生图(EDITOR+):Gemini 生图 → 对象存储 → MediaAsset,按张计价 → 按租户限流 10 次/分钟。
  @Post('image')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  image(@CurrentTenant() ctx: TenantContext, @Body() dto: AiImageDto) {
    return this.features.image(ctx, dto);
  }

  // 一键换风格(EDITOR+):传当前 blocks + 风格意图 → 返草稿 blocks(不落库)。
  // 经 gateway 计量(feature=agent)→ 按租户限流 12 次/分钟。
  @Post('design/restyle')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  restyle(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: AiRestyleBlocksDto,
  ) {
    return this.features.restyleBlocks(ctx, dto);
  }

  // 字段级 ✦AI 文案(EDITOR+):为单个区块字段写/改文案,返草稿 → 按租户限流 30 次/分钟。
  @Post('design/field')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  composeField(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: AiComposeFieldDto,
  ) {
    return this.features.composeField(ctx, dto);
  }

  @Get('balance')
  @TenantRoles('EDITOR')
  balance(@CurrentTenant() ctx: TenantContext) {
    return this.ai.balance(ctx);
  }

  @Get('usage')
  @TenantRoles('EDITOR')
  usage(@CurrentTenant() ctx: TenantContext) {
    return this.ai.usage(ctx);
  }

  // 本租户用量看板:余额 + 累计消耗 + 按功能 + 近 20 条 + 低额度标记。
  @Get('usage-summary')
  @TenantRoles('EDITOR')
  usageSummary(@CurrentTenant() ctx: TenantContext) {
    return this.report.usageSummary(ctx);
  }

  // 费率透明(EDITOR+):各功能费率/估算 + 套餐 + 当前余额(供费率提示与用量计算器)。
  @Get('pricing')
  @TenantRoles('EDITOR')
  pricing(@CurrentTenant() ctx: TenantContext) {
    return this.topup.pricing(ctx);
  }

  // 自助充值申请(ADMIN+):线下付款,建 PENDING,待平台审批发放。
  @Post('topup-requests')
  @HttpCode(201)
  @TenantRoles('ADMIN')
  createTopup(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: CreateTopupRequestDto,
  ) {
    return this.topup.createTopup(ctx, dto);
  }

  // 本租户充值申请历史(ADMIN+)。
  @Get('topup-requests')
  @TenantRoles('ADMIN')
  listTopups(@CurrentTenant() ctx: TenantContext) {
    return this.topup.listTenantTopups(ctx);
  }
}
