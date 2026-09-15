import { HttpException, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';
import type { AiFeature } from './types';
import { TIER_BY_FEATURE } from './feature-tier';
import { MULTIPLIER_BY_TIER, estimateCostMicroUsd, estimateImageCostMicroUsd } from './pricing';
import { ProviderRegistry } from './providers/provider.registry';
import type {
  AiGenerateOutput,
  AiGenerateParams,
  AiModelTier,
  OnDelta,
} from './providers/ai-provider';
import { simulateStream } from './providers/ai-provider';
import {
  callWithResilience,
  featureTimeoutMs,
  imageTimeoutMs,
  resolveResilienceConfig,
  type ResilienceConfig,
} from './providers/resilience';
import { GeminiProvider } from './providers/gemini.provider';
import type { AiImageOutput } from './providers/gemini.provider';
import { AppConfigService } from './app-config.service';
import { EmailService } from '../notifications/email.service';
import { lowCreditsThreshold } from './ai-report.service';
import { PromptCache, isCacheableFeature } from './prompt-cache';

// gateway 用的 prompt(供应商无关)。
export interface AiPrompt {
  system?: string;
  prompt: string;
  maxTokens?: number;
}

// 每 1K token 消耗的 credits 由 AppConfigService 解析(DB > env > 默认 10)。
// 档位倍率从 pricing.ts;成本单价亦收敛到 pricing.estimateCostMicroUsd(按 provider+档位)。

// 缓存命中时的象征性扣费(credits):远低于真实 token 成本,既省成本/对用户友好,
// 又保留「额度门 + 402」语义(余额为 0 时即便命中也走 402,不白嫖)。env 可调。
function cacheHitCredits(): number {
  const v = Number(process.env.AI_CACHE_HIT_CREDITS);
  return Number.isFinite(v) && v >= 0 ? Math.floor(v) : 1;
}

export interface AiRunUsage {
  id: string;
  feature: AiFeature;
  model: string;
  tokensIn: number;
  tokensOut: number;
  creditsConsumed: number;
  costMicroUsd: number;
}

export interface AiRunOutput {
  result: { text: string; tokensIn: number; tokensOut: number };
  usage: AiRunUsage;
}

// 流式结算结果:全文 + 是否被取消 + 与同步一致口径的 usage(creditsConsumed 即本次扣费)。
export interface AiStreamOutput {
  text: string;
  cancelled: boolean;
  usage: AiRunUsage;
}

@Injectable()
export class AiGateway {
  private readonly taskContext = new AsyncLocalStorage<{ id: string; executionId: string; signal: AbortSignal }>();

  withTask<T>(id: string, executionId: string, signal: AbortSignal, work: () => Promise<T>): Promise<T> {
    return this.taskContext.run({ id, executionId, signal }, work);
  }

  async assertTaskActive(): Promise<void> {
    const task = this.taskContext.getStore();
    if (!task) return;
    task.signal.throwIfAborted();
    const active = await this.prisma.aiGenerationTask.count({ where: { id: task.id, executionId: task.executionId, status: 'RUNNING' } });
    if (!active) throw new Error('任务执行权已失效，停止生成');
  }

  async refundTask(ctx: TenantContext, taskId: string): Promise<void> {
    const records = await this.prisma.aiCreditReservation.findMany({ where: { tenantId: ctx.tenantId, taskId } });
    for (const record of records) {
      if (record.usageId) await this.refundUsage(ctx, record.usageId);
      else await this.refundReservation(ctx.tenantId, record.id);
    }
  }
  private readonly logger = new Logger(AiGateway.name);
  private readonly resilience: ResilienceConfig = resolveResilienceConfig();

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ProviderRegistry,
    private readonly appConfig: AppConfigService,
    private readonly email: EmailService,
    private readonly cache: PromptCache,
    private readonly gemini: GeminiProvider,
  ) {}

  // 原子条件扣减:UPDATE ... WHERE aiCredits >= n,并发下不少扣、不为负。
  // 返回真实扣减额(请求额可能超过余额 → 按余额扣到 0;余额 0 时扣 0)。
  // 用 updateMany(条件命中才扣)而非「读后写」,消除并发竞态。
  private async atomicDeduct(
    tx: PrismaService | Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    tenantId: string,
    want: number,
  ): Promise<{ actual: number; before: number; after: number }> {
    const fresh = await tx.tenant.findUnique({
      where: { id: tenantId },
      select: { aiCredits: true },
    });
    const before = fresh?.aiCredits ?? 0;
    if (want <= 0 || before <= 0) {
      return { actual: 0, before, after: before };
    }
    // 满额优先:余额够 → 原子扣满额(条件 gte want);否则退化为扣到 0。
    const full = await tx.tenant.updateMany({
      where: { id: tenantId, aiCredits: { gte: want } },
      data: { aiCredits: { decrement: want } },
    });
    if (full.count === 1) {
      return { actual: want, before, after: before - want };
    }
    // 余额不足 want:乐观把余额扣到 0(条件「余额恰为 before」)。
    // 并发下余额已被改动 → count=0 → 走下方让出分支,避免少扣/超扣。
    const drain = await tx.tenant.updateMany({
      where: { id: tenantId, aiCredits: before },
      data: { aiCredits: { decrement: before } },
    });
    if (drain.count === 1) {
      return { actual: before, before, after: 0 };
    }
    // 并发下余额已变(被别的请求改过):本次不扣(让出),避免少扣/超扣。
    const re = await tx.tenant.findUnique({
      where: { id: tenantId },
      select: { aiCredits: true },
    });
    const now = re?.aiCredits ?? 0;
    return { actual: 0, before: now, after: now };
  }

  // 预留估算额度:每功能典型用量折算(与 topup 的 estCreditsPerCall 同口径)。至少 1。
  private async estimateReserveCredits(tier: AiModelTier, prompt: AiPrompt): Promise<number> {
    const creditsPer1k = await this.appConfig.resolveCreditsPer1k();
    const multiplier = MULTIPLIER_BY_TIER[tier] ?? 1;
    // UTF-8 bytes bound tokenized input conservatively; output is bounded in the provider request.
    const inputBudget = Buffer.byteLength((prompt.system ?? '') + prompt.prompt, 'utf8') + 256;
    return Math.max(1, Math.ceil((inputBudget + (prompt.maxTokens ?? 2000)) / 1000 * creditsPer1k * multiplier));
  }

  private async reserveCredits(tenantId: string, est: number): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const amount = Math.max(0, Math.ceil(est));
      const deducted = await tx.tenant.updateMany({
        where: { id: tenantId, aiCredits: { gte: amount } },
        data: { aiCredits: { decrement: amount } },
      });
      if (deducted.count !== 1) throw new HttpException('AI 额度不足,请联系充值', 402);
      const reservation = await tx.aiCreditReservation.create({ data: {
        tenantId, amount, taskId: this.taskContext.getStore()?.id, expiresAt: new Date(Date.now() + 60 * 60_000),
      } });
      await tx.aiCreditTxn.create({ data: { tenantId, delta: -amount, reason: 'reserve', ref: reservation.id } });
      return reservation.id;
    });
  }

  // 退还预留(模型调用失败/异常时,保住「失败不计费」)。失败保留持久记录,由定时补偿继续处理。
  private async refundReservation(tenantId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const reservation = await tx.aiCreditReservation.findFirst({ where: { id, tenantId } });
      if (!reservation) return;
      const claimed = await tx.aiCreditReservation.updateMany({
        where: { id, tenantId, status: 'RESERVED' }, data: { status: 'REFUNDED' },
      });
      if (!claimed.count) return;
      await tx.tenant.update({ where: { id: tenantId }, data: { aiCredits: { increment: reservation.amount } } });
      await tx.aiCreditTxn.create({ data: { tenantId, delta: reservation.amount, reason: 'release', ref: id } });
    });
  }

  @Interval(60_000)
  async recoverReservations(): Promise<void> {
    try {
      const expired = await this.prisma.aiCreditReservation.findMany({
        where: { OR: [{ status: 'RESERVED', expiresAt: { lt: new Date() } }, { status: 'REFUND_PENDING' }] }, take: 100,
        orderBy: { expiresAt: 'asc' },
      });
      for (const item of expired) {
        if (item.usageId) await this.refundUsage({ tenantId: item.tenantId, userId: '', slug: '', role: 'ADMIN' }, item.usageId);
        else await this.refundReservation(item.tenantId, item.id);
      }
    } catch (error) {
      this.logger.error(`AI 预留对账失败: ${String(error)}`);
    }
  }

  async refundUsage(ctx: TenantContext, usageId: string): Promise<void> {
    await this.prisma.aiCreditReservation.updateMany({ where: { tenantId: ctx.tenantId, usageId, status: 'SETTLED' }, data: { status: 'REFUND_PENDING' } });
    await this.prisma.$transaction(async tx => {
      const usage = await tx.aiUsage.findFirst({ where: { id: usageId, tenantId: ctx.tenantId } });
      if (!usage) return;
      if (usage.creditsConsumed <= 0) {
        await tx.aiCreditReservation.updateMany({ where: { tenantId: ctx.tenantId, usageId, status: 'REFUND_PENDING' }, data: { status: 'REFUNDED' } });
        return;
      }
      const changed = await tx.aiUsage.updateMany({ where: { id: usageId, tenantId: ctx.tenantId, creditsConsumed: usage.creditsConsumed }, data: { creditsConsumed: 0 } });
      if (!changed.count) return;
      await tx.tenant.update({ where: { id: ctx.tenantId }, data: { aiCredits: { increment: usage.creditsConsumed } } });
      await tx.aiCreditTxn.create({ data: { tenantId: ctx.tenantId, delta: usage.creditsConsumed, reason: 'refund', ref: usage.id } });
      await tx.aiCreditReservation.updateMany({ where: { tenantId: ctx.tenantId, usageId }, data: { status: 'REFUNDED' } });
    });
  }

  // 低额度告警:仅在「本次扣费跨越阈值那一刻」发一次(before>=阈值 且 after<阈值)。
  // fire-and-forget:查 OWNER 邮箱 → 发邮件,任何失败只记日志,绝不影响业务。
  private maybeAlertLowCredits(
    tenantId: string,
    before: number,
    after: number,
  ): void {
    const threshold = lowCreditsThreshold();
    if (!(before >= threshold && after < threshold)) return;

    void (async () => {
      try {
        const owner = await this.prisma.membership.findFirst({
          where: { tenantId, role: 'OWNER' },
          select: { user: { select: { email: true } }, tenant: { select: { name: true } } },
        });
        const to = owner?.user?.email;
        if (!to) return;
        const tenantName = owner?.tenant?.name ?? '';
        const subject = `【${tenantName}】AI 额度不足提醒`;
        const html = `
          <div>
            <h2>AI 额度即将用尽</h2>
            <p>站点:${escapeHtml(tenantName)}</p>
            <p>当前剩余额度:${after} credits(低于告警阈值 ${threshold}）。</p>
            <p>为避免影响 AI 功能使用,请尽快联系充值。</p>
          </div>`;
        await this.email.send({ to, subject, html });
      } catch (e) {
        this.logger.warn(`低额度告警发送失败 tenant=${tenantId}: ${String(e)}`);
      }
    })();
  }

  // 所有 AI 功能必经:查额度 → (命中缓存?) → 选 provider 调模型(超时/重试/failover)→ 算 credits → 原子结算 → 返回。
  async run(
    ctx: TenantContext,
    feature: AiFeature,
    buildPrompt: () => AiPrompt,
    validate?: (text: string) => void,
  ): Promise<AiRunOutput> {
    // 1) 调用前拦截:额度不足 → 402(别先烧模型再扣)。
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: { aiCredits: true },
    });
    if (!tenant || tenant.aiCredits <= 0) {
      throw new HttpException('AI 额度不足,请联系充值', 402);
    }

    // 2) 默认家 + 档位 + prompt(默认家用于缓存 key & 首选调用)。
    const tier = TIER_BY_FEATURE[feature];
    const defaultName = await this.appConfig.resolveDefaultProvider();
    const defaultProvider = this.registry.get(defaultName);
    const defaultModel =
      (await this.appConfig.resolveModel(defaultProvider.name)) ??
      defaultProvider.modelFor(tier);

    const p = buildPrompt();
    p.maxTokens ??= 2000;

    // 2b) 缓存:仅纯文本生成功能查缓存;命中 → 跳过模型调用,象征性扣费后返回。
    //     key 含 tenantId(按租户隔离)。
    const cacheKey = isCacheableFeature(feature)
      ? this.cache.buildKey({
          tenantId: ctx.tenantId,
          feature,
          provider: defaultProvider.name,
          model: defaultModel,
          system: p.system,
          prompt: p.prompt,
        })
      : null;
    if (cacheKey) {
      const hit = this.cache.get(cacheKey);
      if (hit) {
        // 命中也走原子扣减 + 流水:象征性扣 1 credit(保留额度门;余额为 0 时上方已 402)。
        const settled = await this.settle(
          ctx,
          feature,
          hit.recordedModel,
          hit.tokensIn,
          hit.tokensOut,
          cacheHitCredits(),
          // 命中不再产生真实供应商成本。
          0,
        );
        this.maybeAlertLowCredits(ctx.tenantId, settled.before, settled.after);
        return {
          result: { text: hit.text, tokensIn: hit.tokensIn, tokensOut: hit.tokensOut },
          usage: settled.usage,
        };
      }
    }

    // 2c) 预留:模型调用前原子扣估算额度(并发闸)。抢不到 → 402,杜绝低余额并发下
    //     多个昂贵调用全部真实命中 provider 却只扣 1 次费的成本泄漏。
    const est = await this.estimateReserveCredits(tier, p);
    const reserved = await this.reserveCredits(ctx.tenantId, est);
    if (!reserved) {
      throw new HttpException('AI 额度不足,请联系充值', 402);
    }

    // 3) 调模型:默认家 → failover 链(只调「有 key」的家;每家超时+退避重试)。
    //    最终全失败才抛错。usage.model 记真正服务的 `${provider}:${model}`。
    // 按 feature 取超时:长任务(site_gen/agent/translate)给足分钟级,普通文本用默认 45s。
    // 这样整站生成等大调用不再被一刀切 30s 误杀 → failover 全失败 → 500。
    let served: string;
    let out: AiGenerateOutput;
    try {
      ({ provider: served, out } = await this.invokeWithFailover(
        defaultName,
        defaultModel,
        tier,
        { system: p.system, prompt: p.prompt, maxTokens: p.maxTokens },
        featureTimeoutMs(feature),
      ));
      try {
        validate?.(out.text);
      } catch (validationError) {
        await this.settle(ctx, feature, `${served}:${out.model}`, out.tokensIn, out.tokensOut, 0,
          estimateCostMicroUsd(served, tier, out.tokensIn, out.tokensOut, out.model), reserved);
        throw validationError;
      }
    } catch (e) {
      // 调用失败:退还预留(失败不计费),再上抛。
      await this.refundReservation(ctx.tenantId, reserved);
      throw e;
    }
    const tokensIn = Math.max(0, out.tokensIn | 0);
    const tokensOut = Math.max(0, out.tokensOut | 0);
    const recordedModel = `${served}:${out.model}`;

    // 4) credits(token 公式)+ 成本(pricing 单一事实源,按真正服务的 provider+档位)。
    const creditsPer1k = await this.appConfig.resolveCreditsPer1k();
    const multiplier = MULTIPLIER_BY_TIER[tier] ?? 1;
    const creditsConsumed = Math.max(
      0,
      Math.ceil(((tokensIn + tokensOut) / 1000) * creditsPer1k * multiplier),
    );
    const costMicroUsd = estimateCostMicroUsd(served, tier, tokensIn, tokensOut, out.model);

    // 5) 原子结算(退还预留 → 按真实用量条件扣减,消除并发少扣)。
    const settled = await this.settle(
      ctx,
      feature,
      recordedModel,
      tokensIn,
      tokensOut,
      creditsConsumed,
      costMicroUsd,
      reserved,
    );

    // 6) 写缓存(可缓存功能 + 非空文本;按默认家 key 存,后续相同输入秒回)。
    if (cacheKey && out.text && out.text.trim()) {
      this.cache.set(cacheKey, {
        text: out.text,
        tokensIn,
        tokensOut,
        recordedModel,
        tier,
      });
    }

    // 扣费结算后:跨阈值才发告警(fire-and-forget)。
    this.maybeAlertLowCredits(ctx.tenantId, settled.before, settled.after);

    return {
      result: { text: out.text, tokensIn, tokensOut },
      usage: settled.usage,
    };
  }

  // ============================================================
  // 流式:与 run 同口径计量,但逐 token 经 onDelta 吐出。
  //   - 调用前查额度(不足 → 402)。
  //   - failover:首 token 前可切下一家重试;已开始吐字后失败 → 结束(不重复吐、不再切家)。
  //   - 完成:按真实累计 usage 走与 run 一致的原子结算(token 公式 + 同档倍率)。
  //   - 取消(AbortError):按「已生成 token」结算(生成多少扣多少),记一条 usage。
  //   - 缓存:流式不读/不写缓存(简单起见;额度门照走)。
  // ============================================================
  async runStream(
    ctx: TenantContext,
    feature: AiFeature,
    buildPrompt: () => AiPrompt,
    onDelta: OnDelta,
    signal?: AbortSignal,
  ): Promise<AiStreamOutput> {
    // 1) 额度门(与 run 一致:不足先 402,别先烧模型)。
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: { aiCredits: true },
    });
    if (!tenant || tenant.aiCredits <= 0) {
      throw new HttpException('AI 额度不足,请联系充值', 402);
    }

    const tier = TIER_BY_FEATURE[feature];
    const defaultName = await this.appConfig.resolveDefaultProvider();
    const defaultProvider = this.registry.get(defaultName);
    const defaultModel =
      (await this.appConfig.resolveModel(defaultProvider.name)) ??
      defaultProvider.modelFor(tier);
    const p = buildPrompt();
    p.maxTokens ??= 2000;

    // 1b) 预留(并发闸,与 run 一致):模型调用前原子扣估算额度,抢不到 → 402。
    const est = await this.estimateReserveCredits(tier, p);
    const reserved = await this.reserveCredits(ctx.tenantId, est);
    if (!reserved) {
      throw new HttpException('AI 额度不足,请联系充值', 402);
    }

    // 2) 流式调用 + 首 token 前 failover。
    let served: string;
    let out: AiGenerateOutput;
    let cancelled: boolean;
    try {
      ({ provider: served, out, cancelled } = await this.streamWithFailover(
        defaultName,
        defaultModel,
        tier,
        { system: p.system, prompt: p.prompt, maxTokens: p.maxTokens },
        featureTimeoutMs(feature),
        onDelta,
        signal,
      ));
    } catch (e) {
      // 流式硬失败(首 token 前 failover 耗尽等):退还预留(失败不计费),再上抛。
      await this.refundReservation(ctx.tenantId, reserved);
      throw e;
    }

    const tokensIn = Math.max(0, out.tokensIn | 0);
    const tokensOut = Math.max(0, out.tokensOut | 0);
    const recordedModel = `${served}:${out.model}`;

    // 3) 计量:与 run 完全一致(token 公式 + 同档倍率 + 同成本表)。
    //    取消时 out.tokensOut 已是「已生成」近似值 → 自然按已生成结算(不白嫖、不多扣)。
    const creditsPer1k = await this.appConfig.resolveCreditsPer1k();
    const multiplier = MULTIPLIER_BY_TIER[tier] ?? 1;
    const creditsConsumed = Math.max(
      0,
      Math.ceil(((tokensIn + tokensOut) / 1000) * creditsPer1k * multiplier),
    );
    const costMicroUsd = estimateCostMicroUsd(served, tier, tokensIn, tokensOut, out.model);

    // 4) 原子结算(与 run 同一 settle:退还预留 → 扣费 + AiUsage + AiCreditTxn)。
    const settled = await this.settle(
      ctx,
      feature,
      recordedModel,
      tokensIn,
      tokensOut,
      creditsConsumed,
      costMicroUsd,
      reserved,
    );
    this.maybeAlertLowCredits(ctx.tenantId, settled.before, settled.after);

    return { text: out.text, cancelled, usage: settled.usage };
  }

  // 流式 failover:与 invokeWithFailover 同策略,但「首 token 后」绝不切家/不重试——
  // 因为已开始向客户端吐字,重来会重复吐。用 started 标记:任一家一旦吐出第一段,
  // 该次失败即原样上抛(由 runStream 结束并按已吐 token 结算),不再尝试下一家。
  // 取消(AbortError)同理:不视为可切家的错误,直接归一为「取消」由上层按已生成结算。
  private async streamWithFailover(
    defaultName: string,
    defaultModel: string,
    tier: AiModelTier,
    p: { system?: string; prompt: string; maxTokens?: number },
    timeoutMs: number | undefined,
    onDelta: OnDelta,
    signal?: AbortSignal,
  ): Promise<{
    provider: string;
    out: AiGenerateOutput;
    cancelled: boolean;
  }> {
    const chain = this.registry.failoverChain(defaultName);
    let lastErr: unknown;

    for (let i = 0; i < chain.length; i++) {
      const provider = chain[i];
      const { key } = await this.appConfig.resolveKey(provider.name);
      if (i > 0 && !key) continue;

      const model =
        i === 0
          ? defaultModel
          : (await this.appConfig.resolveModel(provider.name)) ??
            provider.modelFor(tier);

      const params: AiGenerateParams = {
        model,
        system: p.system,
        prompt: p.prompt,
        maxTokens: p.maxTokens,
        apiKey: key ?? undefined,
      };

      // 本家是否已吐出过第一段(吐字后不可切家/不可重试)。
      let started = false;
      // 已吐累计(供「吐字中途取消/失败」时按量结算的兜底)。
      let emitted = '';
      const wrappedDelta: OnDelta = (chunk) => {
        started = true;
        emitted += chunk;
        onDelta(chunk);
      };

      // 单次调用(无 resilience 重试)——流式下「吐字后重来」会重复吐,故本家只调一次;
      // 「首 token 前」的兜底交给 failover 链(切下一家),这是流式下唯一安全的重试形态。
      // 超时:用 AbortController 限时,并把「客户端断开 signal」合并进去(任一触发即停)。
      try {
        const timer = new AbortController();
        const to =
          timeoutMs && timeoutMs > 0
            ? setTimeout(() => timer.abort(), timeoutMs)
            : null;
        const merged = mergeSignals(timer.signal, signal);
        let out: AiGenerateOutput;
        try {
          out = provider.generateStream
            ? await provider.generateStream({ ...params, signal: merged }, wrappedDelta)
            : await simulateStream(provider, { ...params, signal: merged }, wrappedDelta);
        } finally {
          if (to) clearTimeout(to);
        }
        // simulateStream 中途取消会「返回已吐部分」而非抛错;此时 signal 已 aborted → 标记取消。
        if (signal?.aborted) {
          return { provider: provider.name, out, cancelled: true };
        }
        return { provider: provider.name, out, cancelled: false };
      } catch (err) {
        // 客户端取消 / 外部 abort:按已生成结算,不切家、不报错。
        if (isAbort(err) && signal?.aborted) {
          return {
            provider: provider.name,
            out: {
              text: emitted,
              tokensIn: estimateStreamTokens(p.system, p.prompt),
              tokensOut: Math.max(0, Math.ceil(emitted.length / 4)),
              model,
            },
            cancelled: true,
          };
        }
        // 已开始吐字:不切家(避免重复吐)。结束并按已吐 token 结算。
        if (started) {
          this.logger.warn(
            `AI 流式 ${provider.name} 吐字中途失败,结束(按已生成结算): ${
              err instanceof Error ? err.message : 'unknown'
            }`,
          );
          return {
            provider: provider.name,
            out: {
              text: emitted,
              tokensIn: estimateStreamTokens(p.system, p.prompt),
              tokensOut: Math.max(0, Math.ceil(emitted.length / 4)),
              model,
            },
            cancelled: false,
          };
        }
        // 首 token 前失败:记录并尝试下一家。
        lastErr = err;
        this.logger.warn(
          `AI 流式 provider ${provider.name} 首 token 前失败,尝试下一家: ${
            err instanceof Error ? err.message : 'unknown'
          }`,
        );
      }
    }
    this.logger.error('AI 流式全部 provider 调用失败');
    throw lastErr instanceof Error ? lastErr : new Error('AI 调用失败');
  }

  // 调模型 + failover:默认家在前,其余「有 key」的家依次兜底;每家走 callWithResilience(超时+重试)。
  // stub 模式(全程无 key)也照样跑:默认家 stub 不抛错 → 一次成功,行为不变。
  private async invokeWithFailover(
    defaultName: string,
    defaultModel: string,
    tier: AiModelTier,
    p: { system?: string; prompt: string; maxTokens?: number },
    timeoutMs?: number,
  ): Promise<{ provider: string; out: AiGenerateOutput }> {
    const chain = this.registry.failoverChain(defaultName);
    let lastErr: unknown;

    for (let i = 0; i < chain.length; i++) {
      const provider = chain[i];
      const { key } = await this.appConfig.resolveKey(provider.name);
      // 默认家始终尝试(无 key 时走 stub,保证本地/CI 可跑);
      // 回退家仅在「有 key」时才尝试(无 key 的回退家走 stub 没意义,跳过)。
      if (i > 0 && !key) continue;

      // 模型:默认家用已解析的 defaultModel;回退家用其 DB 模型或代码默认档位。
      const model =
        i === 0
          ? defaultModel
          : (await this.appConfig.resolveModel(provider.name)) ??
            provider.modelFor(tier);

      const params: AiGenerateParams = {
        model,
        system: p.system,
        prompt: p.prompt,
        maxTokens: p.maxTokens,
        apiKey: key ?? undefined,
      };

      try {
        const out = await callWithResilience(
          this.resilience,
          this.logger,
          provider.name,
          async (signal) => {
            await this.assertTaskActive();
            return provider.generate({ ...params, signal: mergeSignals(signal, this.taskContext.getStore()?.signal) });
          },
          { timeoutMs },
        );
        if (i > 0) {
          this.logger.warn(`AI failover:已降级到 ${provider.name}`);
        }
        return { provider: provider.name, out };
      } catch (err) {
        lastErr = err;
        this.logger.warn(
          `AI provider ${provider.name} 调用失败(重试已耗尽),尝试下一家: ${
            err instanceof Error ? err.message : 'unknown'
          }`,
        );
      }
    }
    // 全链路失败:抛通用错误(不泄漏内部),由调用方决定如何呈现。
    this.logger.error('AI 全部 provider 调用失败');
    throw lastErr instanceof Error ? lastErr : new Error('AI 调用失败');
  }

  // 原子结算:条件扣减(不少扣、不为负)+ 建 AiUsage + 建 AiCreditTxn(consume)。
  // 只从 ctx.tenantId 扣。actual 为真实扣减额(余额不足时扣到 0)。
  private async settle(
    ctx: TenantContext,
    feature: AiFeature,
    recordedModel: string,
    tokensIn: number,
    tokensOut: number,
    wantCredits: number,
    costMicroUsd: number,
    reserved?: string,
  ): Promise<{ usage: AiRunUsage; before: number; after: number }> {
    const want = Math.max(0, Math.ceil(wantCredits));
    return this.prisma.$transaction(async (tx) => {
      // 若模型调用前已预留额度,先在同一事务内退还,再按真实 want 扣减:
      // 净扣减额 == 无预留时的正常单次扣减,且 before 恢复为预留前余额(供告警阈值判断)。
      // 预留仅作并发闸(抢不到的已在调用前 402),不改变最终计费口径。
      if (reserved) {
        const reservation = await tx.aiCreditReservation.findFirst({ where: { id: reserved, tenantId: ctx.tenantId } });
        if (!reservation) throw new HttpException('AI 预留记录不存在', 409);
        const claimed = await tx.aiCreditReservation.updateMany({
          where: { id: reserved, tenantId: ctx.tenantId, status: 'RESERVED' }, data: { status: 'SETTLED' },
        });
        if (!claimed.count) throw new HttpException('AI 请求已结算或退还，请查询原结果', 409);
        await tx.tenant.update({ where: { id: ctx.tenantId }, data: { aiCredits: { increment: reservation.amount } } });
        await tx.aiCreditTxn.create({ data: { tenantId: ctx.tenantId, delta: reservation.amount, reason: 'release', ref: reserved } });
      }
      const { actual, before, after } = await this.atomicDeduct(
        tx,
        ctx.tenantId,
        want,
      );

      const created = await tx.aiUsage.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          feature,
          model: recordedModel,
          tokensIn,
          tokensOut,
          creditsConsumed: actual,
          costMicroUsd,
        },
      });

      if (reserved) await tx.aiCreditReservation.update({ where: { id: reserved }, data: { usageId: created.id } });
      if (actual > 0) {
        await tx.aiCreditTxn.create({
          data: {
            tenantId: ctx.tenantId,
            delta: -actual,
            reason: 'consume',
            ref: created.id,
          },
        });
      }

      return {
        usage: {
          id: created.id,
          feature,
          model: recordedModel,
          tokensIn,
          tokensOut,
          creditsConsumed: actual,
          costMicroUsd,
        } as AiRunUsage,
        before,
        after,
      };
    });
  }

  // 生图:单次调用,带服务端超时,但【绝不重试、不 failover】。
  // 生图有副作用(后续会建 MediaAsset + chargeFlat),重试 = 重复建资产 + 重复扣费,
  // 因此这里硬编码 retries=0,且只用固定的 gemini 图模型(不进 failover 链)。
  // 一次失败就如实抛错,由调用方在「未建资产、未扣费」前终止。
  // 服务端超时(默认 120s,env AI_IMAGE_TIMEOUT_MS 可调)用于快速失败,
  // 避免请求长时间挂起诱发上游客户端重发 → 二次执行(+2 资产/双扣)。
  async generateImageOnce(
    prompt: string,
    apiKey?: string,
  ): Promise<AiImageOutput> {
    return callWithResilience(
      this.resilience,
      this.logger,
      'gemini-image',
      (signal) => this.gemini.generateImage(prompt, apiKey, signal),
      { timeoutMs: imageTimeoutMs(), retries: 0 },
    );
  }

  // 固定价格调用必须在命中 provider 前预留全额。这里不能复用
  // reserveCredits 的“余额不足时扣到 0”语义，否则低余额请求仍会烧外部成本。
  async reserveFlat(ctx: TenantContext, credits: number): Promise<string> {
    return this.reserveCredits(ctx.tenantId, credits);
  }

  async refundFlatReservation(ctx: TenantContext, reservationId: string): Promise<void> {
    await this.refundReservation(ctx.tenantId, reservationId);
  }

  // 按张计价的固定扣费(生图等):不走 token 公式。
  // 调用方先 reserveFlat 全额预留，再完成产出并用 reserved 原子结算；
  // 结算会记 AiUsage + AiCreditTxn，失败则由调用方退还预留。
  async chargeFlat(
    ctx: TenantContext,
    feature: AiFeature,
    model: string,
    credits: number,
    reserved?: string,
  ): Promise<AiRunUsage> {
    // 复用原子结算:固定 credits、tokens/cost=0(按张计价不走 token 公式)。
    const settled = await this.settle(
      ctx,
      feature,
      model,
      0,
      0,
      credits,
      feature === 'image' ? estimateImageCostMicroUsd(model) : 0,
      reserved,
    );
    this.maybeAlertLowCredits(ctx.tenantId, settled.before, settled.after);
    return settled.usage;
  }

  // 调用前额度门:不足 → 402(供 image / chat 在烧成本/产出前拦截)。
  async assertHasCredits(ctx: TenantContext): Promise<void> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: { aiCredits: true },
    });
    if (!tenant || tenant.aiCredits <= 0) {
      throw new HttpException('AI 额度不足,请联系充值', 402);
    }
  }

  // 只读查额度(chat 防滥用用:不足时给友好 reply,不抛 402 暴露内部)。
  async hasCredits(ctx: TenantContext): Promise<boolean> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: { aiCredits: true },
    });
    return !!tenant && tenant.aiCredits > 0;
  }
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// AbortError 识别(fetch/超时/客户端断开统一以 name==='AbortError' 抛出)。
function isAbort(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

// 合并多个 AbortSignal:任一触发即 abort 返回的 signal。用于把「超时」与「客户端断开」并起来。
function mergeSignals(...signals: (AbortSignal | undefined)[]): AbortSignal {
  const valid = signals.filter((s): s is AbortSignal => !!s);
  if (valid.length === 1) return valid[0];
  const controller = new AbortController();
  for (const s of valid) {
    if (s.aborted) {
      controller.abort();
      break;
    }
    s.addEventListener('abort', () => controller.abort(), { once: true });
  }
  return controller.signal;
}

// 流式 tokensIn 估算兜底(取消/中途失败、usageMetadata 缺失时用):约 4 字符/token。
function estimateStreamTokens(system: string | undefined, prompt: string): number {
  return Math.max(1, Math.ceil(((system ?? '').length + prompt.length) / 4));
}
