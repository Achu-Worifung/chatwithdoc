import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

/**
 * Placeholder — Phase 1 implements Clerk JWT verification against Clerk's
 * JWKS here (see PLAN.md §3.1 and §6). Not yet applied to any route.
 */
@Injectable()
export class ClerkAuthGuard implements CanActivate {
  canActivate(_context: ExecutionContext): boolean {
    throw new Error('ClerkAuthGuard is not implemented yet (Phase 1)');
  }
}
