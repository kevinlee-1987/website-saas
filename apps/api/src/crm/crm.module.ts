import { Module } from '@nestjs/common';
import { CrmService } from './crm.service';
import { AdminLeadController } from './admin-lead.controller';

// CRM:线索跟进与转化漏斗(节点 7.2)。
// 被 Form / Shop(quote)/ B2B 模块 import 以捕获线索;本模块不反向依赖任何业务模块,无循环。
@Module({
  providers: [CrmService],
  controllers: [AdminLeadController],
  exports: [CrmService],
})
export class CrmModule {}
