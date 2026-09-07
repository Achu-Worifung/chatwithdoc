import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

/**
 * Placeholder — Phase 3 implements plan/usage-limit enforcement here (see
 * PLAN.md §3.5 "Usage enforcement"). Not yet applied to any route.
 */
@Injectable()
export class EntitlementsGuard implements CanActivate {
  canActivate(_context: ExecutionContext): boolean {
    throw new Error('EntitlementsGuard is not implemented yet (Phase 3)');
  }
}
