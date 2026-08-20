import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { PlatformRoles } from '../common/decorators';
import { CustomTemplateService } from './custom-template.service';
import { UpsertCustomTemplateDto, SetCustomTemplatePublishDto } from './dto';

// 可复用自定义模板管理(平台 SUPER_ADMIN)。写入即消毒;发布后才可被租户 assign。
@Controller('platform/custom-templates')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
@PlatformRoles('SUPER_ADMIN')
export class PlatformCustomTemplateController {
  constructor(private readonly svc: CustomTemplateService) {}

  @Get()
  list() {
    return this.svc.list();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.svc.get(id);
  }

  @Post()
  create(@Body() dto: UpsertCustomTemplateDto) {
    return this.svc.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpsertCustomTemplateDto) {
    return this.svc.update(id, dto);
  }

  @Patch(':id/publish')
  setPublish(@Param('id') id: string, @Body() dto: SetCustomTemplatePublishDto) {
    return this.svc.setPublish(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.svc.remove(id);
  }
}
