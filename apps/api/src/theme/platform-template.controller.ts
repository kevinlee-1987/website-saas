import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { ThemeService } from './theme.service';
import { UpdateTemplatePublishDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { PlatformRoles } from '../common/decorators';

@Controller('platform/templates')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
export class PlatformTemplateController {
  constructor(private readonly theme: ThemeService) {}

  @Get()
  @PlatformRoles('SUPER_ADMIN', 'BILLING', 'SUPPORT')
  list() {
    return this.theme.listTemplates();
  }

  @Patch(':id/publish')
  @PlatformRoles('SUPER_ADMIN')
  publish(@Param('id') id: string, @Body() dto: UpdateTemplatePublishDto) {
    return this.theme.setTemplatePublish(id, dto.isPublished);
  }
}
