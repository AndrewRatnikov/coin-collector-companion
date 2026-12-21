/**
 * Tests for: apps/api/src/melt/melt.ts and the stale-price rule in @coin-collector/shared
 * Contract source: runs/run_20261221_212338/plan.md § Interface Contract → Shared; API: melt.ts
 * Covers criteria: #9 (stale rule), #10 (compute on read, cents), #12 (collection totals), #15 (calculation tests)
 *
 * CONTRACT_GAPs: none
 *
 * No database: loadLatestSpotPrices and createMeltAdder get a small mock with spotPrice.findFirst.
 */

import { isSpotPriceStale, SPOT_PRICE_STALE_AFTER_MS } from '@coin-collector/shared';
import type { SpotPriceInfo } from '@coin-collector/shared';
import { Prisma } from '../generated/prisma/client';
import {
  coinMelt,
  collectionMelt,
  createMeltAdder,
  loadLatestSpotPrices,
  roundUsd,
} from './melt';
import type { LatestSpotPrices, SpotPriceReader } from './melt';

const NOW = new Date('2026-12-21T12:00:00.000Z');
const HOUR = 3_600_000;

function price(pricePerOztUsd: number, stale = false): SpotPriceInfo {
  return { pricePerOztUsd, fetchedAt: '2026-12-21T06:00:01.000Z', stale };
}

function prices(overrides: Partial<LatestSpotPrices> = {}): LatestSpotPrices {
  return { silver: price(30), gold: price(4000), ...overrides };
}

const MORGAN = { metal: 'silver' as const, pureMetalOzt: 0.7734 };
const EAGLE = { metal: 'gold' as const, pureMetalOzt: 0.2419 };
const CENT = { metal: 'none' as const, pureMetalOzt: null };

function present<T>(value: T | null): T {
  if (value === null) throw new Error('expected a value, got null');
  return value;
}

function readerWith(findFirst: jest.Mock): SpotPriceReader {
  return { spotPrice: { findFirst } } as unknown as SpotPriceReader;
}

describe('isSpotPriceStale / SPOT_PRICE_STALE_AFTER_MS', () => {
  it('is 72 hours in milliseconds', () => {
    expect(SPOT_PRICE_STALE_AFTER_MS).toBe(72 * HOUR);
    expect(SPOT_PRICE_STALE_AFTER_MS).toBe(259_200_000);
  });

  it('is not stale at exactly 72 hours, and stale 1 ms later', () => {
    expect(isSpotPriceStale(new Date(NOW.getTime() - 72 * HOUR), NOW)).toBe(false);
    expect(isSpotPriceStale(new Date(NOW.getTime() - 72 * HOUR - 1), NOW)).toBe(true);
  });

  it('is not stale for a fresh price or one a day old', () => {
    expect(isSpotPriceStale(NOW, NOW)).toBe(false);
    expect(isSpotPriceStale(new Date(NOW.getTime() - 24 * HOUR), NOW)).toBe(false);
  });

  it('is stale for a price ten days old', () => {
    expect(isSpotPriceStale(new Date(NOW.getTime() - 240 * HOUR), NOW)).toBe(true);
  });

  it('accepts an ISO string as well as a Date', () => {
    expect(isSpotPriceStale('2026-12-18T12:00:00.000Z', NOW)).toBe(false);
    expect(isSpotPriceStale('2026-12-18T11:59:59.999Z', NOW)).toBe(true);
  });

  it('is not stale for a price dated after now', () => {
    expect(isSpotPriceStale(new Date(NOW.getTime() + HOUR), NOW)).toBe(false);
  });
});

describe('roundUsd', () => {
  it('rounds to cents', () => {
    expect(roundUsd(2.3456)).toBe(2.35);
    expect(roundUsd(2.341)).toBe(2.34);
    expect(roundUsd(69.606)).toBe(69.61);
    expect(roundUsd(0)).toBe(0);
  });

  it('rounds a sub-cent amount to zero', () => {
    expect(roundUsd(0.004)).toBe(0);
  });
});

