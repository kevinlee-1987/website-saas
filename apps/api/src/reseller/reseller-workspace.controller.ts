import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { ResellerRoleGuard } from '../common/reseller-role.guard';
import { CurrentReseller, ResellerRoles } from '../common/decorators';
import type { ResellerContext } from '../common/contract.types';
import { CreateTenantDto } from '../tenant/dto';
import { ResellerService } from './reseller.service';

@Controller('reseller/workspaces')
@UseGuards(JwtAuthGuard, ResellerRoleGuard)
export class ResellerWorkspaceController {
  constructor(private readonly resellers: ResellerService) {}

  @Get()
  @ResellerRoles('VIEWER')
  list(@CurrentReseller() context: ResellerContext) {
    return this.resellers.listWorkspaces(context);
  }

  @Get(':id')
  @ResellerRoles('VIEWER')
  detail(
    @CurrentReseller() context: ResellerContext,
    @Param('id') id: string,
  ) {
    return this.resellers.getWorkspace(context, id);
  }

  @Post()
  @ResellerRoles('ADMIN')
  create(
    @CurrentReseller() context: ResellerContext,
    @Body() dto: CreateTenantDto,
  ) {
    return this.resellers.createWorkspace(context, dto);
  }
}
