import { Module } from '@nestjs/common';
import { TenantModule } from '../tenant/tenant.module';
import { SignupService } from './signup.service';
import { PublicSignupController } from './public-signup.controller';
import { PlatformSignupController } from './platform-signup.controller';

// 引导注册(开通申请):公开提交 + 平台处理/开通。开通复用 TenantService.createTenant。
@Module({
  imports: [TenantModule],
  providers: [SignupService],
  controllers: [PublicSignupController, PlatformSignupController],
})
export class SignupModule {}
