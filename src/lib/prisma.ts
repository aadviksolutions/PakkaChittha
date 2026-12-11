import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { getCloudflareContext } from '@opennextjs/cloudflare';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const requestScopedClients = new WeakMap<object, PrismaClient>();

function createPrismaClient(connectionString?: string): PrismaClient {
  const connStr = connectionString ?? process.env.DATABASE_URL;
  const isLocal =
    !connStr ||
    connStr.includes('localhost') ||
    connStr.includes('127.0.0.1');
  const isSslDisabled = connStr?.includes('sslmode=disable');

  const pool = new Pool({
    connectionString: connStr,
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

function getPrismaClient(): PrismaClient {
  try {
    const cf = getCloudflareContext();
    if (cf?.ctx) {
      let client = requestScopedClients.get(cf.ctx);
      if (!client) {
        const cfEnv = cf.env as unknown as Record<string, string | undefined>;
        const connStr = cfEnv?.DATABASE_URL ?? process.env.DATABASE_URL;
        client = createPrismaClient(connStr);
        requestScopedClients.set(cf.ctx, client);
      }
      return client;
    }
  } catch {
    // Not inside a Cloudflare Worker request context (Node.js dev/build/CLI)
  }

  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = getPrismaClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});

export default prisma;
