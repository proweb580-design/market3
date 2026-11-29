import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.js';

/** The pg adapter every client uses (PrismaService, the seed, DB tests), so all share one pool policy. */
export function createAdapter(connectionString: string) {
  // Serverless instances multiply: keep each one's pool tiny so the database pooler isn't exhausted.
  const max = Number(process.env.DB_POOL_MAX) || (process.env.VERCEL ? 3 : 10);
  return new PrismaPg({ connectionString, max });
}

export function createPrismaClient(connectionString: string) {
  return new PrismaClient({ adapter: createAdapter(connectionString) });
}

export type Db = ReturnType<typeof createPrismaClient>;