describe('coinMelt', () => {
  it('multiplies the pure weight by the silver price: Morgan at 30 is 23.20', () => {
    expect(coinMelt(MORGAN, prices())).toEqual({ metal: 'silver', valueUsd: 23.2, spot: price(30) });
  });

  it('changes with the price (40 gives 30.94)', () => {
    const result = coinMelt(MORGAN, prices({ silver: price(40) }));
    expect(result).toEqual({ metal: 'silver', valueUsd: 30.94, spot: price(40) });
  });

  it('uses the gold price for a gold coin', () => {
    expect(coinMelt(EAGLE, prices())).toEqual({ metal: 'gold', valueUsd: 967.6, spot: price(4000) });
  });

  it('carries a stale flag through unchanged', () => {
    const result = coinMelt(EAGLE, prices({ gold: price(4000, true) }));
    expect(result?.spot.stale).toBe(true);
    expect(result?.valueUsd).toBe(967.6);
  });

  it('gives undefined for a coin with no precious metal', () => {
    expect(coinMelt(CENT, prices())).toBeUndefined();
    expect(coinMelt({ metal: null, pureMetalOzt: null }, prices())).toBeUndefined();
    expect(coinMelt({}, prices())).toBeUndefined();
  });

  it('treats a metal without a pure weight as no precious metal', () => {
    expect(coinMelt({ metal: 'silver', pureMetalOzt: null }, prices())).toBeUndefined();
    expect(coinMelt({ metal: 'gold' }, prices())).toBeUndefined();
  });

  it('gives null when the metal is precious but has no price yet', () => {
    expect(coinMelt(MORGAN, prices({ silver: null }))).toBeNull();
    expect(coinMelt(EAGLE, prices({ gold: null }))).toBeNull();
  });

  it('uses only the price of its own metal', () => {
    expect(coinMelt(MORGAN, prices({ gold: null }))?.valueUsd).toBe(23.2);
    expect(coinMelt(EAGLE, prices({ silver: null }))?.valueUsd).toBe(967.6);
  });
});

