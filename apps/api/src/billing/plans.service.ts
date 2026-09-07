import { Injectable } from '@nestjs/common';
import type { Plan } from '@chatwithdoc/db';
import type { PlanDto } from '@chatwithdoc/shared-types';
import { PrismaService } from '../prisma/prisma.service';

function toDto(plan: Plan): PlanDto {
  return {
    id: plan.id,
    name: plan.name,
    maxDocuments: plan.maxDocuments,
    maxStorageBytes: Number(plan.maxStorageBytes),
    maxMessagesPerMonth: plan.maxMessagesPerMonth,
    maxDocSizeBytes: plan.maxDocSizeBytes,
  };
}

@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<PlanDto[]> {
    const plans = await this.prisma.client.plan.findMany({ orderBy: { maxDocuments: 'asc' } });
    return plans.map(toDto);
  }
}
