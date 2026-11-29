import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '../../generated/prisma/client.js';
import { ENV, type Env } from '../../config/env.js';
import { createAdapter } from './create-client.js';

/** The app-wide Prisma client (one connection pool per process). Connects lazily on first query. */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(ENV) env: Env) {
    super({ adapter: createAdapter(env.DATABASE_URL) });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
