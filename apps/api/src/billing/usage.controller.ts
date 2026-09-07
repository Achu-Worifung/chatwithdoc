import { Controller, Get } from '@nestjs/common';
import type { UsageDto } from '@chatwithdoc/shared-types';
import type { User } from '@chatwithdoc/db';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { EntitlementsService } from './entitlements.service';

@Controller('usage')
export class UsageController {
  constructor(private readonly entitlements: EntitlementsService) {}

  @Get()
  get(@CurrentUser() user: User): Promise<UsageDto> {
    return this.entitlements.getUsageSummary(user);
  }
}
