import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { TenantRoles } from '../common/decorators';
import { CustomTemplateService } from './custom-template.service';

// 租户端(ADMIN+):可选模板 picker —— 仅已发布模板,只回 id/key/name(不带 html/css、零租户数据)。
// assign 本身走 PATCH /admin/pages(UpsertPageDto.customTemplateId)。
@Controller('admin/custom-templates')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
@TenantRoles('ADMIN')
export class AdminCustomTemplateController {
  constructor(private readonly svc: CustomTemplateService) {}

  @Get()
  listPublished() {
    return this.svc.listPublished();
  }
}
