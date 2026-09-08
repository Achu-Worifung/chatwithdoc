// Must run before any other import — see instrument.ts.
import './instrument';

import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import type { Env } from './config/env.validation';

async function bootstrap(): Promise<void> {
  // rawBody: true stashes the raw request Buffer on req.rawBody for every
  // request (in addition to normal JSON parsing everywhere else) — needed
  // by the Stripe webhook controller to verify signatures against the
  // exact bytes Stripe signed, without a path-scoped body-parser exception.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const config = app.get(ConfigService<Env, true>);

  app.enableCors({ origin: config.get('FRONTEND_ORIGIN', { infer: true }) });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
  console.log(`chatwithdoc api listening on :${port}`);
}

void bootstrap();
