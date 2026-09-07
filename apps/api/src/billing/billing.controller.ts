import { Body, Controller, Get, Post } from '@nestjs/common';
import type { CheckoutSessionResponse, PortalSessionResponse, SubscriptionDto } from '@chatwithdoc/shared-types';
import type { User } from '@chatwithdoc/db';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { BillingService } from './billing.service';
import { CreateCheckoutSessionDto } from './dto/create-checkout-session.dto';

@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('subscription')
  getSubscription(@CurrentUser() user: User): Promise<SubscriptionDto> {
    return this.billingService.getSubscription(user);
  }

  @Post('checkout-session')
  createCheckoutSession(
    @CurrentUser() user: User,
    @Body() dto: CreateCheckoutSessionDto,
  ): Promise<CheckoutSessionResponse> {
    return this.billingService.createCheckoutSession(user, dto.planId);
  }

  @Post('portal-session')
  createPortalSession(@CurrentUser() user: User): Promise<PortalSessionResponse> {
    return this.billingService.createPortalSession(user);
  }
}
