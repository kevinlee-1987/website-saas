import { Global, Module } from '@nestjs/common';
import { BillingService } from './billing.service';
import { EntitlementService } from './entitlement.service';
import { AdminBillingController } from './admin-billing.controller';
import { PlatformSubscriptionController } from './platform-subscription.controller';

@Global()
@Module({
  providers: [BillingService, EntitlementService],
  controllers: [AdminBillingController, PlatformSubscriptionController],
  exports: [BillingService, EntitlementService],
})
export class BillingModule {}
