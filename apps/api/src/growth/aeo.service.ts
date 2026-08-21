import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JobQueueService } from '../jobs/job-queue.service';
import { AiGateway, type AiPrompt } from '../ai/ai.gateway';
import { GscService } from './gsc.service';
import { AeoClient, ENGINE_PROVIDES_LINKS, type AeoEngineId } from './aeo.client';
import { matchAnswer } from './aeo-match';
import type { TenantContext } from '../common/contract.types';
import type {
  AeoConfigDto,
  UpdateAeoConfigDto,
  AeoQuestionDto,
  AeoObservationDto,
  AeoOverviewDto,
  AeoEngineSummaryDto,
  SuggestAeoQuestionsResultDto,
} from './growth.types';

// AI 引擎收录(增长第四期)。
//
// 做法是**主动探测**:拿采购商真会问的问题去问各引擎,记录你有没有出现。
// 这不是统计,是抽样 —— 同一个问题问两次答案可能不同。所以所有对外表述
// 都按"最近一次探测"来,不做百分比外推,不承诺覆盖率。
//
// 最要紧的一条纪律:**绝不把各引擎合成一个"AI 收录率"**。
// Claude 不返回 URL,在它上面永远测不出"被引用";把它和 Perplexity 平均,
// 得到的数字既不能解释也不能行动,纯属自欺。所以本文件里没有任何跨引擎聚合。

const ENGINE_LABEL: Record<AeoEngineId, string> = {
  PERPLEXITY: 'Perplexity',
  OPENAI: 'ChatGPT',
  CLAUDE: 'Claude',
};

// 每租户问题数上限。每个问题 × 每个引擎都是一次真实付费调用,
// 上限压低是成本纪律 —— 也逼着老板只问真正重要的问题。
const MAX_QUESTIONS = 12;
// 一次自动建议最多加几个。
const MAX_SUGGEST_PER_RUN = 5;
const QUESTION_MAX_LEN = 300;

function toObservation(row: any): AeoObservationDto {
  return {
    engine: row.engine,
    outcome: row.outcome,
    citedUrl: row.citedUrl ?? undefined,
    competitors: (row.competitors as string[]) ?? [],
    snippet: row.snippet ?? undefined,
    errorMessage: row.errorMessage ?? undefined,
    checkedAt: row.checkedAt.toISOString(),
  };
}

@Injectable()
export class AeoService {
  private readonly logger = new Logger(AeoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobQueueService,
    private readonly gateway: AiGateway,
    private readonly gsc: GscService,
    private readonly client: AeoClient,
  ) {}

  // ======================================================================
  // 配置
  // ======================================================================

  async getConfig(ctx: TenantContext): Promise<AeoConfigDto> {
    const row = await this.prisma.aeoConfig.findUnique({
      where: { tenantId: ctx.tenantId },
    });
    return {
      // 默认关闭:每次探测都是真金白银的外部调用,不该替客户默认开销。
      enabled: row?.enabled ?? false,
      engines: this.resolveEngines(row?.engines),
      brandTerms: ((row?.brandTerms as string[]) ?? []).filter(Boolean),
      lastRunAt: row?.lastRunAt?.toISOString(),
      blockedReason: await this.blockedReason(ctx.tenantId),
    };
  }

  // 探测需要一个能被 AI 引用的公开域名 —— 没有域名就没有"被引用"可言。
  private async blockedReason(tenantId: string): Promise<string | undefined> {
    const host = await this.siteHost(tenantId);
    if (!host) {
      return '需要先绑定并启用自定义域名，AI 引用的是你的网址。';
    }
    return undefined;
  }

  private async siteHost(tenantId: string): Promise<string | null> {
    const domain = await this.prisma.domain.findFirst({
      where: { tenantId, status: 'ACTIVE' },
      select: { hostname: true },
      orderBy: { createdAt: 'asc' },
    });
    return domain?.hostname ?? null;
  }

  private resolveEngines(raw: unknown): AeoEngineId[] {
    const all = this.client.availableEngines();
    if (!Array.isArray(raw) || raw.length === 0) return all;
    const set = new Set(all);
    const picked = raw.filter((e): e is AeoEngineId => typeof e === 'string' && set.has(e as AeoEngineId));
    return picked.length ? picked : all;
  }

