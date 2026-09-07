import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import type { Env } from '../config/env.validation';
import { UserOrIpThrottlerGuard } from './user-or-ip-throttler.guard';

/**
 * Redis-backed (not in-memory) so limits are shared across api replicas.
 *
 * Deliberately a single named "default" throttler, not one-throttler-per-
 * route-class: @nestjs/throttler applies every registered named throttler
 * to every route unless that route explicitly skips it, so a second named
 * throttler (e.g. "upload") would rate-limit ALL routes at the upload
 * limit, not just uploads. The correct way to give specific routes a
 * tighter ceiling is @Throttle({ default: { limit, ttl } }) overriding the
 * same "default" bucket's config for that route — see documents.controller
 * and messages.controller. This is a burst/DoS backstop —
 * EntitlementsService is still the primary per-plan usage control.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 100 }],
        storage: new ThrottlerStorageRedisService(config.get('REDIS_URL', { infer: true })),
      }),
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: UserOrIpThrottlerGuard }],
})
export class RateLimitModule {}
