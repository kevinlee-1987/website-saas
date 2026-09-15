import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { Prisma, type BackgroundJob } from '@prisma/client';
import { hostname } from 'node:os';
import { randomUUID } from 'node:crypto';
import { JobHandlerRegistry } from './job-handler.registry';
import { PrismaService } from '../prisma/prisma.service';
import { deliverEmail, type SendEmailInput } from '../notifications/email.transport';
import { ContentRevisionService } from '../content-revision/content-revision.service';
import { CustomTemplateService } from '../custom-template/custom-template.service';
import { CacheService } from '../common/cache/cache.service';
import { DerivativeService } from '../media/derivative.service';
import { GscService } from '../growth/gsc.service';
import { ContentPlanService } from '../growth/content-plan.service';
import { MonitorService } from '../growth/monitor.service';
import { AeoService } from '../growth/aeo.service';
import { AutopilotService } from '../growth/autopilot.service';
import { CdnPurgeService } from '../common/cache/cdn-purge.service';
import type { AeoEngineId } from '../growth/aeo.client';

@Injectable()
export class JobWorkerService {
  private busy = false;
  private readonly worker = `${hostname()}:${process.pid}`;
  private readonly logger = new Logger(JobWorkerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly revisions: ContentRevisionService,
    private readonly customTemplates: CustomTemplateService,
    private readonly cache: CacheService,
    private readonly derivatives: DerivativeService,
    private readonly gsc: GscService,
    private readonly contentPlan: ContentPlanService,
    private readonly monitor: MonitorService,
    private readonly aeo: AeoService,
    private readonly autopilot: AutopilotService,
    private readonly cdn: CdnPurgeService,
    private readonly handlers: JobHandlerRegistry,
  ) {}

  @Interval(500)
  async tick(): Promise<void> {
    if (this.busy || process.env.JOB_WORKER_DISABLED === '1') return;
    this.busy = true;
    try {
      const job = await this.claim();
      if (job) await this.run(job);
    } finally {
      this.busy = false;
    }
  }

