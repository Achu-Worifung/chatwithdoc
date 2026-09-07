import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.validation';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { DocumentsModule } from './documents/documents.module';
import { ChatModule } from './chat/chat.module';
import { BillingModule } from './billing/billing.module';
import { RateLimitModule } from './rate-limit/rate-limit.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Turbo runs this task with cwd = apps/api, so also look one level up
      // at the repo-root .env (the single source of truth documented in
      // .env.example) as a fallback.
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
    PrismaModule,
    HealthModule,
    // AuthModule's ClerkAuthGuard is a global APP_GUARD registered here
    // first, so it runs and populates request.user before RateLimitModule's
    // guard (Nest resolves multiple APP_GUARDs in registration order).
    AuthModule,
    RateLimitModule,
    DocumentsModule,
    ChatModule,
    BillingModule,
  ],
})
export class AppModule {}
