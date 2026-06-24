import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { PlatformRoles } from '../common/decorators';
import { AppConfigService } from './app-config.service';
import { TestProviderDto, UpdateAppConfigDto } from './dto';

// 平台 API 配置:供应商 key / 默认家 / 模型 / 计价(DB > env)。仅 SUPER_ADMIN。
// key 绝不回前端明文(只掩码);test 不泄漏 key / 原始错误。
@Controller('platform/ai-config')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
@PlatformRoles('SUPER_ADMIN')
export class PlatformAiConfigController {
  constructor(private readonly appConfig: AppConfigService) {}

  // 读配置(key 掩码,绝不回明文)。
  @Get()
  get() {
    return this.appConfig.getConfigDto();
  }

  // 改配置(空串清除该 DB key;省略不动);返回更新后的 DTO(仍掩码)。
  @Post()
  @HttpCode(200)
  update(@Body() dto: UpdateAppConfigDto) {
    return this.appConfig.update(dto);
  }

  // 测试连接(传入 key 或已存 key 发极短请求)。不透传 key / 原始错误。
  @Post('test')
  @HttpCode(200)
  test(@Body() dto: TestProviderDto) {
    return this.appConfig.test(dto);
  }
}
