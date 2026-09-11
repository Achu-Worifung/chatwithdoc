import { BadRequestException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Stripe from 'stripe';
import type { User } from '@chatwithdoc/db';
import type { PortalSessionResponse, SubscriptionDto, SubscriptionIntentResponse } from '@chatwithdoc/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import type { Env } from '../config/env.validation';
import { StripeService } from './stripe.service';
import { FREE_PLAN_ID } from './billing.constants';
import { mapStripeStatus } from './stripe-webhook.service';

/** Both fields are only present once expanded via `latest_invoice.payment_intent`. */
function extractClientSecret(subscription: Stripe.Subscription): string | null {
  const invoice = subscription.latest_invoice;
  if (!invoice || typeof invoice === 'string') return null;
  const paymentIntent = invoice.payment_intent;
  if (!paymentIntent || typeof paymentIntent === 'string') return null;
  return paymentIntent.client_secret;
}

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

  /**
   * Fully custom checkout: no Checkout Session at all. We create the Stripe
   * Subscription directly (payment_behavior: 'default_incomplete') and hand
   * the frontend the resulting PaymentIntent's client secret, which it
   * confirms itself against a Payment Element we built (see
   * apps/web/app/checkout/page.tsx). Stripe still owns the actual card
   * fields/PCI scope and SCA handling — only the surrounding form is ours.
   */
  async createSubscriptionIntent(user: User, planId: string): Promise<SubscriptionIntentResponse> {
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

    const stripe = this.stripe.getClient();
    const existing = await this.prisma.client.subscription.findUnique({ where: { userId: user.id } });

    if (existing?.status === 'active' || existing?.status === 'trialing') {
      throw new BadRequestException('Already subscribed to a paid plan');
    }

    // Re-entering an unfinished checkout (page reload, double submit, an
    // earlier attempt that never got a payment method): reuse the same
    // Stripe Subscription/PaymentIntent rather than creating a second one
    // that could also end up confirmed.
    // ponytail: check-then-act, not lock-protected — a genuine simultaneous
    // double-click can still race past this and create two subscriptions.
    // Add a DB-level lock/unique guard here if that's ever observed.
    if (existing?.stripeSubscriptionId) {
      const current = await stripe.subscriptions.retrieve(existing.stripeSubscriptionId, {
        expand: ['latest_invoice.payment_intent'],
      });
      if (current.status === 'incomplete') {
        const clientSecret = extractClientSecret(current);
        if (clientSecret) return { clientSecret };
      }
    }

    const customerId =
      existing?.stripeCustomerId ??
      (await stripe.customers.create({ email: user.email, metadata: { userId: user.id } })).id;

    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: plan.stripePriceId }],
      payment_behavior: 'default_incomplete',
      payment_settings: { save_default_payment_method: 'on_subscription' },
      expand: ['latest_invoice.payment_intent'],
    });

    const clientSecret = extractClientSecret(subscription);
    if (!clientSecret) {
      throw new InternalServerErrorException('Stripe did not return a payment intent client secret');
    }

    // Written eagerly (status will be 'past_due' — mapStripeStatus's stand-in
    // for "incomplete", i.e. no entitlements yet): the later
    // customer.subscription.updated webhook that flips this to active has no
    // client_reference_id the way a Checkout Session would, so it resolves
    // the user by looking up this row's stripeCustomerId.
    const data = {
      planId: plan.id,
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscription.id,
      status: mapStripeStatus(subscription.status),
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
    };
    await this.prisma.client.subscription.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data,
    });

    return { clientSecret };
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
