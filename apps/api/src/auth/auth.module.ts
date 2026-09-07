import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { UsersService } from './users.service';

@Module({
  providers: [
    UsersService,
    { provide: APP_GUARD, useClass: ClerkAuthGuard },
  ],
  exports: [UsersService],
})
export class AuthModule {}
