import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { JobQueueService } from '../jobs/job-queue.service';

// 定时发布:全局任务(跨租户),按 publishedAt 触发。
// 每分钟把所有 status='SCHEDULED' 且 publishedAt <= now 的 Post / Product / Page
// 翻成 PUBLISHED。只动这一种跃迁,不碰其它状态;publishedAt 保留(就是预定的到点时间)。
// 租户数据仍各自隔离(只改状态字段,不跨租户读写内容)。
@Injectable()
export class ScheduledPublishService {
  private readonly logger = new Logger(ScheduledPublishService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobQueueService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleCron(): Promise<void> {
    const minute = new Date();
    minute.setSeconds(0, 0);
    await this.jobs.enqueue({
      type: 'publish.scheduled',
      payload: { dueAt: minute.toISOString() },
      idempotencyKey: `publish.scheduled:${minute.toISOString()}`,
      maxAttempts: 5,
    });
  }

  // 可手动触发的纯逻辑方法(便于测试/手动跑),返回本次发布条数。
  async publishDue(now: Date = new Date()): Promise<{
    posts: number;
    products: number;
    pages: number;
  }> {
    const where = {
      status: 'SCHEDULED' as const,
      publishedAt: { lte: now },
    };

    const [posts, products, pages] = await this.prisma.$transaction([
      this.prisma.post.updateMany({
        where,
        data: { status: 'PUBLISHED' },
      }),
      this.prisma.product.updateMany({
        where,
        data: { status: 'PUBLISHED' },
      }),
      // Page 同样支持定时发布,此前漏发(只发了 post/product)→ 补上,口径统一。
      this.prisma.page.updateMany({
        where,
        data: { status: 'PUBLISHED' },
      }),
    ]);

    const total = posts.count + products.count + pages.count;
    if (total > 0) {
      this.logger.log(
        `本次发布 ${total} 条(post=${posts.count}, product=${products.count}, page=${pages.count})`,
      );
    }
    return { posts: posts.count, products: products.count, pages: pages.count };
  }
}
