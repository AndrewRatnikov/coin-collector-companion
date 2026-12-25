import { isSpotPriceStale } from '@coin-collector/shared';
import type {
  CoinMelt,
  CoinMetal,
  CollectionMelt,
  CollectionMeltMetal,
  PreciousMetal,
  SpotPriceInfo,
} from '@coin-collector/shared';
import type { PrismaService } from '../prisma/prisma.service';

// Melt value is never stored: it is pure metal weight x latest spot price, computed on read.

export interface MeltCoinFields {
  metal?: CoinMetal | null;
  pureMetalOzt?: number | null;
}

export type LatestSpotPrices = Record<PreciousMetal, SpotPriceInfo | null>;
export type SpotPriceReader = Pick<PrismaService, 'spotPrice'>;
export type MeltAdder = <T extends MeltCoinFields>(coin: T) => T & { melt?: CoinMelt | null };

/** Rounds to cents. */
export function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

/** The coin's silver or gold content; null when it has none (or its pure weight is unknown). */
function preciousContent(coin: MeltCoinFields): { metal: PreciousMetal; ozt: number } | null {
  if (coin.metal !== 'silver' && coin.metal !== 'gold') return null;
  if (coin.pureMetalOzt == null) return null;
  return { metal: coin.metal, ozt: coin.pureMetalOzt };
}

/** undefined: no silver/gold. null: no price for the metal yet. */
export function coinMelt(coin: MeltCoinFields, prices: LatestSpotPrices): CoinMelt | null | undefined {
  const content = preciousContent(coin);
  if (!content) return undefined;
  const spot = prices[content.metal];
  if (!spot) return null;
  return { metal: content.metal, valueUsd: roundUsd(content.ozt * spot.pricePerOztUsd), spot };
}

/**
 * Totals over owned rows, counting every copy. Amounts are summed unrounded and rounded once,
 * so the overall total can differ by a cent from silver + gold.
 */
export function collectionMelt(
  rows: { quantity: number; coin: MeltCoinFields }[],
  prices: LatestSpotPrices,
): CollectionMelt {
  const ounces: Record<PreciousMetal, number> = { silver: 0, gold: 0 };
  for (const { quantity, coin } of rows) {
    const content = preciousContent(coin);
    if (content) ounces[content.metal] += content.ozt * quantity;
  }

  // 0 when none is owned (price or not); null when owned but there is no price.
  const exactTotal = (metal: PreciousMetal): number | null => {
    if (ounces[metal] === 0) return 0;
    const spot = prices[metal];
    return spot ? ounces[metal] * spot.pricePerOztUsd : null;
  };
  const toMetal = (metal: PreciousMetal, total: number | null): CollectionMeltMetal => ({
    totalUsd: total === null ? null : roundUsd(total),
    spot: prices[metal],
  });

  const silver = exactTotal('silver');
  const gold = exactTotal('gold');
  return {
    silver: toMetal('silver', silver),
    gold: toMetal('gold', gold),
    totalUsd: silver === null || gold === null ? null : roundUsd(silver + gold),
  };
}

async function loadLatestSpotPrice(
  db: SpotPriceReader,
  metal: PreciousMetal,
  now: Date,
): Promise<SpotPriceInfo | null> {
  const row = await db.spotPrice.findFirst({
    where: { metal },
    orderBy: { fetchedAt: 'desc' },
    select: { pricePerOztUsd: true, fetchedAt: true },
  });
  if (!row) return null;
  return {
    pricePerOztUsd: Number(row.pricePerOztUsd),
    fetchedAt: row.fetchedAt.toISOString(),
    stale: isSpotPriceStale(row.fetchedAt, now),
  };
}

export async function loadLatestSpotPrices(
  db: SpotPriceReader,
  now: Date = new Date(),
): Promise<LatestSpotPrices> {
  const [silver, gold] = await Promise.all([
    loadLatestSpotPrice(db, 'silver', now),
    loadLatestSpotPrice(db, 'gold', now),
  ]);
  return { silver, gold };
}

/** True when at least one coin has silver or gold content, so its melt needs a spot price. */
export function hasPreciousContent(coins: readonly MeltCoinFields[]): boolean {
  return coins.some((coin) => preciousContent(coin) !== null);
}

/** A function that adds `melt` to one coin, from prices already loaded. */
export function meltAdderFor(prices: LatestSpotPrices): MeltAdder {
  return (coin) => {
    const melt = coinMelt(coin, prices);
    return melt === undefined ? coin : { ...coin, melt };
  };
}

/** Raw latest price rows, kept in memory by PublicCacheService; `stale` is computed per request. */
export type LatestSpotPriceRows = Record<PreciousMetal, { pricePerOztUsd: number; fetchedAt: Date } | null>;

export async function loadLatestSpotPriceRows(db: SpotPriceReader): Promise<LatestSpotPriceRows> {
  const load = async (metal: PreciousMetal) => {
    const row = await db.spotPrice.findFirst({
      where: { metal },
      orderBy: { fetchedAt: 'desc' },
      select: { pricePerOztUsd: true, fetchedAt: true },
    });
    return row ? { pricePerOztUsd: Number(row.pricePerOztUsd), fetchedAt: row.fetchedAt } : null;
  };
  const [silver, gold] = await Promise.all([load('silver'), load('gold')]);
  return { silver, gold };
}

/** The rows as API prices, with `stale` computed against `now`. */
export function spotPricesAt(rows: LatestSpotPriceRows, now: Date = new Date()): LatestSpotPrices {
  const toInfo = (row: LatestSpotPriceRows[PreciousMetal]): SpotPriceInfo | null =>
    row
      ? {
          pricePerOztUsd: row.pricePerOztUsd,
          fetchedAt: row.fetchedAt.toISOString(),
          stale: isSpotPriceStale(row.fetchedAt, now),
        }
      : null;
  return { silver: toInfo(rows.silver), gold: toInfo(rows.gold) };
}

/**
 * Loads the prices once for a list of coins and returns a function that adds `melt` to one coin.
 * null, with no query, when no coin has silver or gold: callers then return their rows as they are.
 */
export async function createMeltAdder<C extends MeltCoinFields>(
  db: SpotPriceReader,
  coins: readonly C[],
  now: Date = new Date(),
): Promise<MeltAdder | null> {
  if (!hasPreciousContent(coins)) return null;
  return meltAdderFor(await loadLatestSpotPrices(db, now));
}
