import { Controller, Get } from '@nestjs/common';
import type { PlanDto } from '@chatwithdoc/shared-types';
import { Public } from '../common/decorators/public.decorator';
import { PlansService } from './plans.service';

@Controller('plans')
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  @Public()
  @Get()
  list(): Promise<PlanDto[]> {
    return this.plansService.list();
  }
}
