import { Module } from '@nestjs/common';
import { ComplianceController } from './compliance.controller';
import { ComplianceService } from './compliance.service';

// 合规:数据导出(OWNER)。PrismaService 全局,直接注入。买家 PII 删除权在 admin/customers
// 的 DELETE(b2b 模块)—— 与买家管理同处,便于操作。
@Module({
  controllers: [ComplianceController],
  providers: [ComplianceService],
})
export class ComplianceModule {}
