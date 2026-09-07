import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@chatwithdoc/shared-types';
import { Public } from '../common/decorators/public.decorator';

@Controller('health')
export class HealthController {
  @Public()
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
