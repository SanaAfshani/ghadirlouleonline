import { PrismaClient } from '@/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

/**
 * موقع next build هر worker (۴ تا، next.config) استخر جدای خودش را دارد و پیش‌فرض pg ده اتصال است: ~۴۰ اتصال
 * هم‌زمان کنار سایت لایو. دیتابیس کوچک رانفلر زیر این بار وسط build خاموش و دوباره روشن می‌شد (57P03،
 * ۱۴۰۵/۰۹/۲۲) و دیپلوی می‌شکست. در build کوئری‌ها پشت سه اتصال صف می‌کشند؛ اجرای سایت دست نمی‌خورد.
 */
const BUILD_POOL_MAX = 3;

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL!;
  const building = process.env.NEXT_PHASE === 'phase-production-build';
  const adapter = new PrismaPg({ connectionString, ...(building ? { max: BUILD_POOL_MAX } : {}) });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
