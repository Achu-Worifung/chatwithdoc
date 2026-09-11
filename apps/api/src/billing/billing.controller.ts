import { Body, Controller, Get, Post } from '@nestjs/common';
import type { PortalSessionResponse, SubscriptionDto, SubscriptionIntentResponse } from '@chatwithdoc/shared-types';
import type { User } from '@chatwithdoc/db';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { BillingService } from './billing.service';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';

@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('subscription')
  getSubscription(@CurrentUser() user: User): Promise<SubscriptionDto> {
    return this.billingService.getSubscription(user);
  }

  @Post('subscribe')
  createSubscriptionIntent(
    @CurrentUser() user: User,
    @Body() dto: CreateSubscriptionDto,
  ): Promise<SubscriptionIntentResponse> {
    return this.billingService.createSubscriptionIntent(user, dto.planId);
  }

  @Post('portal-session')
  createPortalSession(@CurrentUser() user: User): Promise<PortalSessionResponse> {
    return this.billingService.createPortalSession(user);
  }
}
