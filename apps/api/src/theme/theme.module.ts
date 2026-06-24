import { Module } from '@nestjs/common';
import { ThemeService } from './theme.service';
import { PlatformTemplateController } from './platform-template.controller';
import { AdminTemplateController } from './admin-template.controller';
import { AdminSiteController } from './admin-site.controller';
import { AdminThemeController } from './admin-theme.controller';
import { SiteRuntimeController } from './site-runtime.controller';

@Module({
  providers: [ThemeService],
  controllers: [
    PlatformTemplateController,
    AdminTemplateController,
    AdminSiteController,
    AdminThemeController,
    SiteRuntimeController,
  ],
  exports: [ThemeService],
})
export class ThemeModule {}
