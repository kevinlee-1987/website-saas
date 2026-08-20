import { Controller, Get, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { RELEASE, REQUIRED_MIGRATION } from './release';

// 健康检查(公开、免鉴权、免限流):供 PM2/Caddy/负载均衡/uptime 监控探测。
//   GET /health        liveness —— 进程存活即 200,不查 DB(快速探活)。
//   GET /health/ready  readiness —— 探 DB 连通;DB 不可用 → 503(供摘流/延迟接流)。
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  liveness() {
    return {
      status: 'ok',
      uptime: Math.round(process.uptime()),
      release: RELEASE,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  async readiness(@Res() res: Response): Promise<void> {
    try {
      const started = Date.now();
      await this.prisma.$queryRaw`SELECT 1`;
      const migrations = await this.prisma.$queryRaw<
        { migration_name: string }[]
      >`
        SELECT "migration_name"
        FROM "_prisma_migrations"
        WHERE "migration_name" = ${REQUIRED_MIGRATION}
          AND "finished_at" IS NOT NULL
          AND "rolled_back_at" IS NULL
        LIMIT 1
      `;
      if (migrations.length === 0) {
        res.status(503).json({
          status: 'unavailable',
          db: 'up',
          migration: 'missing',
          requiredMigration: REQUIRED_MIGRATION,
          release: RELEASE,
        });
        return;
      }
      res.status(200).json({
        status: 'ready',
        db: 'up',
        migration: 'up',
        requiredMigration: REQUIRED_MIGRATION,
        dbLatencyMs: Date.now() - started,
        release: RELEASE,
      });
    } catch {
      res.status(503).json({
        status: 'unavailable',
        db: 'down',
        migration: 'unknown',
        requiredMigration: REQUIRED_MIGRATION,
        release: RELEASE,
      });
    }
  }
}
