import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { PlatformRoles } from '../common/decorators';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { EnqueueJobDto } from './dto';
import { JobQueueService } from './job-queue.service';

@Controller('platform/jobs')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
@PlatformRoles('SUPER_ADMIN')
export class JobsController {
  constructor(private readonly jobs: JobQueueService) {}
  @Get() list() { return this.jobs.list(); }
  @Post() enqueue(@Body() dto: EnqueueJobDto) { return this.jobs.enqueue(dto); }
  @Post(':id/retry') @HttpCode(200)
  retry(@Param('id') id: string) { return this.jobs.retry(id); }
}
