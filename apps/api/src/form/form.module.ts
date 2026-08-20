import { Module } from '@nestjs/common';
import { FormService } from './form.service';
import { AdminFormController } from './admin-form.controller';
import { SiteFormController } from './site-form.controller';
import { CrmModule } from '../crm/crm.module';

// 表单构建器(B)+ 提交收集。
// Commander 统一接线 app.module(本模块只导出 FormModule)。
@Module({
  imports: [CrmModule],
  providers: [FormService],
  controllers: [AdminFormController, SiteFormController],
  exports: [FormService],
})
export class FormModule {}