  private claim(): Promise<BackgroundJob | null> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "BackgroundJob"
        WHERE (("status" = 'PENDING' AND "runAt" <= NOW())
          OR ("status" = 'RUNNING' AND "lockedAt" < NOW() - INTERVAL '5 minutes'))
        ORDER BY "runAt", "createdAt"
        FOR UPDATE SKIP LOCKED LIMIT 1
      `;
      if (!rows[0]) return null;
      return tx.backgroundJob.update({
        where: { id: rows[0].id },
        data: { status: 'RUNNING', lockedAt: new Date(), lockedBy: `${this.worker}:${randomUUID()}`, attempts: { increment: 1 } },
      });
    });
  }

  private async run(job: BackgroundJob): Promise<void> {
    const controller = new AbortController();
    const owned = { id: job.id, status: 'RUNNING' as const, lockedBy: job.lockedBy, attempts: job.attempts };
    let heartbeating = false;
    const heartbeat = setInterval(() => {
      if (heartbeating) return;
      heartbeating = true;
      void this.prisma.backgroundJob.updateMany({ where: owned, data: { lockedAt: new Date() } })
        .then((result) => { if (result.count !== 1) controller.abort(new Error('Job lease lost')); })
        .catch(() => controller.abort(new Error('Job lease heartbeat failed')))
        .finally(() => { heartbeating = false; });
    }, 30_000);
    heartbeat.unref();
    const timeout = setTimeout(() => controller.abort(new Error('Job execution deadline exceeded')), 15 * 60_000);
    timeout.unref();
    try {
      // Keep the lease until the handler actually stops. Promise.race alone would
      // retry a still-running, non-cancellable operation and duplicate effects.
      await this.execute(job, controller.signal);
      controller.signal.throwIfAborted();
      await this.prisma.backgroundJob.updateMany({
        where: owned,
        data: { status: 'SUCCEEDED', completedAt: new Date(), lockedAt: null, lockedBy: null, lastError: null },
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      // A deadline/lease failure may follow a remote side effect. Never
      // automatically replay that ambiguous attempt.
      const terminal = controller.signal.aborted || job.attempts >= job.maxAttempts;
      const delayMs = Math.min(60, 2 ** Math.max(0, job.attempts - 1)) * 1_000;
      await this.prisma.backgroundJob.updateMany({
        where: owned,
        data: {
          status: terminal ? 'FAILED' : 'PENDING', lastError: message.slice(0, 1_000),
          runAt: terminal ? job.runAt : new Date(Date.now() + delayMs), lockedAt: null, lockedBy: null,
        },
      });
      if (terminal) this.logger.error(`job failed id=${job.id}: ${message}`);
    } finally {
      clearInterval(heartbeat);
      clearTimeout(timeout);
    }
  }

  private async execute(job: BackgroundJob, signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    const handler = this.handlers.get(job.type);
    if (handler) return handler(job, signal);
    if (job.type === 'maintenance.noop') return;
    if (job.type === 'maintenance.fail') throw new Error('controlled maintenance failure');
    if (job.type === 'notification.email') {
      await deliverEmail(job.payload as unknown as SendEmailInput, signal, `job-${job.id}`);
      return;
    }
    if (job.type === 'media.derivatives') {
      const payload = job.payload as Prisma.JsonObject;
      const mediaAssetId = String(payload.mediaAssetId ?? '');
      if (!mediaAssetId) throw new Error('media.derivatives 缺少 mediaAssetId');
      try {
        await this.derivatives.generate(mediaAssetId);
      } catch (cause) {
        // 重试耗尽才落 FAILED,让后台看得见;未耗尽仍抛出交给队列退避重试。
        if (job.attempts >= job.maxAttempts) {
          await this.derivatives.setStatus(mediaAssetId, 'FAILED');
        }
        throw cause;
      }
      return;
    }
    if (job.type === 'growth.gsc-verify') {
      const payload = job.payload as Prisma.JsonObject;
      const tenantId = String(payload.tenantId ?? '');
      if (!tenantId) throw new Error('growth.gsc-verify 缺少 tenantId');
      try {
        await this.gsc.runVerify(tenantId);
      } catch (cause) {
        // 新站要等 Google 抓到 meta 标签,前几次失败是正常的;重试耗尽才落 FAILED,
        // 否则连接会永远停在 VERIFYING,后台看不出到底是"在等"还是"废了"。
        if (job.attempts >= job.maxAttempts) {
          await this.gsc.markVerifyFailed(tenantId);
        }
        throw cause;
      }
      return;
    }
    if (job.type === 'growth.gsc-sync') {
      const payload = job.payload as Prisma.JsonObject;
      const connectionId = String(payload.connectionId ?? '');
      const date = String(payload.date ?? '');
      if (!connectionId || !date) throw new Error('growth.gsc-sync 缺少 connectionId/date');
      await this.gsc.runSync(connectionId, date);
      return;
    }
    if (job.type === 'growth.draft-generate') {
      const payload = job.payload as Prisma.JsonObject;
      const tenantId = String(payload.tenantId ?? '');
      const candidateId = String(payload.candidateId ?? '');
      if (!tenantId || !candidateId) {
        throw new Error('growth.draft-generate 缺少 tenantId/candidateId');
      }
      try {
        await this.contentPlan.runGenerate(tenantId, candidateId);
      } catch (cause) {
        // 生成失败要让老板在后台看见,而不是选题永远停在"生成中"。
        // 但只在重试耗尽后才标 FAILED —— 额度不足、模型抖动这类都值得再试。
        if (job.attempts >= job.maxAttempts) {
          await this.prisma.topicCandidate.updateMany({
            where: { id: candidateId, tenantId },
            data: { status: 'FAILED', lastError: String((cause as Error)?.message ?? cause).slice(0, 500) },
          });
        }
        throw cause;
      }
      return;
    }
    if (job.type === 'growth.auto-publish') {
      const payload = job.payload as Prisma.JsonObject;
      const tenantId = String(payload.tenantId ?? '');
      const candidateId = String(payload.candidateId ?? '');
      if (!tenantId || !candidateId) {
        throw new Error('growth.auto-publish 缺少 tenantId/candidateId');
      }
      await this.contentPlan.runAutoPublish(tenantId, candidateId);
      return;
    }
    if (job.type === 'growth.monitor-check') {
      const payload = job.payload as Prisma.JsonObject;
      const tenantId = String(payload.tenantId ?? '');
      if (!tenantId) throw new Error('growth.monitor-check 缺少 tenantId');
      await this.monitor.runCheck(tenantId);
      return;
    }
    if (job.type === 'growth.aeo-probe') {
      const payload = job.payload as Prisma.JsonObject;
      const tenantId = String(payload.tenantId ?? '');
      const questionId = String(payload.questionId ?? '');
      const engine = String(payload.engine ?? '') as AeoEngineId;
      if (!tenantId || !questionId || !engine) {
        throw new Error('growth.aeo-probe 缺少 tenantId/questionId/engine');
      }
      await this.aeo.runProbe(tenantId, questionId, engine);
      return;
    }
    if (job.type === 'growth.autopilot') {
      const payload = job.payload as Prisma.JsonObject;
      const tenantId = String(payload.tenantId ?? '');
      if (!tenantId) throw new Error('growth.autopilot 缺少 tenantId');
      await this.autopilot.reconcile(tenantId);
      return;
    }
    if (job.type === 'cache.cdn-purge') {
      const payload = job.payload as Prisma.JsonObject;
      const tenantId = String(payload.tenantId ?? '');
      if (!tenantId) throw new Error('cache.cdn-purge 缺少 tenantId');
      await this.cdn.purgeTenant(tenantId);
      return;
    }
    if (job.type === 'publish.scheduled') {
      const payload = job.payload as Prisma.JsonObject;
      const dueAt = new Date(String(payload.dueAt));
      if (Number.isNaN(dueAt.getTime())) throw new Error('invalid scheduled publish dueAt');
      await this.publishScheduled(dueAt, signal);
      return;
    }
    throw new Error(`unsupported job type: ${job.type}`);
  }

  private async publishScheduled(dueAt: Date, signal?: AbortSignal): Promise<void> {
    const where = { status: 'SCHEDULED' as const, publishedAt: { lte: dueAt } };
    const [pages, products, posts] = await Promise.all([
      this.prisma.page.findMany({ where }),
      this.prisma.product.findMany({ where, include: { variants: true } }),
      this.prisma.post.findMany({ where, include: {
        categories: { select: { id: true } }, tags: { select: { id: true } },
      } }),
    ]);
    const failures: string[] = [];
    for (const [type, entities] of [['page', pages], ['product', products], ['post', posts]] as const) {
      for (const entity of entities) {
        signal?.throwIfAborted();
        try {
          // This background path bypasses the HTTP cache invalidation interceptor.
          await this.freeze(type, entity.id, entity.tenantId, dueAt);
          await this.cache.invalidateTenant(entity.tenantId);
        } catch (error) {
          failures.push(`${type}:${entity.id}`);
          this.logger.error(`scheduled publish failed ${type}:${entity.id}: ${String(error)}`);
        }
      }
    }
    // Retry the batch only after all independent items have had their chance.
    if (failures.length) throw new Error(`Scheduled publish failures: ${failures.join(', ').slice(0, 800)}`);
  }

  private async freeze(type: 'page' | 'product' | 'post', id: string, tenantId: string, dueAt: Date) {
    await this.prisma.$transaction(async (tx) => {
      const table = { page: 'Page', product: 'Product', post: 'Post' }[type];
      // Fixed whitelist for identifiers; ids remain bound SQL parameters. The
      // row lock serializes cancellation/editing with snapshot publication.
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM ${Prisma.raw(`"${table}"`)} WHERE "id" = ${id} AND "tenantId" = ${tenantId} FOR UPDATE`);
      const entity = type === 'page'
        ? await tx.page.findFirst({ where: { id, tenantId } })
        : type === 'product'
          ? await tx.product.findFirst({ where: { id, tenantId }, include: { variants: true } })
          : await tx.post.findFirst({ where: { id, tenantId }, include: { categories: { select: { id: true } }, tags: { select: { id: true } } } });
      if (!entity || entity.status !== 'SCHEDULED' || !entity.publishedAt || entity.publishedAt > dueAt) return;
      if ('deletedAt' in entity && entity.deletedAt) return;
      let published: any = entity;
      if (type === 'page' && 'renderMode' in entity && entity.renderMode === 'custom' && entity.customTemplateId) {
        const template = await tx.customTemplate.findFirst({ where: { id: entity.customTemplateId, isPublished: true } });
        if (template) published = { ...entity, customHtml: template.customHtml, customCss: template.customCss, customTemplateId: null };
      }
      const snapshot = this.revisions.snapshot(type, published);
      let version = entity.revisionVersion as number;
      if (version === 0) {
        const bumped = type === 'page'
          ? await tx.page.update({ where: { id: entity.id }, data: { revisionVersion: { increment: 1 } } })
          : type === 'product'
            ? await tx.product.update({ where: { id: entity.id }, data: { revisionVersion: { increment: 1 } } })
            : await tx.post.update({ where: { id: entity.id }, data: { revisionVersion: { increment: 1 } } });
        version = bumped.revisionVersion;
        await this.revisions.record(tx, { tenantId: entity.tenantId, entityType: type,
          entityId: entity.id, version, action: 'BASELINE', snapshot });
      }
      const data = { status: 'PUBLISHED' as const, publishedSlug: entity.slug,
        publishedSnapshot: snapshot, publishedRevisionVersion: version };
      if (type === 'page') await tx.page.update({ where: { id: entity.id }, data });
      else if (type === 'product') await tx.product.update({ where: { id: entity.id }, data });
      else await tx.post.update({ where: { id: entity.id }, data });
    });
  }
}
