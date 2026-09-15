import { Injectable } from '@nestjs/common';
import type { BackgroundJob } from '@prisma/client';

export type JobHandler = (job: BackgroundJob, signal: AbortSignal) => Promise<void>;

/** Feature modules register handlers without introducing worker/module cycles. */
@Injectable()
export class JobHandlerRegistry {
  private readonly handlers = new Map<string, JobHandler>();

  register(type: string, handler: JobHandler): void {
    if (this.handlers.has(type)) throw new Error(`Duplicate job handler: ${type}`);
    this.handlers.set(type, handler);
  }

  get(type: string): JobHandler | undefined { return this.handlers.get(type); }
}
