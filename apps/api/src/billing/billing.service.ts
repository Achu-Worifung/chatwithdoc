import { BadRequestException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { User } from '@chatwithdoc/db';
import type { CheckoutSessionResponse, PortalSessionResponse, SubscriptionDto } from '@chatwithdoc/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import type { Env } from '../config/env.validation';
import { StripeService } from './stripe.service';
import { FREE_PLAN_ID } from './billing.constants';

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async getSubscription(user: User): Promise<SubscriptionDto> {
    const subscription = await this.prisma.client.subscription.findUnique({
      where: { userId: user.id },
      include: { plan: true },
    });
    if (!subscription) {
      const freePlan = await this.prisma.client.plan.findUniqueOrThrow({ where: { id: FREE_PLAN_ID } });
      return {
        planId: freePlan.id,
        planName: freePlan.name,
        status: 'free',
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
      };
    }
    return {
      planId: subscription.plan.id,
      planName: subscription.plan.name,
      status: subscription.status,
      currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    };
  }

  async createCheckoutSession(user: User, planId: string): Promise<CheckoutSessionResponse> {
    if (planId === FREE_PLAN_ID) {
      throw new BadRequestException('The Free plan has nothing to check out');
    }
    const plan = await this.prisma.client.plan.findUnique({ where: { id: planId } });
    if (!plan) {
      throw new NotFoundException('Plan not found');
    }
    if (!plan.stripePriceId) {
      throw new InternalServerErrorException(`Stripe price is not configured for plan "${plan.id}"`);
    }

    const existing = await this.prisma.client.subscription.findUnique({ where: { userId: user.id } });
    const frontendOrigin = this.config.get('FRONTEND_ORIGIN', { infer: true });

    const session = await this.stripe.getClient().checkout.sessions.create({
      mode: 'subscription',
      client_reference_id: user.id,
      ...(existing ? { customer: existing.stripeCustomerId } : { customer_email: user.email }),
      line_items: [{ price: plan.stripePriceId, quantity: 1 }],
      success_url: `${frontendOrigin}/billing?checkout=success`,
      cancel_url: `${frontendOrigin}/billing?checkout=cancel`,
    });

    if (!session.url) {
      throw new InternalServerErrorException('Stripe did not return a checkout session URL');
    }
    return { url: session.url };
  }

  async createPortalSession(user: User): Promise<PortalSessionResponse> {
    const subscription = await this.prisma.client.subscription.findUnique({ where: { userId: user.id } });
    if (!subscription) {
      throw new BadRequestException('No billing account yet — subscribe to a paid plan first');
    }
    const frontendOrigin = this.config.get('FRONTEND_ORIGIN', { infer: true });

    const session = await this.stripe.getClient().billingPortal.sessions.create({
      customer: subscription.stripeCustomerId,
      return_url: `${frontendOrigin}/billing`,
    });
    return { url: session.url };
  }
}