  async updateConfig(ctx: TenantContext, dto: UpdateAeoConfigDto): Promise<AeoConfigDto> {
    if (dto.enabled === true) {
      const reason = await this.blockedReason(ctx.tenantId);
      if (reason) throw new BadRequestException(reason);
    }
    const data: Prisma.AeoConfigUncheckedCreateInput = { tenantId: ctx.tenantId };
    if (dto.enabled !== undefined) data.enabled = dto.enabled;
    if (dto.engines !== undefined) {
      const all = new Set(this.client.availableEngines());
      const bad = dto.engines.filter((e) => !all.has(e as AeoEngineId));
      if (bad.length) throw new BadRequestException(`不支持的引擎:${bad.join(', ')}`);
      data.engines = dto.engines as unknown as Prisma.InputJsonValue;
    }
    if (dto.brandTerms !== undefined) {
      const terms = dto.brandTerms.map((t) => t.trim()).filter(Boolean).slice(0, 10);
      data.brandTerms = terms as unknown as Prisma.InputJsonValue;
    }
    const { tenantId: _omit, ...update } = data;
    await this.prisma.aeoConfig.upsert({
      where: { tenantId: ctx.tenantId },
      create: data,
      update,
    });
    return this.getConfig(ctx);
  }

  // ======================================================================
  // 问题
  // ======================================================================

