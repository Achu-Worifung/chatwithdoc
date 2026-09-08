import { Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type Stripe from 'stripe';
import { Public } from '../common/decorators/public.decorator';
import { StripeService } from './stripe.service';
import { StripeWebhookService } from './stripe-webhook.service';

// Signature verification is already the security boundary here — don't risk
// dropping Stripe's retries by rate-limiting this endpoint.
@SkipThrottle()
@Controller('webhooks/stripe')
export class StripeWebhookController {
  constructor(
    private readonly stripe: StripeService,
    private readonly webhookService: StripeWebhookService,
  ) {}

  // @Res() bypasses Nest's response pipeline, same as the chat SSE endpoint
  // — needed here because signature verification/parsing happens before
  // Nest's normal exception handling would apply, and we want full control
  // over the response Stripe sees (it retries on non-2xx).
  @Public()
  @Post()
  @HttpCode(200)
  async handle(@Req() req: RawBodyRequest<Request>, @Res() res: Response): Promise<void> {
    const signature = req.headers['stripe-signature'];
    if (!signature || typeof signature !== 'string' || !req.rawBody) {
      res.status(400).send('Missing Stripe signature or raw body');
      return;
    }

    let event: Stripe.Event;
    try {
      event = this.stripe
        .getClient()
        .webhooks.constructEvent(req.rawBody, signature, this.stripe.getWebhookSecret());
    } catch (err) {
      const message = err instanceof Error ? err.message : 'invalid signature';
      res.status(400).send(`Webhook signature verification failed: ${message}`);
      return;
    }

    switch (event.type) {
      case 'checkout.session.completed':
        await this.webhookService.handleCheckoutCompleted(event.data.object);
        break;
      case 'customer.subscription.updated':
        await this.webhookService.handleSubscriptionUpdated(event.data.object);
        break;
      case 'customer.subscription.deleted':
        await this.webhookService.handleSubscriptionDeleted(event.data.object);
        break;
      case 'invoice.payment_failed':
        await this.webhookService.handleInvoicePaymentFailed(event.data.object);
        break;
      case 'invoice.paid':
        await this.webhookService.handleInvoicePaid(event.data.object);
        break;
      default:
        break; // unhandled event types are fine — still ack with 200
    }

    res.status(200).send({ received: true });
  }
}