describe('collectionMelt', () => {
  it('counts every copy and rounds once: three Morgans at 30 are 69.61, not 3 x 23.20', () => {
    const result = collectionMelt([{ quantity: 3, coin: MORGAN }], prices());
    expect(result.silver.totalUsd).toBe(69.61);
    expect(result.silver.totalUsd).not.toBe(69.6);
    expect(result.totalUsd).toBe(69.61);
    expect(result.silver.spot).toEqual(price(30));
  });

  it('sums several rows of the same metal', () => {
    const result = collectionMelt(
      [
        { quantity: 2, coin: MORGAN },
        { quantity: 1, coin: { metal: 'silver', pureMetalOzt: 0.0723 } },
      ],
      prices(),
    );
    // (2 x 0.7734 + 0.0723) x 30 = 48.573
    expect(result.silver.totalUsd).toBe(48.57);
  });

  it('splits silver and gold and adds them for the overall total', () => {
    const result = collectionMelt(
      [
        { quantity: 1, coin: MORGAN },
        { quantity: 2, coin: EAGLE },
      ],
      prices(),
    );
    expect(result.silver.totalUsd).toBe(23.2);
    expect(result.gold.totalUsd).toBe(1935.2);
    expect(result.totalUsd).toBe(1958.4);
    expect(result.gold.spot).toEqual(price(4000));
  });

  it('sums unrounded and rounds the overall total once (can differ by a cent from silver + gold)', () => {
    const silver = { metal: 'silver' as const, pureMetalOzt: 0.2164 };
    const gold = { metal: 'gold' as const, pureMetalOzt: 0.2164 };
    const result = collectionMelt(
      [
        { quantity: 1, coin: silver },
        { quantity: 1, coin: gold },
      ],
      prices({ silver: price(10), gold: price(10) }),
    );
    expect(result.silver.totalUsd).toBe(2.16);
    expect(result.gold.totalUsd).toBe(2.16);
    expect(result.totalUsd).toBe(4.33);
  });

  it('gives 0 for a metal the user does not own, with or without a price, and the overall total ignores it', () => {
    const withGoldPrice = collectionMelt([{ quantity: 1, coin: MORGAN }], prices());
    expect(withGoldPrice.gold.totalUsd).toBe(0);
    expect(withGoldPrice.totalUsd).toBe(23.2);

    const noGoldPrice = collectionMelt([{ quantity: 1, coin: MORGAN }], prices({ gold: null }));
    expect(noGoldPrice.gold).toEqual({ totalUsd: 0, spot: null });
    expect(noGoldPrice.totalUsd).toBe(23.2);
  });

  it('gives null for an owned metal with no price, and a null overall total', () => {
    const result = collectionMelt(
      [
        { quantity: 1, coin: MORGAN },
        { quantity: 1, coin: EAGLE },
      ],
      prices({ silver: null }),
    );
    expect(result.silver).toEqual({ totalUsd: null, spot: null });
    expect(result.gold.totalUsd).toBe(967.6);
    expect(result.totalUsd).toBeNull();
  });

  it('gives a null overall total when only gold is owned and has no price', () => {
    const result = collectionMelt([{ quantity: 1, coin: EAGLE }], prices({ gold: null }));
    expect(result.gold.totalUsd).toBeNull();
    expect(result.silver.totalUsd).toBe(0);
    expect(result.totalUsd).toBeNull();
  });

  it('gives zeros for an empty collection', () => {
    const result = collectionMelt([], prices());
    expect(result.silver.totalUsd).toBe(0);
    expect(result.gold.totalUsd).toBe(0);
    expect(result.totalUsd).toBe(0);
  });

  it('ignores coins with no precious metal or no pure weight', () => {
    const result = collectionMelt(
      [
        { quantity: 5, coin: CENT },
        { quantity: 2, coin: { metal: 'silver', pureMetalOzt: null } },
        { quantity: 1, coin: MORGAN },
      ],
      prices(),
    );
    expect(result.silver.totalUsd).toBe(23.2);
    expect(result.gold.totalUsd).toBe(0);
  });

  it('reports a stale price on its metal', () => {
    const result = collectionMelt(
      [
        { quantity: 1, coin: MORGAN },
        { quantity: 1, coin: EAGLE },
      ],
      prices({ gold: price(4000, true) }),
    );
    expect(result.gold.spot?.stale).toBe(true);
    expect(result.silver.spot?.stale).toBe(false);
  });
});

