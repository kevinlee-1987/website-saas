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
import { CreateResellerDto, UpdateResellerStatusDto } from './dto';
import { ResellerService } from './reseller.service';

@Controller('platform/resellers')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
export class PlatformResellerController {
  constructor(private readonly resellers: ResellerService) {}

  @Post()
  @PlatformRoles('SUPER_ADMIN', 'SALES')
  create(@Body() dto: CreateResellerDto) {
    return this.resellers.create(dto);
  }

  @Get()
  @PlatformRoles('SUPER_ADMIN', 'BILLING', 'SUPPORT', 'SALES')
  list() {
    return this.resellers.list();
  }

  @Patch(':id/status')
  @PlatformRoles('SUPER_ADMIN', 'SALES')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateResellerStatusDto) {
    return this.resellers.updateStatus(id, dto.status);
  }

  @Delete(':id')
  @PlatformRoles('SUPER_ADMIN')
  remove(@Param('id') id: string) {
    return this.resellers.remove(id);
  }
}
