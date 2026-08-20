import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { BlogService } from './blog.service';
import { SeoService } from './seo.service';
import {
  AdminPostController,
  AdminPostCategoryController,
  AdminTagController,
} from './admin-blog.controller';
import { AdminSeoController } from './admin-seo.controller';
import { SiteSeoController } from './site-seo.controller';
import { SiteBlogController } from './site-blog.controller';

// T1.8 博客 + T1.9 SEO 引擎。
// Commander 统一接线 app.module(本模块只导出 BlogModule)。
@Module({
  imports: [MediaModule],
  providers: [BlogService, SeoService],
  controllers: [
    AdminPostController,
    AdminPostCategoryController,
    AdminTagController,
    AdminSeoController,
    SiteSeoController,
    SiteBlogController,
  ],
  exports: [BlogService, SeoService],
})
export class BlogModule {}