  async listQuestions(ctx: TenantContext): Promise<AeoQuestionDto[]> {
    const rows = await this.prisma.aeoQuestion.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'desc' },
      include: {
        // 每个引擎只取最近一次 —— 探测是抽样,展示"最近一次"最诚实。
        observations: { orderBy: { checkedAt: 'desc' }, take: 20 },
      },
    });
    return rows.map((q) => {
      const seen = new Set<string>();
      const latest: AeoObservationDto[] = [];
      for (const o of q.observations) {
        if (seen.has(o.engine)) continue;
        seen.add(o.engine);
        latest.push(toObservation(o));
      }
      return {
        id: q.id,
        text: q.text,
        sourceQuery: q.sourceQuery ?? undefined,
        enabled: q.enabled,
        createdAt: q.createdAt.toISOString(),
        latest,
      };
    });
  }

  async addQuestion(ctx: TenantContext, text: string): Promise<AeoQuestionDto> {
    const t = (text ?? '').trim().slice(0, QUESTION_MAX_LEN);
    if (t.length < 5) throw new BadRequestException('问题太短了');
    const count = await this.prisma.aeoQuestion.count({ where: { tenantId: ctx.tenantId } });
    if (count >= MAX_QUESTIONS) {
      throw new ConflictException(
        `最多 ${MAX_QUESTIONS} 个问题。每个问题每轮都要问一遍所有引擎，先删掉不重要的再加。`,
      );
    }
    try {
      const row = await this.prisma.aeoQuestion.create({
        data: { tenantId: ctx.tenantId, text: t },
      });
      return {
        id: row.id,
        text: row.text,
        enabled: row.enabled,
        createdAt: row.createdAt.toISOString(),
        latest: [],
      };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('这个问题已经加过了');
      }
      throw e;
    }
  }

  async deleteQuestion(ctx: TenantContext, id: string): Promise<void> {
    const row = await this.prisma.aeoQuestion.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('问题不存在');
    await this.prisma.aeoQuestion.delete({ where: { id } });
  }

  // 从机会词自动生成采购商真会问的问题。
  // 老板不会自己想"该问 AI 什么",这一步不自动化就等于没做。
  async suggestQuestions(ctx: TenantContext): Promise<SuggestAeoQuestionsResultDto> {
    const existing = await this.prisma.aeoQuestion.findMany({
      where: { tenantId: ctx.tenantId },
      select: { text: true, sourceQuery: true },
    });
    if (existing.length >= MAX_QUESTIONS) {
      return { created: 0, note: `已经有 ${existing.length} 个问题了，先删掉不重要的再加。` };
    }

    let opportunities: { query: string }[] = [];
    try {
      opportunities = await this.gsc.opportunities(ctx, { minImpressions: 10, limit: 20 });
    } catch {
      // 没接搜索数据时不算错误,只是生成不了 —— 说清楚就行。
    }
    if (opportunities.length === 0) {
      return {
        created: 0,
        note: '还没有可用的搜索关键词。先接入搜索数据，或者自己手动加几个问题。',
      };
    }

    const usedQueries = new Set(existing.map((e) => e.sourceQuery).filter(Boolean));
    const fresh = opportunities
      .filter((o) => !usedQueries.has(o.query))
      .slice(0, Math.min(MAX_SUGGEST_PER_RUN, MAX_QUESTIONS - existing.length));
    if (fresh.length === 0) {
      return { created: 0, note: '现有关键词都已经生成过问题了。' };
    }

    let created = 0;
    for (const opp of fresh) {
      const build = (): AiPrompt => ({
        system:
          '你要把一个搜索关键词改写成"采购商真的会向 AI 助手提出的问题"。\n' +
          '要求:用第一人称的自然提问,像一个正在找供应商的采购经理会打的字;' +
          '不要出现任何具体公司名或品牌名(那会污染探测结果 —— 我们要测的是' +
          'AI 会不会**自发**推荐,而不是被提示后会不会提到);\n' +
          '只返回问题本身一句话,不要解释、不要引号。',
        prompt:
          `关键词:${opp.query}\n` +
          `<<META>>${JSON.stringify({ feature: 'topic', industry: opp.query, count: 1 })}<</META>>`,
        maxTokens: 200,
      });

      // 兜底问法:模型不可用时也要能出一个可用问题,不能整个功能卡住。
      let text = `Who are reliable suppliers for ${opp.query}?`;
      try {
        const { result } = await this.gateway.run(ctx, 'topic', build);
        const raw = (result.text ?? '').trim();
        // stub 走 topic 分支会返回 JSON,这里只取纯文本形态;
        // 拿不到就用兜底问法,不让一次解析失败挡住整批。
        if (raw && !raw.startsWith('{') && !raw.startsWith('[')) {
          text = raw.split('\n')[0].replace(/^["']|["']$/g, '').slice(0, QUESTION_MAX_LEN);
        }
      } catch (e) {
        this.logger.warn(`生成探测问题失败(${opp.query}):${(e as Error).message}`);
      }

      try {
        await this.prisma.aeoQuestion.create({
          data: { tenantId: ctx.tenantId, text, sourceQuery: opp.query },
        });
        created += 1;
      } catch (e) {
        // 撞唯一键 = 已有同样的问题,跳过即可。
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      }
    }
    return { created };
  }

  // ======================================================================
  // 探测
  // ======================================================================

  // 手动触发一轮。真正的探测在队列里跑 —— 十几次外部调用挂在请求里会超时。
  async runNow(ctx: TenantContext): Promise<{ queued: number }> {
    const reason = await this.blockedReason(ctx.tenantId);
    if (reason) throw new BadRequestException(reason);
    return { queued: await this.enqueueRun(ctx.tenantId) };
  }

  async enqueueRun(tenantId: string): Promise<number> {
    const questions = await this.prisma.aeoQuestion.findMany({
      where: { tenantId, enabled: true },
      select: { id: true },
    });
    if (questions.length === 0) return 0;

    const cfg = await this.prisma.aeoConfig.findUnique({ where: { tenantId } });
    const engines = this.resolveEngines(cfg?.engines);
    const day = new Date().toISOString().slice(0, 10);

    let n = 0;
    for (const q of questions) {
      for (const engine of engines) {
        await this.jobs.enqueue({
          type: 'growth.aeo-probe',
          payload: { tenantId, questionId: q.id, engine, day },
          // 一天一次:同一天重复触发直接被幂等键挡掉,不重复烧钱。
          idempotencyKey: `growth.aeo-probe:${q.id}:${engine}:${day}`,
          tenantId,
          maxAttempts: 2,
        });
        n += 1;
      }
    }
    await this.prisma.aeoConfig.upsert({
      where: { tenantId },
      create: { tenantId, lastRunAt: new Date() },
      update: { lastRunAt: new Date() },
    });
    return n;
  }

  // 单次探测(后台任务调用)。
  async runProbe(tenantId: string, questionId: string, engine: AeoEngineId): Promise<void> {
    const question = await this.prisma.aeoQuestion.findFirst({
      where: { id: questionId, tenantId },
    });
    if (!question || !question.enabled) return;

    const host = await this.siteHost(tenantId);
    if (!host) return;

    const cfg = await this.prisma.aeoConfig.findUnique({ where: { tenantId } });
    const brandTerms = ((cfg?.brandTerms as string[]) ?? []).filter(Boolean);
    const site = await this.prisma.site.findFirst({
      where: { tenantId },
      select: { name: true },
    });
    // 站点名默认也当品牌词 —— 老板通常不会主动去填这一栏。
    const terms = [...brandTerms, site?.name ?? ''].filter(Boolean);

    const answer = await this.client.ask(engine, question.text, {
      host,
      brand: terms[0],
    });

    // 当天同问题同引擎只留一条。用当天零点做键,重跑就覆盖而不是堆积。
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);

    if (answer.error) {
      // 失败要与"没出现"分开记 —— 把限流读成"你没被收录"是假的坏消息。
      await this.upsertObservation(tenantId, questionId, engine, day, {
        outcome: 'ERROR',
        errorMessage: answer.error,
      });
      return;
    }

    const verdict = matchAnswer({
      answer: answer.answer,
      citations: answer.citations,
      siteHost: host,
      brandTerms: terms,
    });

    await this.upsertObservation(tenantId, questionId, engine, day, {
      outcome: verdict.outcome,
      citedUrl: verdict.citedUrl,
      competitors: verdict.competitors,
      // 保留节选供人工复查:判定是启发式的,不留复查余地的话错了没人会发现。
      snippet: answer.answer.slice(0, 800),
    });
  }

  private async upsertObservation(
    tenantId: string,
    questionId: string,
    engine: AeoEngineId,
    checkedAt: Date,
    data: {
      outcome: string;
      citedUrl?: string;
      competitors?: string[];
      snippet?: string;
      errorMessage?: string;
    },
  ): Promise<void> {
    const payload = {
      outcome: data.outcome as any,
      citedUrl: data.citedUrl ?? null,
      competitors: (data.competitors ?? []) as unknown as Prisma.InputJsonValue,
      snippet: data.snippet ?? null,
      errorMessage: data.errorMessage ?? null,
    };
    await this.prisma.aeoObservation.upsert({
      where: { questionId_engine_checkedAt: { questionId, engine: engine as any, checkedAt } },
      create: { tenantId, questionId, engine: engine as any, checkedAt, ...payload },
      update: payload,
    });
  }

  // ======================================================================
  // 报表
  // ======================================================================

  async overview(ctx: TenantContext): Promise<AeoOverviewDto> {
    const cfg = await this.prisma.aeoConfig.findUnique({
      where: { tenantId: ctx.tenantId },
    });
    const questions = await this.listQuestions(ctx);
    const engines = this.resolveEngines(cfg?.engines);

    // 逐引擎汇总。**刻意不提供跨引擎合计** ——
    // Claude 测不出 CITED 是引擎特性,合起来的数字既不能解释也不能行动。
    const summaries: AeoEngineSummaryDto[] = engines.map((engine) => {
      const obs = questions
        .map((q) => q.latest.find((o) => o.engine === engine))
        .filter((o): o is AeoObservationDto => !!o);
      return {
        engine,
        label: ENGINE_LABEL[engine],
        providesLinks: ENGINE_PROVIDES_LINKS[engine],
        live: this.client.isLive(engine),
        total: obs.length,
        cited: obs.filter((o) => o.outcome === 'CITED').length,
        mentioned: obs.filter((o) => o.outcome === 'MENTIONED').length,
        absent: obs.filter((o) => o.outcome === 'ABSENT').length,
        errored: obs.filter((o) => o.outcome === 'ERROR').length,
        lastCheckedAt: obs
          .map((o) => o.checkedAt)
          .sort()
          .at(-1),
      };
    });

    // AI 反复推荐、而你没出现的公司 —— 这一栏对老板最有说服力。
    const counter = new Map<string, number>();
    for (const q of questions) {
      for (const o of q.latest) {
        if (o.outcome === 'CITED' || o.outcome === 'MENTIONED') continue;
        for (const c of o.competitors) counter.set(c, (counter.get(c) ?? 0) + 1);
      }
    }
    const topCompetitors = [...counter.entries()]
      .map(([host, count]) => ({ host, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // 所有引擎都没出现的问题 —— 这些正是第二期该写的内容。
    const gapQuestionIds = questions
      .filter(
        (q) =>
          q.latest.length > 0 &&
          q.latest.every((o) => o.outcome === 'ABSENT'),
      )
      .map((q) => q.id);

    return {
      enabled: cfg?.enabled ?? false,
      blockedReason: await this.blockedReason(ctx.tenantId),
      lastRunAt: cfg?.lastRunAt?.toISOString(),
      engines: summaries,
      topCompetitors,
      gapQuestionIds,
    };
  }
}
