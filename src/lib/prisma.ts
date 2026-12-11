import { PrismaClient } from '@prisma/client/wasm';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  const isLocal =
    !connectionString ||
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1');
  const isSslDisabled = connectionString?.includes('sslmode=disable');

  const pool = new Pool({
    connectionString,
    max: 3,
    idleTimeoutMillis: 1000,
    connectionTimeoutMillis: 10000,
    ssl: isLocal || isSslDisabled ? undefined : { rejectUnauthorized: false },
  });

  const adapter = new PrismaPg(pool as any);

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });
}

const isCloudflareWorker =
  typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';

export const prisma = isCloudflareWorker
  ? createPrismaClient()
  : (globalForPrisma.prisma ?? createPrismaClient());

if (!isCloudflareWorker) {
  globalForPrisma.prisma = prisma;
}

export default prisma;
