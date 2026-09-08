import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { HealthResponse } from '@chatwithdoc/shared-types';
import { Public } from '../common/decorators/public.decorator';

// Fly's health checks poll this frequently — never rate-limit it.
@SkipThrottle()
@Controller('health')
export class HealthController {
  @Public()
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
