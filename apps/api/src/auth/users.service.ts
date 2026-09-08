import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClerkClient } from '@clerk/backend';
import type { User } from '@chatwithdoc/db';
import { PrismaService } from '../prisma/prisma.service';
import type { Env } from '../config/env.validation';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Local DB lookup first; Clerk's API is only hit the first time a given
   * clerkUserId is seen (to fetch the email for the new local User row).
   */
  async ensureUser(clerkUserId: string): Promise<User> {
    const existing = await this.prisma.client.user.findUnique({ where: { clerkUserId } });
    if (existing) {
      return existing;
    }

    const secretKey = this.config.get('CLERK_SECRET_KEY', { infer: true });
    const clerkClient = createClerkClient({ secretKey });
    const clerkUser = await clerkClient.users.getUser(clerkUserId);
    const email = clerkUser.emailAddresses[0]?.emailAddress ?? '';

    try {
      return await this.prisma.client.user.create({
        data: { clerkUserId, email },
      });
    } catch {
      // Concurrent first-request race: another request created the row first.
      const user = await this.prisma.client.user.findUnique({ where: { clerkUserId } });
      if (!user) throw new Error(`Failed to provision user for ${clerkUserId}`);
      return user;
    }
  }
}
