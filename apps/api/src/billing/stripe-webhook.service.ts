import { Injectable } from '@nestjs/common';
import type Stripe from 'stripe';
import type { SubscriptionStatus } from '@chatwithdoc/db';
import { PrismaService } from '../prisma/prisma.service';
import { StripeService } from './stripe.service';

/**
 * Our schema's SubscriptionStatus enum only has the four states PLAN.md
 * lists (active/past_due/canceled/trialing). Stripe has a few more —
 * map the ones without a direct match to whichever of ours has the same
 * practical effect (no active billing access).
 */
export function mapStripeStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case 'active':
      return 'active';
    case 'trialing':
      return 'trialing';
    case 'past_due':
    case 'unpaid':
    case 'incomplete':
      return 'past_due';
    case 'canceled':
    case 'incomplete_expired':
    case 'paused':
      return 'canceled';
    default:
      return 'canceled';
  }
}

@Injectable()
export class StripeWebhookService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
  ) {}

  async handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const userId = session.client_reference_id;
    const subscriptionId =
      typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
    if (!userId || !subscriptionId) {
      console.warn('[stripe-webhook] checkout.session.completed missing client_reference_id or subscription id');
      return;
    }
    const stripeSubscription = await this.stripe.getClient().subscriptions.retrieve(subscriptionId);
    await this.upsertSubscriptionFromStripe(stripeSubscription, userId);
  }

  async handleSubscriptionUpdated(stripeSubscription: Stripe.Subscription): Promise<void> {
    await this.upsertSubscriptionFromStripe(stripeSubscription);
  }

  async handleSubscriptionDeleted(stripeSubscription: Stripe.Subscription): Promise<void> {
    const customerId = this.resolveCustomerId(stripeSubscription.customer);
    if (!customerId) return;
    // Only the status flips to canceled — planId/history is left as-is.
    // EntitlementsService.getEffectivePlan only trusts status (active/
    // trialing), so this alone correctly falls the user back to Free.
    //
    // Also match on stripeSubscriptionId: we keep a single Subscription row
    // per user (@unique userId), and upsertSubscriptionFromStripe overwrites
    // stripeSubscriptionId when a new subscription starts (cancel-then-
    // resubscribe, or a plan switch). Stripe doesn't guarantee webhook
    // ordering, so a deleted-event for an OLD subscription can arrive after
    // the user has already resubscribed — matching on customerId alone
    // would then cancel their brand-new active subscription.
    await this.prisma.client.subscription.updateMany({
      where: { stripeCustomerId: customerId, stripeSubscriptionId: stripeSubscription.id },
      data: { status: 'canceled' },
    });
  }

  async handleInvoicePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
    const customerId = this.resolveCustomerId(invoice.customer);
    const subscriptionId =
      typeof invoice.subscription === 'string' ? invoice.subscription : invoice.subscription?.id;
    if (!customerId || !subscriptionId) return;
    // Same stale-webhook concern as handleSubscriptionDeleted above.
    await this.prisma.client.subscription.updateMany({
      where: { stripeCustomerId: customerId, stripeSubscriptionId: subscriptionId },
      data: { status: 'past_due' },
    });
  }

  /**
   * The natural point to reset the period's usage: messagesUsed is
   * genuinely period-scoped and resets to 0. documentsCount/
   * storageBytesUsed are NOT reset — they're live standing state, not
   * period-scoped, so they're recomputed from the live Document table
   * (self-healing any drift) rather than copied forward.
   */
  async handleInvoicePaid(invoice: Stripe.Invoice): Promise<void> {
    const customerId = this.resolveCustomerId(invoice.customer);
    if (!customerId) return;
    const subscription = await this.prisma.client.subscription.findFirst({
      where: { stripeCustomerId: customerId },
    });
    if (!subscription) return;

    const periodStart = new Date(invoice.period_start * 1000);
    const periodEnd = new Date(invoice.period_end * 1000);

    const agg = await this.prisma.client.document.aggregate({
      where: { userId: subscription.userId },
      _count: { id: true },
      _sum: { sizeBytes: true },
    });
    const documentsCount = agg._count.id;
    const storageBytesUsed = agg._sum.sizeBytes ?? BigInt(0);

    await this.prisma.client.usageCounter.upsert({
      where: { userId_periodStart: { userId: subscription.userId, periodStart } },
      create: { userId: subscription.userId, periodStart, periodEnd, messagesUsed: 0, documentsCount, storageBytesUsed },
      update: { periodEnd, messagesUsed: 0, documentsCount, storageBytesUsed },
    });

    // EntitlementsService resolves the "current period" from
    // Subscription.currentPeriodStart/End, which is otherwise only updated
    // by the separate customer.subscription.updated webhook. Stripe doesn't
    // guarantee delivery order between the two on a renewal — if this event
    // lands first, keep the Subscription row's bounds in sync here too, or
    // entitlement checks keep resolving the previous (possibly maxed-out)
    // period until subscription.updated eventually arrives.
    if (!subscription.currentPeriodStart || periodStart.getTime() > subscription.currentPeriodStart.getTime()) {
      await this.prisma.client.subscription.update({
        where: { userId: subscription.userId },
        data: { currentPeriodStart: periodStart, currentPeriodEnd: periodEnd },
      });
    }
  }

  private resolveCustomerId(customer: string | Stripe.Customer | Stripe.DeletedCustomer | null): string | null {
    if (!customer) return null;
    return typeof customer === 'string' ? customer : customer.id;
  }

  private async upsertSubscriptionFromStripe(stripeSubscription: Stripe.Subscription, userId?: string): Promise<void> {
    const priceId = stripeSubscription.items.data[0]?.price.id;
    const plan = priceId ? await this.prisma.client.plan.findFirst({ where: { stripePriceId: priceId } }) : null;
    if (!plan) {
      console.warn(`[stripe-webhook] no local Plan matches Stripe price ${priceId ?? '(none)'}`);
      return;
    }

    const customerId = this.resolveCustomerId(stripeSubscription.customer);
    if (!customerId) return;

    let resolvedUserId = userId;
    if (!resolvedUserId) {
      const existing = await this.prisma.client.subscription.findFirst({ where: { stripeCustomerId: customerId } });
      resolvedUserId = existing?.userId;
    }
    if (!resolvedUserId) {
      console.warn(`[stripe-webhook] cannot resolve a user for Stripe customer ${customerId}`);
      return;
    }

    const data = {
      planId: plan.id,
      stripeCustomerId: customerId,
      stripeSubscriptionId: stripeSubscription.id,
      status: mapStripeStatus(stripeSubscription.status),
      currentPeriodStart: new Date(stripeSubscription.current_period_start * 1000),
      currentPeriodEnd: new Date(stripeSubscription.current_period_end * 1000),
      cancelAtPeriodEnd: stripeSubscription.cancel_at_period_end,
    };

    await this.prisma.client.subscription.upsert({
      where: { userId: resolvedUserId },
      create: { userId: resolvedUserId, ...data },
      update: data,
    });
  }
}
