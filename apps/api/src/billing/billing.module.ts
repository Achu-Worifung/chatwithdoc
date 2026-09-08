import { Module } from '@nestjs/common';
import { StripeService } from './stripe.service';
import { EntitlementsService } from './entitlements.service';
import { PlansService } from './plans.service';
import { PlansController } from './plans.controller';
import { BillingService } from './billing.service';
import { BillingController } from './billing.controller';
import { UsageController } from './usage.controller';
import { StripeWebhookService } from './stripe-webhook.service';
import { StripeWebhookController } from './stripe-webhook.controller';

@Module({
  controllers: [PlansController, BillingController, UsageController, StripeWebhookController],
  providers: [StripeService, EntitlementsService, PlansService, BillingService, StripeWebhookService],
  exports: [EntitlementsService],
})
export class BillingModule {}
