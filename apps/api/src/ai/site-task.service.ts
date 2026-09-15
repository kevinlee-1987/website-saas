import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Interval } from '@nestjs/schedule';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JobHandlerRegistry } from '../jobs/job-handler.registry';
import type { TenantContext } from '../common/contract.types';
import { SiteGenService } from './site-gen.service';
import { AiGateway } from './ai.gateway';
import type { AiSiteApplyRequestDto, AiSiteBriefRequestDto, AiSiteProposalsRequestDto } from './dto';

type Step = 'brief' | 'proposals' | 'apply';
type Input = AiSiteBriefRequestDto | AiSiteProposalsRequestDto | AiSiteApplyRequestDto;
const publicFields = { id: true, step: true, status: true, result: true, error: true, createdAt: true, updatedAt: true } as const;

@Injectable()
export class SiteTaskService implements OnModuleInit {
  private recoveryCursor: string | undefined;
  constructor(private readonly prisma: PrismaService, private readonly handlers: JobHandlerRegistry, private readonly site: SiteGenService, private readonly gateway: AiGateway) {}

  @Interval(60_000)
  async recoverFailedJobs() {
    const jobs = await this.prisma.backgroundJob.findMany({
      where: { type: 'ai.site', status: 'FAILED' }, select: { id: true, payload: true },
      orderBy: { id: 'asc' }, take: 100,
      ...(this.recoveryCursor ? { cursor: { id: this.recoveryCursor }, skip: 1 } : {}),
    });
    for (const job of jobs) {
      const id = String((job.payload as Prisma.JsonObject).taskId ?? '');
      const task = await this.prisma.aiGenerationTask.findUnique({ where: { id } });
      if (!task || task.status === 'SUCCEEDED') continue;
      await this.gateway.refundTask({ tenantId: task.tenantId, userId: task.userId, slug: '', role: 'ADMIN' }, id);
      await this.prisma.aiGenerationTask.updateMany({ where: { id, status: { in: ['RUNNING', 'PENDING'] } }, data: { status: 'FAILED', error: '任务未完成，额度已退还。请先检查可能已生成的草稿。' } });
    }
    this.recoveryCursor = jobs.length === 100 ? jobs[jobs.length - 1].id : undefined;
  }

  onModuleInit() {
    this.handlers.register('ai.site', async (job, signal) => {
      const id = String((job.payload as Prisma.JsonObject).taskId ?? '');
      const executionId = job.lockedBy ?? job.id;
      const task = await this.prisma.aiGenerationTask.findUniqueOrThrow({ where: { id } });
      if (task.status === 'SUCCEEDED' || task.status === 'FAILED') return;
      // An interrupted apply may already have created drafts. Never replay its writes blindly.
      if (task.status === 'RUNNING') {
        await this.prisma.aiGenerationTask.updateMany({ where: { id, status: 'RUNNING' }, data: { status: 'FAILED', error: '任务被中断，可能已生成部分草稿。请先检查页面、产品和文章，再联系管理员处理。' } });
        await this.gateway.refundTask({ tenantId: task.tenantId, userId: task.userId, slug: '', role: 'ADMIN' }, id);
        return;
      }
      const claimed = await this.prisma.aiGenerationTask.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'RUNNING', executionId } });
      if (!claimed.count) return;
      try {
        signal.throwIfAborted();
        const membership = await this.prisma.membership.findUnique({ where: { tenantId_userId: { tenantId: task.tenantId, userId: task.userId } }, include: { tenant: true } });
        if (!membership || !['ADMIN', 'OWNER'].includes(membership.role) || ['SUSPENDED', 'CANCELLED'].includes(membership.tenant.status)) throw new Error('账号权限或站点状态已改变，任务未执行');
        const ctx: TenantContext = { tenantId: task.tenantId, userId: task.userId, slug: membership.tenant.slug, role: membership.role };
        const input = task.input as unknown as Input;
        const result = await this.gateway.withTask<unknown>(id, executionId, signal, () => task.step === 'brief' ? this.site.siteBrief(ctx, input as AiSiteBriefRequestDto)
          : task.step === 'proposals' ? this.site.siteProposals(ctx, input as AiSiteProposalsRequestDto)
          : this.site.siteApply(ctx, input as AiSiteApplyRequestDto));
        signal.throwIfAborted();
        await this.prisma.aiGenerationTask.updateMany({ where: { id, executionId, status: 'RUNNING' }, data: { status: 'SUCCEEDED', result: JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue } });
      } catch (error) {
        await this.gateway.refundTask({ tenantId: task.tenantId, userId: task.userId, slug: '', role: 'ADMIN' }, id);
        await this.prisma.aiGenerationTask.updateMany({ where: { id, executionId, status: 'RUNNING' }, data: { status: 'FAILED', error: error instanceof Error ? error.message.slice(0, 500) : '生成失败，请重试' } });
        throw error;
      }
    });
  }

  async submit(ctx: TenantContext, step: Step, input: Input, requestKey: string) {
    if (!/^[a-zA-Z0-9_-]{16,100}$/.test(requestKey ?? '')) throw new BadRequestException('请提供有效的 Idempotency-Key');
    const fingerprint = createHash('sha256').update(JSON.stringify({ step, input })).digest('hex');
    const where = { tenantId_userId_requestKey: { tenantId: ctx.tenantId, userId: ctx.userId, requestKey } };
    const existing = await this.prisma.aiGenerationTask.findUnique({ where });
    if (existing) {
      if (existing.fingerprint !== fingerprint) throw new ConflictException('同一请求标识不能用于不同需求');
      return this.get(ctx, existing.id);
    }
    try {
      const task = await this.prisma.$transaction(async (tx) => {
        const created = await tx.aiGenerationTask.create({ data: { tenantId: ctx.tenantId, userId: ctx.userId, requestKey, fingerprint, step, input: JSON.parse(JSON.stringify(input)) as Prisma.InputJsonValue } });
        await tx.backgroundJob.create({ data: { tenantId: ctx.tenantId, type: 'ai.site', payload: { taskId: created.id }, idempotencyKey: `ai.site:${created.id}`, maxAttempts: 1 } });
        return created;
      });
      return this.get(ctx, task.id);
    } catch (error) {
      const concurrent = await this.prisma.aiGenerationTask.findUnique({ where });
      if (!concurrent) throw error;
      if (concurrent.fingerprint !== fingerprint) throw new ConflictException('同一请求标识不能用于不同需求');
      return this.get(ctx, concurrent.id);
    }
  }

  async get(ctx: TenantContext, id: string) {
    const task = await this.prisma.aiGenerationTask.findFirst({ where: { id, tenantId: ctx.tenantId, userId: ctx.userId }, select: publicFields });
    if (!task) throw new NotFoundException('任务不存在');
    return task;
  }

  async list(ctx: TenantContext) {
    return { items: await this.prisma.aiGenerationTask.findMany({ where: { tenantId: ctx.tenantId, userId: ctx.userId }, select: publicFields, orderBy: { createdAt: 'desc' }, take: 20 }) };
  }
}
