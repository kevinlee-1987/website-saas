import { Module } from '@nestjs/common';
import { PageService } from './page.service';
import { AdminPageController } from './admin-page.controller';
import { SitePageController } from './site-page.controller';
import { CustomTemplateModule } from '../custom-template/custom-template.module';

// 通用页面(Pages)模块。
// Commander 统一接线 app.module(本模块只导出 PageModule)。
// 依赖 CustomTemplateModule:公开读路径解析已发布模板的生效内容。
@Module({
  imports: [CustomTemplateModule],
  providers: [PageService],
  controllers: [AdminPageController, SitePageController],
  exports: [PageService],
})
export class PageModule {}
