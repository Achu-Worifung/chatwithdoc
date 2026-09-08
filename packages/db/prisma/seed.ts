import { PrismaClient } from '../generated/client';

const prisma = new PrismaClient();

const MB = 1024 * 1024;
const GB = 1024 * MB;

async function main(): Promise<void> {
  await prisma.plan.upsert({
    where: { id: 'free' },
    update: {},
    create: {
      id: 'free',
      name: 'Free',
      stripePriceId: null,
      maxDocuments: 5,
      maxStorageBytes: BigInt(50 * MB),
      maxMessagesPerMonth: 50,
      maxDocSizeBytes: 10 * MB,
    },
  });

  await prisma.plan.upsert({
    where: { id: 'pro' },
    update: {},
    create: {
      id: 'pro',
      name: 'Pro',
      stripePriceId: process.env.STRIPE_PRICE_ID_PRO ?? null,
      maxDocuments: 200,
      maxStorageBytes: BigInt(10 * GB),
      maxMessagesPerMonth: 2000,
      maxDocSizeBytes: 25 * MB,
    },
  });

  console.log('Seeded plans: free, pro');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
