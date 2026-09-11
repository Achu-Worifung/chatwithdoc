import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import type { Env } from '../config/env.validation';

@Injectable()
export class StripeService {
  private client: Stripe | null = null;

  constructor(private readonly config: ConfigService<Env, true>) {}

  /** Constructed lazily so the app still boots with no STRIPE_SECRET_KEY configured. */
  getClient(): Stripe {
    if (this.client) {
      return this.client;
    }
    const apiKey = this.config.get('STRIPE_SECRET_KEY', { infer: true });
    if (!apiKey) {
      throw new InternalServerErrorException('Stripe is not configured (missing STRIPE_SECRET_KEY)');
    }
    // Pinned explicitly: the webhook endpoint (Stripe dashboard/API) is
    // created with this same version. Stripe payload shapes change between
    // versions (e.g. Subscription.current_period_start/end moved onto
    // subscription items in a later version than this) — if the SDK's
    // default ever silently bumps past what the endpoint sends, webhook
    // parsing breaks quietly. Bump both together, deliberately.
    this.client = new Stripe(apiKey, { apiVersion: '2025-02-24.acacia' });
    return this.client;
  }

  getWebhookSecret(): string {
    const secret = this.config.get('STRIPE_WEBHOOK_SECRET', { infer: true });
    if (!secret) {
      throw new InternalServerErrorException('Stripe is not configured (missing STRIPE_WEBHOOK_SECRET)');
    }
    return secret;
  }
}
