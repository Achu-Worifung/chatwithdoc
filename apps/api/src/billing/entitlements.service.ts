import { Injectable, NotFoundException } from '@nestjs/common';
import type { Plan, Prisma, PrismaClient, User, UsageCounter } from '@chatwithdoc/db';
import type { UsageDto } from '@chatwithdoc/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { FREE_PLAN_ID } from './billing.constants';
import { LimitExceededException } from './limit-exceeded.exception';

type Db = PrismaClient | Prisma.TransactionClient;

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(['active', 'trialing']);

@Injectable()
export class EntitlementsService {
  constructor(private readonly prisma: PrismaService) {}

  async getEffectivePlan(userId: string, db: Db = this.prisma.client): Promise<Plan> {
    const subscription = await db.subscription.findUnique({ where: { userId }, include: { plan: true } });
    if (subscription && ACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status)) {
      return subscription.plan;
    }
    const freePlan = await db.plan.findUnique({ where: { id: FREE_PLAN_ID } });
    if (!freePlan) {
      throw new NotFoundException('Free plan is not seeded (run pnpm db:seed)');
    }
    return freePlan;
  }

  private async getCurrentPeriodBounds(
    userId: string,
    db: Db,
  ): Promise<{ periodStart: Date; periodEnd: Date }> {
    const subscription = await db.subscription.findUnique({ where: { userId } });
    if (
      subscription?.currentPeriodStart &&
      subscription.currentPeriodEnd &&
      ACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status)
    ) {
      return { periodStart: subscription.currentPeriodStart, periodEnd: subscription.currentPeriodEnd };
    }
    // Free tier (or no active subscription yet): calendar-month bounds.
    const now = new Date();
    return {
      periodStart: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
      periodEnd: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
    };
  }

  /**
   * Finds or creates the current period's UsageCounter row. documentsCount/
   * storageBytesUsed are recomputed from the live Document table on create
   * (self-healing) rather than starting at zero — they're live standing
   * state, not period-scoped like messagesUsed.
   */
  async getOrCreateCurrentPeriodCounter(userId: string, db: Db = this.prisma.client): Promise<UsageCounter> {
    const { periodStart, periodEnd } = await this.getCurrentPeriodBounds(userId, db);
    const existing = await db.usageCounter.findUnique({
      where: { userId_periodStart: { userId, periodStart } },
    });
    if (existing) {
      return existing;
    }
    const agg = await db.document.aggregate({
      where: { userId },
      _count: { id: true },
      _sum: { sizeBytes: true },
    });
    return db.usageCounter.create({
      data: {
        userId,
        periodStart,
        periodEnd,
        messagesUsed: 0,
        documentsCount: agg._count.id,
        storageBytesUsed: agg._sum.sizeBytes ?? BigInt(0),
      },
    });
  }

  /**
   * Called as the first step inside DocumentsService.create()'s transaction
   * (the caller passes its own `tx`) so the quota increment is atomic with
   * the Document row being created — either both happen or neither does.
   * documentsCount and storageBytesUsed are each checked+incremented via a
   * conditional `updateMany` (not read-then-write), which Postgres's
   * row-level locking makes safe under concurrent requests.
   */
  async assertCanUploadDocument(tx: Db, user: User, sizeBytes: number): Promise<void> {
    const plan = await this.getEffectivePlan(user.id, tx);
    if (sizeBytes > plan.maxDocSizeBytes) {
      throw new LimitExceededException(
        'documentSize',
        plan.id,
        `This file exceeds the ${plan.name} plan's per-document size limit (${plan.maxDocSizeBytes} bytes)`,
      );
    }

    const counter = await this.getOrCreateCurrentPeriodCounter(user.id, tx);

    const docResult = await tx.usageCounter.updateMany({
      where: { userId: user.id, periodStart: counter.periodStart, documentsCount: { lt: plan.maxDocuments } },
      data: { documentsCount: { increment: 1 } },
    });
    if (docResult.count === 0) {
      throw new LimitExceededException(
        'documents',
        plan.id,
        `You've reached the ${plan.name} plan's document limit (${plan.maxDocuments})`,
      );
    }

    const storageResult = await tx.usageCounter.updateMany({
      where: {
        userId: user.id,
        periodStart: counter.periodStart,
        storageBytesUsed: { lte: plan.maxStorageBytes - BigInt(sizeBytes) },
      },
      data: { storageBytesUsed: { increment: sizeBytes } },
    });
    if (storageResult.count === 0) {
      throw new LimitExceededException(
        'storage',
        plan.id,
        `This upload would exceed the ${plan.name} plan's storage limit`,
      );
    }
  }

  /**
   * Standalone atomic check+increment (not composed into a wider
   * transaction) — the chat flow can't hold one DB transaction open across
   * a long-lived OpenAI stream, so this commits on its own before the
   * stream starts.
   */
  async assertCanSendMessage(user: User): Promise<void> {
    const plan = await this.getEffectivePlan(user.id);
    const counter = await this.getOrCreateCurrentPeriodCounter(user.id);

    const result = await this.prisma.client.usageCounter.updateMany({
      where: {
        userId: user.id,
        periodStart: counter.periodStart,
        messagesUsed: { lt: plan.maxMessagesPerMonth },
      },
      data: { messagesUsed: { increment: 1 } },
    });
    if (result.count === 0) {
      throw new LimitExceededException(
        'messages',
        plan.id,
        `You've reached the ${plan.name} plan's monthly message limit (${plan.maxMessagesPerMonth})`,
      );
    }
  }

  /** Keeps storage/count accurate in real time on delete, not just at billing boundaries. */
  async decrementDocumentUsage(userId: string, sizeBytes: number): Promise<void> {
    const counter = await this.getOrCreateCurrentPeriodCounter(userId);
    await this.prisma.client.usageCounter.update({
      where: { userId_periodStart: { userId, periodStart: counter.periodStart } },
      data: {
        documentsCount: { decrement: 1 },
        storageBytesUsed: { decrement: sizeBytes },
      },
    });
  }

  async getUsageSummary(user: User): Promise<UsageDto> {
    const plan = await this.getEffectivePlan(user.id);
    const counter = await this.getOrCreateCurrentPeriodCounter(user.id);
    return {
      planId: plan.id,
      periodStart: counter.periodStart.toISOString(),
      periodEnd: counter.periodEnd.toISOString(),
      messagesUsed: counter.messagesUsed,
      maxMessagesPerMonth: plan.maxMessagesPerMonth,
      documentsCount: counter.documentsCount,
      maxDocuments: plan.maxDocuments,
      storageBytesUsed: Number(counter.storageBytesUsed),
      maxStorageBytes: Number(plan.maxStorageBytes),
    };
  }
}
