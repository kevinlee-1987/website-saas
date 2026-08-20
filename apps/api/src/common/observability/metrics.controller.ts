import {
  Controller,
  Get,
  Headers,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { MetricsService } from './metrics.service';

@SkipThrottle()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  get(
    @Headers('authorization') authorization: string | undefined,
    @Res() response: Response,
  ): void {
    const token = process.env.METRICS_TOKEN?.trim();
    if (token && authorization !== `Bearer ${token}`) {
      throw new UnauthorizedException('metrics token 无效');
    }
    response
      .type('text/plain; version=0.0.4; charset=utf-8')
      .status(200)
      .send(this.metrics.render());
  }
}

