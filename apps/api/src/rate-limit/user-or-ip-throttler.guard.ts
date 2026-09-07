import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import type { User } from '@chatwithdoc/db';

/**
 * Keys throttle buckets on the authenticated user id when available, falling
 * back to IP for unauthenticated/@Public() routes. Relies on ClerkAuthGuard
 * (registered in AuthModule, imported before RateLimitModule in AppModule)
 * having already run and populated request.user for protected routes.
 */
@Injectable()
export class UserOrIpThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Request & { user?: User }): Promise<string> {
    return req.user?.id ?? req.ip ?? 'unknown';
  }
}
