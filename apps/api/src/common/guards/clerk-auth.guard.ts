import {
  CanActivate,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { verifyToken } from '@clerk/backend';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { UsersService } from '../../auth/users.service';
import type { Env } from '../../config/env.validation';

@Injectable()
export class ClerkAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService<Env, true>,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: unknown }>();
    const authHeader = request.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice('Bearer '.length) : null;
    if (!token) {
      throw new UnauthorizedException('Missing bearer token');
    }

    const secretKey = this.config.get('CLERK_SECRET_KEY', { infer: true });
    if (!secretKey) {
      throw new InternalServerErrorException('Clerk is not configured (missing CLERK_SECRET_KEY)');
    }

    const frontendOrigin = this.config.get('FRONTEND_ORIGIN', { infer: true });

    let claims;
    try {
      claims = await verifyToken(token, { secretKey, authorizedParties: [frontendOrigin] });
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    request.user = await this.usersService.ensureUser(claims.sub);
    return true;
  }
}
