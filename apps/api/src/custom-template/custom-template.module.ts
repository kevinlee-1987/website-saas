import { Module } from '@nestjs/common';
import { CustomTemplateService } from './custom-template.service';
import { PlatformCustomTemplateController } from './platform-custom-template.controller';
import { AdminCustomTemplateController } from './admin-custom-template.controller';

// 可复用自定义模板模块。PrismaService 全局;消毒器复用自 page 模块。
// 导出 service 供 PageModule 读路径解析模板生效内容。
@Module({
  providers: [CustomTemplateService],
  controllers: [PlatformCustomTemplateController, AdminCustomTemplateController],
  exports: [CustomTemplateService],
})
export class CustomTemplateModule {}