describe('loadLatestSpotPrices', () => {
  it('reads the latest silver row, then the latest gold row, and maps them', async () => {
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce({
        pricePerOztUsd: new Prisma.Decimal('22.905'),
        fetchedAt: new Date('2026-12-21T06:00:01.000Z'),
      })
      .mockResolvedValueOnce({
        pricePerOztUsd: new Prisma.Decimal('1923.86'),
        fetchedAt: new Date('2026-12-21T06:00:01.000Z'),
      });

    const result = await loadLatestSpotPrices(readerWith(findFirst), NOW);

    expect(findFirst).toHaveBeenCalledTimes(2);
    expect(findFirst).toHaveBeenNthCalledWith(1, {
      where: { metal: 'silver' },
      orderBy: { fetchedAt: 'desc' },
      select: { pricePerOztUsd: true, fetchedAt: true },
    });
    expect(findFirst).toHaveBeenNthCalledWith(2, {
      where: { metal: 'gold' },
      orderBy: { fetchedAt: 'desc' },
      select: { pricePerOztUsd: true, fetchedAt: true },
    });
    expect(result.silver).toEqual({
      pricePerOztUsd: 22.905,
      fetchedAt: '2026-12-21T06:00:01.000Z',
      stale: false,
    });
    expect(result.gold).toEqual({
      pricePerOztUsd: 1923.86,
      fetchedAt: '2026-12-21T06:00:01.000Z',
      stale: false,
    });
    expect(typeof result.silver?.pricePerOztUsd).toBe('number');
  });

  it('marks a price older than 72 hours stale and a younger one not, per metal', async () => {
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce({
        pricePerOztUsd: new Prisma.Decimal('30'),
        fetchedAt: new Date(NOW.getTime() - 72 * HOUR),
      })
      .mockResolvedValueOnce({
        pricePerOztUsd: new Prisma.Decimal('4000'),
        fetchedAt: new Date(NOW.getTime() - 72 * HOUR - 1),
      });

    const result = await loadLatestSpotPrices(readerWith(findFirst), NOW);

    expect(result.silver?.stale).toBe(false);
    expect(result.gold?.stale).toBe(true);
  });

  it('gives null for a metal that has no row', async () => {
    const findFirst = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        pricePerOztUsd: new Prisma.Decimal('4000'),
        fetchedAt: new Date('2026-12-21T06:00:00.000Z'),
      });

    const result = await loadLatestSpotPrices(readerWith(findFirst), NOW);

    expect(result.silver).toBeNull();
    expect(result.gold?.pricePerOztUsd).toBe(4000);
  });
});

describe('createMeltAdder', () => {
  const row = {
    pricePerOztUsd: new Prisma.Decimal('30'),
    fetchedAt: new Date('2026-12-21T06:00:01.000Z'),
  };

  it('gives null and runs no query when no coin is silver or gold', async () => {
    const findFirst = jest.fn();

    const adder = await createMeltAdder(readerWith(findFirst), [CENT, { metal: null }, {}], NOW);

    expect(adder).toBeNull();
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('gives null and runs no query for an empty list', async () => {
    const findFirst = jest.fn();

    expect(await createMeltAdder(readerWith(findFirst), [], NOW)).toBeNull();
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('gives null when the only silver coin has no pure weight', async () => {
    const findFirst = jest.fn();

    const adder = await createMeltAdder(
      readerWith(findFirst),
      [{ metal: 'silver', pureMetalOzt: null }],
      NOW,
    );

    expect(adder).toBeNull();
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('loads the prices once and adds melt to a precious coin without touching the original', async () => {
    const findFirst = jest.fn().mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    const coin = { id: 'c1', ...MORGAN };

    const adder = await createMeltAdder(readerWith(findFirst), [coin], NOW);

    expect(adder).not.toBeNull();
    expect(findFirst).toHaveBeenCalledTimes(2);
    const withMelt = present(adder)(coin);
    expect(withMelt).not.toBe(coin);
    expect(withMelt.id).toBe('c1');
    expect(withMelt.melt).toEqual({
      metal: 'silver',
      valueUsd: 23.2,
      spot: { pricePerOztUsd: 30, fetchedAt: '2026-12-21T06:00:01.000Z', stale: false },
    });
    expect('melt' in coin).toBe(false);
  });

  it('returns the same object for a coin with no precious metal, with no melt key', async () => {
    const findFirst = jest.fn().mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    const morgan = { id: 'c1', ...MORGAN };
    const cent = { id: 'c2', ...CENT };

    const adder = await createMeltAdder(readerWith(findFirst), [morgan, cent], NOW);
    const result = present(adder)(cent);

    expect(result).toBe(cent);
    expect('melt' in result).toBe(false);
  });

  it('gives melt null for a precious coin whose metal has no price', async () => {
    const findFirst = jest.fn().mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    const eagle = { id: 'c3', ...EAGLE };

    const adder = await createMeltAdder(readerWith(findFirst), [{ id: 'c1', ...MORGAN }, eagle], NOW);
    const result = present(adder)(eagle);

    expect('melt' in result).toBe(true);
    expect(result.melt).toBeNull();
  });
});
