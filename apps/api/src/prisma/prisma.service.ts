import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

// The single-photo Coin columns replaced by the per-side and combined photo columns. They stay
// in the database until a follow-up contract migration drops them (expand/contract), and are
// left out of every coin read, including `include: { coin: true }`. Remove this, and the omit
// below, in that follow-up run.
export const DEPRECATED_COIN_COLUMNS = { imageUrl: true, imageSource: true, imageLicense: true } as const;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    // Prisma 7 connects through a driver adapter. DATABASE_URL is read when Nest builds this
    // provider, after ConfigModule has loaded apps/api/.env.
    super({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
      omit: { coin: DEPRECATED_COIN_COLUMNS },
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
