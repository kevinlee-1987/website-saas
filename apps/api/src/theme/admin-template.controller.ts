import { Controller, Get, UseGuards } from '@nestjs/common';
import { ThemeService } from './theme.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { TenantRoles } from '../common/decorators';

// 租户:只读已上架模板列表(选模板用,任何租户成员可看)
@Controller('admin/templates')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminTemplateController {
  constructor(private readonly theme: ThemeService) {}

  @Get()
  @TenantRoles('VIEWER')
  list() {
    return this.theme.listPublishedTemplates();
  }
}
