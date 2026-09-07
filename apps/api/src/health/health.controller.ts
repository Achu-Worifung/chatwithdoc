import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@chatwithdoc/shared-types';

@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
