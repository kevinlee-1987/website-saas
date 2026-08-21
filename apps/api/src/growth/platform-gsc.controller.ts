import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { IsEmail, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { GscService } from './gsc.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { PlatformRoles } from '../common/decorators';

export class UpsertGscAccountDto {
  @IsEmail({}, { message: 'email 不是合法邮箱' })
  email!: string;

  // 平台超管一次性授权后拿到的 refresh token。服务端加密存储,永不回读。
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;

  // 每账号 property 硬上限是 1000,默认留 50 个余量。
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  maxProperties?: number;
}

// Search Console 账号池(平台资产,SUPER_ADMIN 专属)。
//
// 每个 Google 账号最多 1000 个 property,所以要多账号分片。
// 这里管理账号的增删与配额观察;分配逻辑在 GscService.pickAccount。
@Controller('platform/gsc-accounts')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
@PlatformRoles('SUPER_ADMIN')
export class PlatformGscController {
  constructor(private readonly gsc: GscService) {}

  @Get()
  list() {
    return this.gsc.listAccounts();
  }

  // 新增或重新授权一个平台账号(同 email 即更新,并把状态复位为 ACTIVE)。
  @Post()
  upsert(@Body() dto: UpsertGscAccountDto) {
    return this.gsc.upsertAccount(dto);
  }

  // 停用:不再分配新站点,已有连接不受影响(它们仍用原账号同步)。
  @Delete(':id')
  disable(@Param('id') id: string) {
    return this.gsc.disableAccount(id);
  }
}
