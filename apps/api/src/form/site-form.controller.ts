import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { FormService } from './form.service';
import { SubmitFormDto } from './dto';
import { ModuleGuard } from '../common/module-access.guard';
import { RequireModule } from '../common/decorators';
import type { AppRequest } from '../common/request.types';

// 公开表单端点:按子域名 / X-Tenant-Slug 解析租户,无需登录。
// tenant 作用域只取中间件解析出的 resolvedTenant,绝不信任 body/param 里的 tenantId。
// ModuleGuard:未启用 forms 模块时这些公开端点一律 404。
@Controller('site/forms')
@UseGuards(ModuleGuard)
@RequireModule('forms')
export class SiteFormController {
  constructor(private readonly form: FormService) {}

  // GET /site/forms/:slug -> FormDto(返字段定义供前端渲染)
  @Get(':slug')
  get(@Req() req: AppRequest, @Param('slug') slug: string) {
    const resolved = this.requireTenant(req);
    return this.form.getPublicFormBySlug(resolved, slug);
  }

  // POST /site/forms/:slug/submit -> FormSubmissionDto
  // 防滥用:① @Throttle 收紧(20 次/分钟/IP);② 按 fields 定义校验 + 清洗(service)。
  @Post(':slug/submit')
  @HttpCode(201)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  submit(
    @Req() req: AppRequest,
    @Param('slug') slug: string,
    @Body() dto: SubmitFormDto,
  ) {
    const resolved = this.requireTenant(req);
    return this.form.submitForm(resolved, slug, dto);
  }

  private requireTenant(req: AppRequest) {
    const resolved = req.resolvedTenant;
    if (!resolved) {
      throw new ForbiddenException('未解析到租户(缺少子域名或 X-Tenant-Slug)');
    }
    if (resolved.status === 'SUSPENDED' || resolved.status === 'CANCELLED') {
      throw new ForbiddenException('租户已停用');
    }
    return resolved;
  }
}
