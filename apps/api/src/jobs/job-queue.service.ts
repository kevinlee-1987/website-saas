import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

interface EnqueueInput {
  type: string;
  payload?: Prisma.InputJsonValue;
  idempotencyKey?: string;
  tenantId?: string;
  resellerId?: string;
  maxAttempts?: number;
}

@Injectable()
export class JobQueueService {
  constructor(private readonly prisma: PrismaService) {}

  async enqueue(input: EnqueueInput) {
    if (input.idempotencyKey) {
      const existing = await this.prisma.backgroundJob.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (existing) {
        if (existing.type !== input.type) throw new ConflictException('Idempotency key belongs to another job type');
        return existing;
      }
    }
    try {
      return await this.prisma.backgroundJob.create({ data: { ...input, payload: input.payload ?? {} } });
    } catch (cause) {
      if (input.idempotencyKey) {
        const existing = await this.prisma.backgroundJob.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
        if (existing?.type === input.type) return existing;
      }
      throw cause;
    }
  }

  async list() {
    return {
      items: await this.prisma.backgroundJob.findMany({
        orderBy: { createdAt: 'desc' }, take: 200,
        select: {
          id: true, tenantId: true, resellerId: true, type: true, status: true,
          idempotencyKey: true, attempts: true, maxAttempts: true, runAt: true,
          lockedAt: true, lockedBy: true, lastError: true, completedAt: true,
          createdAt: true, updatedAt: true,
        },
      }),
    };
  }

  async retry(id: string) {
    const changed = await this.prisma.backgroundJob.updateMany({
      where: { id, status: 'FAILED' },
      data: { status: 'PENDING', attempts: 0, runAt: new Date(), lastError: null, lockedAt: null, lockedBy: null, completedAt: null },
    });
    if (changed.count !== 1) throw new NotFoundException('Job is not retryable');
    return this.prisma.backgroundJob.findUniqueOrThrow({ where: { id } });
  }
}
