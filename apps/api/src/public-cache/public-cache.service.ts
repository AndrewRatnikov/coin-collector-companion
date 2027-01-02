import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { loadLatestSpotPriceRows, loadLatestSpotPrices, spotPricesAt } from '../melt/melt';
import type { LatestSpotPriceRows, LatestSpotPrices } from '../melt/melt';
import { MemoryCache } from './memory-cache';
import type { MemoryCacheStats } from './memory-cache';

/**
 * What a cached entry depends on. Invalidating a tag drops every entry that carries it:
 * - `coins`: any coin's data (catalog lists, facets, the coin snapshot, set details with coins)
 * - `user-sets`: the public set list and public set details
 * - `checklists`: the curated (canonical) set list and details, changed only by seed:canonical
 * - `spot-prices`: the latest silver and gold prices
 * - `shared-sets`: the ids of the sets whose owner shares their progress, never the progress itself
 */
export type PublicCacheTag = 'coins' | 'user-sets' | 'checklists' | 'spot-prices' | 'shared-sets';

export interface PublicCacheSettings {
  /** false: every read goes to the database, exactly as before the cache (PUBLIC_CACHE=off). */
  enabled: boolean;
  ttlMs: number;
  /** Responses only; the coin snapshot and the spot prices are kept outside this limit. */
  maxEntries: number;
  /** Responses only, measured as JSON characters. */
  maxBytes: number;
  now: () => number;
}

export const PUBLIC_CACHE_SETTINGS = Symbol('PUBLIC_CACHE_SETTINGS');

export const DAY_MS = 86_400_000;

export const DEFAULT_PUBLIC_CACHE_SETTINGS: PublicCacheSettings = {
  enabled: true,
  ttlMs: DAY_MS,
  maxEntries: 2000,
  maxBytes: 32 * 1024 * 1024,
  now: Date.now,
};

/** Reads PUBLIC_CACHE: `off`, `false` or `0` turns the cache off; anything else leaves it on. */
export function publicCacheEnabled(value: string | undefined): boolean {
  return !['off', 'false', '0'].includes((value ?? '').trim().toLowerCase());
}

function jsonSize(value: unknown): number {
  return JSON.stringify(value)?.length ?? 0;
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Anonymous public reads, held in this process's memory so that, once warm, they run no database
 * query (ADR 2026-12-25-public-reads-served-from-api-memory). Relies on a single API instance:
 * another instance would keep its own copy and never hear about this one's invalidations.
 *
 * Signed-in requests never come here: callers decide that before they call `remember`.
 */
@Injectable()
export class PublicCacheService {
  private readonly logger = new Logger(PublicCacheService.name);
  /** Response bodies keyed by route and normalized query; bounded by count and size. */
  private readonly responses: MemoryCache;
  /** A few long-lived values (the approved coin snapshot, the spot prices); never evicted. */
  private readonly pinned: MemoryCache;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PUBLIC_CACHE_SETTINGS) private readonly settings: PublicCacheSettings,
  ) {
    this.responses = new MemoryCache({
      ttlMs: settings.ttlMs,
      maxEntries: settings.maxEntries,
      maxBytes: settings.maxBytes,
      sizeOf: jsonSize,
      now: settings.now,
    });
    this.pinned = new MemoryCache({ ttlMs: settings.ttlMs, maxEntries: 16, now: settings.now });
  }

  get enabled(): boolean {
    return this.settings.enabled;
  }

  /** A response for anonymous callers: from memory, or loaded once and kept. */
  remember<T>(key: string, tags: readonly PublicCacheTag[], load: () => Promise<T>): Promise<T> {
    if (!this.settings.enabled) return load();
    return this.responses.get(key, tags, load);
  }

  /** Like remember, for the few large values that must not be evicted by response traffic. */
  rememberPinned<T>(key: string, tags: readonly PublicCacheTag[], load: () => Promise<T>): Promise<T> {
    if (!this.settings.enabled) return load();
    return this.pinned.get(key, tags, load);
  }

  /** The latest silver and gold prices, with `stale` computed now. One query until they change. */
  async latestSpotPrices(): Promise<LatestSpotPrices> {
    const now = new Date(this.settings.now());
    if (!this.settings.enabled) return loadLatestSpotPrices(this.prisma, now);
    const rows = await this.pinned.get<LatestSpotPriceRows>('spot-prices', ['spot-prices'], () =>
      loadLatestSpotPriceRows(this.prisma),
    );
    return spotPricesAt(rows, now);
  }

  /**
   * Called right after the daily fetch stored new prices, while the database is awake: loads
   * them into memory now. A failure is logged; the next request that needs them loads them.
   */
  async reloadSpotPrices(): Promise<void> {
    if (!this.settings.enabled) return;
    this.pinned.invalidate('spot-prices');
    try {
      await this.latestSpotPrices();
    } catch (err) {
      this.logger.error(`Could not reload the spot prices into memory: ${messageOf(err)}`);
    }
  }

  invalidate(...tags: PublicCacheTag[]): void {
    for (const tag of tags) {
      this.responses.invalidate(tag);
      this.pinned.invalidate(tag);
    }
  }

  /** Drops everything (POST /cache/clear, after an import or seed). */
  clear(): void {
    this.responses.clear();
    this.pinned.clear();
  }

  stats(): { responses: MemoryCacheStats; pinned: MemoryCacheStats } {
    return { responses: this.responses.stats(), pinned: this.pinned.stats() };
  }
}
