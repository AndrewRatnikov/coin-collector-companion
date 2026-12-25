import { Injectable, Logger } from '@nestjs/common';
import type { OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { PRECIOUS_METALS } from '@coin-collector/shared';
import { loadLatestSpotPrices } from '../melt/melt';
import { PrismaService } from '../prisma/prisma.service';
import { PublicCacheService } from '../public-cache/public-cache.service';
import { METALS_DEV_SOURCE, fetchMetalsDevPrices } from './metals-dev';
import type { SpotPriceResult } from './metals-dev';

export const SPOT_PRICE_CRON = '0 6 * * *'; // UTC
export const CATCH_UP_AFTER_MS = 86_400_000; // 24 h

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

// Fetches silver and gold once a day and appends one row per metal. Stored rows are never
// changed or removed, so after a failed fetch the last price stays the latest one. No method
// here ever rejects: a failure is logged and the next run tries again.
@Injectable()
export class SpotPricesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SpotPricesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly cache: PublicCacheService,
  ) {}

  // Not awaited: a slow provider or database must not delay startup.
  onApplicationBootstrap(): void {
    void this.catchUp();
  }

  @Cron(SPOT_PRICE_CRON, { name: 'spot-prices', timeZone: 'UTC' })
  async refreshDaily(): Promise<void> {
    await this.refresh();
  }

  /** Covers a deploy or restart that missed the daily run. */
  async catchUp(): Promise<void> {
    if (!this.readApiKey()) return;
    try {
      const latest = await loadLatestSpotPrices(this.prisma);
      const oldestAllowed = Date.now() - CATCH_UP_AFTER_MS;
      const due = PRECIOUS_METALS.some((metal) => {
        const price = latest[metal];
        return price === null || Date.parse(price.fetchedAt) < oldestAllowed;
      });
      if (!due) return;
    } catch (err) {
      this.logger.error(`Could not check the latest spot prices: ${messageOf(err)}`);
      return;
    }
    await this.refresh();
  }

  async refresh(): Promise<void> {
    const apiKey = this.readApiKey();
    if (!apiKey) return;

    let results: SpotPriceResult[];
    try {
      results = await fetchMetalsDevPrices(apiKey);
    } catch (err) {
      this.logger.error(`Spot prices were not updated: ${messageOf(err)}`);
      return;
    }

    const fetchedAt = new Date();
    let stored = 0;
    for (const result of results) {
      if ('error' in result) {
        this.logger.error(`The ${result.metal} spot price was not updated: ${result.error}`);
        continue;
      }
      const { metal, pricePerOztUsd } = result;
      try {
        await this.prisma.spotPrice.create({
          data: { metal, pricePerOztUsd, fetchedAt, source: METALS_DEV_SOURCE },
        });
        stored += 1;
      } catch (err) {
        this.logger.error(`The ${metal} spot price was not stored: ${messageOf(err)}`);
      }
    }
    // The database is awake now: load the new prices into memory for public melt values.
    if (stored > 0) await this.cache.reloadSpotPrices();
  }

  /** The trimmed key, or null (with a warning) when it is unset or blank. */
  private readApiKey(): string | null {
    const apiKey = this.config.get<string>('METALS_DEV_API_KEY')?.trim();
    if (apiKey) return apiKey;
    this.logger.warn('METALS_DEV_API_KEY is not set, so spot prices are not fetched');
    return null;
  }
}
