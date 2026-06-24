import { Module } from '@nestjs/common';
import { PageService } from './page.service';
import { AdminPageController } from './admin-page.controller';
import { SitePageController } from './site-page.controller';

// 通用页面(Pages)模块。
// Commander 统一接线 app.module(本模块只导出 PageModule)。
@Module({
  providers: [PageService],
  controllers: [AdminPageController, SitePageController],
  exports: [PageService],
})
export class PageModule {}
