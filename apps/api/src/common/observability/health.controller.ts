import { Controller, Get, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service';

// 健康检查(公开、免鉴权、免限流):供 PM2/Caddy/负载均衡/uptime 监控探测。
//   GET /health        liveness —— 进程存活即 200,不查 DB(快速探活)。
//   GET /health/ready  readiness —— 探 DB 连通;DB 不可用 → 503(供摘流/延迟接流)。
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  liveness(): { status: string; uptime: number } {
    return { status: 'ok', uptime: Math.round(process.uptime()) };
  }

  @Get('ready')
  async readiness(@Res() res: Response): Promise<void> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      res.status(200).json({ status: 'ready', db: 'up' });
    } catch {
      res.status(503).json({ status: 'unavailable', db: 'down' });
    }
  }
}
