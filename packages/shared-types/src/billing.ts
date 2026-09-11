export interface PlanDto {
  id: string;
  name: string;
  maxDocuments: number;
  maxStorageBytes: number;
  maxMessagesPerMonth: number;
  maxDocSizeBytes: number;
}

/** 'free' is synthetic — used when a user has no Subscription row yet. */
export type SubscriptionStatusDto = 'free' | 'active' | 'past_due' | 'canceled' | 'trialing';

export interface SubscriptionDto {
  planId: string;
  planName: string;
  status: SubscriptionStatusDto;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface UsageDto {
  planId: string;
  periodStart: string;
  periodEnd: string;
  messagesUsed: number;
  maxMessagesPerMonth: number;
  documentsCount: number;
  maxDocuments: number;
  storageBytesUsed: number;
  maxStorageBytes: number;
}

export interface CreateSubscriptionRequest {
  planId: string;
}

/** clientSecret is a PaymentIntent client secret, confirmed client-side via
 * Stripe's Payment Element — see apps/web/app/checkout/page.tsx. */
export interface SubscriptionIntentResponse {
  clientSecret: string;
}

export interface PortalSessionResponse {
  url: string;
}

export type LimitType = 'documents' | 'storage' | 'messages' | 'documentSize';

export interface LimitExceededBody {
  statusCode: 403;
  error: 'LimitExceeded';
  limitType: LimitType;
  planId: string;
  message: string;
}
