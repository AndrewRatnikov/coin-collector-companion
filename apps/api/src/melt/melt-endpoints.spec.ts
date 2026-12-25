/**
 * Tests for: melt value on the service reads, and GET /collection/melt
 * Contract source: runs/run_20261221_212338/plan.md § Interface Contract → API: melt.ts, GET /collection/melt,
 *                  Approach §4 (routes with melt value) and the Tester notes (API)
 * Covers criteria: #5 (no melt key for metal none), #11 (melt on coin detail, collection and set reads),
 *                  #12 (GET /collection/melt totals) (from prd.md)
 *
 * CONTRACT_GAPs: none
 *
 * Prisma is a plain mock with spotPrice.findFirst; no real database. The services are built directly with
 * `new Service(prismaMock)`.
 */

import { publicCacheForTests } from '../public-cache/testing';
import { Reflector } from '@nestjs/core';
import { CATALOG_COIN_SELECT, CatalogService } from '../catalog/catalog.service';
import { CollectionController } from '../collection/collection.controller';
import { CollectionService } from '../collection/collection.service';
import { FindCollectionQueryDto } from '../collection/dto/find-collection-query.dto';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { SetsService } from '../sets/sets.service';

const FETCHED_AT = new Date('2026-12-21T06:00:01.000Z');
const SILVER_ROW = { pricePerOztUsd: new Prisma.Decimal('30'), fetchedAt: FETCHED_AT };
const GOLD_ROW = { pricePerOztUsd: new Prisma.Decimal('4000'), fetchedAt: FETCHED_AT };
const SILVER_SPOT = { pricePerOztUsd: 30, fetchedAt: '2026-12-21T06:00:01.000Z', stale: false };

const MORGAN = { id: 'coin-morgan', name: 'Morgan Dollar', metal: 'silver', purity: 0.9, pureMetalOzt: 0.7734 };
const CENT = { id: 'coin-cent', name: 'Lincoln Cent', metal: 'none', purity: null, pureMetalOzt: null };

/** silver price first, then gold, as loadLatestSpotPrices asks for them. */
function priceMock(silver: unknown, gold: unknown): jest.Mock {
  return jest.fn().mockResolvedValueOnce(silver).mockResolvedValueOnce(gold);
}

function asPrisma(mock: unknown): PrismaService {
  return mock as PrismaService;
}

// The pinned fetchedAt must stay fresh whatever day the tests run: prices go stale after 72 hours.
beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-21T07:00:00.000Z') });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('CATALOG_COIN_SELECT', () => {
  it('selects the three metal columns', () => {
    for (const column of ['metal', 'purity', 'pureMetalOzt']) {
      expect(CATALOG_COIN_SELECT).toHaveProperty(column, true);
    }
  });
});

describe('CatalogService.findOne melt', () => {
  it('adds melt to a silver coin: Morgan at 30 is 23.20', async () => {
    const findFirst = priceMock(SILVER_ROW, null);
    const prisma = { coin: { findUnique: jest.fn().mockResolvedValue({ ...MORGAN }) }, spotPrice: { findFirst } };

    const result = await new CatalogService(asPrisma(prisma), publicCacheForTests(prisma)).findOne('coin-morgan');

    expect(result).toMatchObject({ id: 'coin-morgan' });
    expect((result as { melt?: unknown }).melt).toEqual({ metal: 'silver', valueUsd: 23.2, spot: SILVER_SPOT });
  });

  it('follows the price: silver at 40 gives 30.94', async () => {
    const findFirst = priceMock({ pricePerOztUsd: new Prisma.Decimal('40'), fetchedAt: FETCHED_AT }, null);
    const prisma = { coin: { findUnique: jest.fn().mockResolvedValue({ ...MORGAN }) }, spotPrice: { findFirst } };

    const result = await new CatalogService(asPrisma(prisma), publicCacheForTests(prisma)).findOne('coin-morgan');

    expect((result as { melt?: { valueUsd: number } }).melt?.valueUsd).toBe(30.94);
  });

  it('gives melt null when there is no price yet', async () => {
    const findFirst = priceMock(null, null);
    const prisma = { coin: { findUnique: jest.fn().mockResolvedValue({ ...MORGAN }) }, spotPrice: { findFirst } };

    const result = await new CatalogService(asPrisma(prisma), publicCacheForTests(prisma)).findOne('coin-morgan');

    expect('melt' in result).toBe(true);
    expect((result as { melt?: unknown }).melt).toBeNull();
  });

  it('returns the very same row, with no melt key and no price query, for a coin with metal none', async () => {
    const cent = { ...CENT };
    const findFirst = jest.fn();
    const prisma = { coin: { findUnique: jest.fn().mockResolvedValue(cent) }, spotPrice: { findFirst } };

    const result = await new CatalogService(asPrisma(prisma), publicCacheForTests(prisma)).findOne('coin-cent');

    expect(result).toBe(cent);
    expect('melt' in result).toBe(false);
    expect(findFirst).not.toHaveBeenCalled();
  });
});

describe('CollectionService.findAll melt', () => {
  const owned = (coin: Record<string, unknown>) => ({
    userId: 'user-1',
    coinId: coin.id,
    ownedAt: new Date('2026-01-01T00:00:00.000Z'),
    grade: null,
    quantity: 1,
    pricePaid: null,
    currency: null,
    note: null,
    coin,
  });

  it('adds melt to the silver coin and none to the cent, with one price read', async () => {
    const findFirst = priceMock(SILVER_ROW, null);
    const prisma = {
      ownership: { findMany: jest.fn().mockResolvedValue([owned({ ...MORGAN }), owned({ ...CENT })]) },
      spotPrice: { findFirst },
    };

    const result = await new CollectionService(asPrisma(prisma)).findAll('user-1', new FindCollectionQueryDto());

    expect(result).toHaveLength(2);
    expect((result[0].coin as { melt?: unknown }).melt).toEqual({
      metal: 'silver',
      valueUsd: 23.2,
      spot: SILVER_SPOT,
    });
    expect('melt' in result[1].coin).toBe(false);
    expect(findFirst).toHaveBeenCalledTimes(2);
  });

  it('runs no price query when the collection has no silver or gold', async () => {
    const findFirst = jest.fn();
    const prisma = {
      ownership: { findMany: jest.fn().mockResolvedValue([owned({ ...CENT })]) },
      spotPrice: { findFirst },
    };

    const result = await new CollectionService(asPrisma(prisma)).findAll('user-1', new FindCollectionQueryDto());

    expect('melt' in result[0].coin).toBe(false);
    expect(findFirst).not.toHaveBeenCalled();
  });
});

describe('CollectionService.getMelt', () => {
  const row = (quantity: number, coin: { metal: string; pureMetalOzt: number | null }) => ({ quantity, coin });

  it('reads only the silver and gold rows of the user, with only the fields it needs', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = { ownership: { findMany }, spotPrice: { findFirst: priceMock(SILVER_ROW, GOLD_ROW) } };

    await new CollectionService(asPrisma(prisma)).getMelt('user-7');

    expect(findMany).toHaveBeenCalledWith({
      where: { userId: 'user-7', coin: { metal: { in: ['silver', 'gold'] } } },
      select: { quantity: true, coin: { select: { metal: true, pureMetalOzt: true } } },
    });
  });

  it('counts each copy: three Morgans at 30 are 69.61, gold is 0 with no gold price', async () => {
    const prisma = {
      ownership: { findMany: jest.fn().mockResolvedValue([row(3, { metal: 'silver', pureMetalOzt: 0.7734 })]) },
      spotPrice: { findFirst: priceMock(SILVER_ROW, null) },
    };

    const result = await new CollectionService(asPrisma(prisma)).getMelt('user-1');

    expect(result).toEqual({
      silver: { totalUsd: 69.61, spot: SILVER_SPOT },
      gold: { totalUsd: 0, spot: null },
      totalUsd: 69.61,
    });
  });

  it('splits silver and gold and adds them', async () => {
    const prisma = {
      ownership: {
        findMany: jest.fn().mockResolvedValue([
          row(1, { metal: 'silver', pureMetalOzt: 0.7734 }),
          row(2, { metal: 'gold', pureMetalOzt: 0.2419 }),
        ]),
      },
      spotPrice: { findFirst: priceMock(SILVER_ROW, GOLD_ROW) },
    };

    const result = await new CollectionService(asPrisma(prisma)).getMelt('user-1');

    expect(result.silver.totalUsd).toBe(23.2);
    expect(result.gold.totalUsd).toBe(1935.2);
    expect(result.totalUsd).toBe(1958.4);
    expect(result.gold.spot).toEqual({ pricePerOztUsd: 4000, fetchedAt: '2026-12-21T06:00:01.000Z', stale: false });
  });

  it('gives null totals when silver is owned and has no price', async () => {
    const prisma = {
      ownership: { findMany: jest.fn().mockResolvedValue([row(1, { metal: 'silver', pureMetalOzt: 0.7734 })]) },
      spotPrice: { findFirst: priceMock(null, GOLD_ROW) },
    };

    const result = await new CollectionService(asPrisma(prisma)).getMelt('user-1');

    expect(result.silver).toEqual({ totalUsd: null, spot: null });
    expect(result.totalUsd).toBeNull();
  });

  it('gives zero totals when the user owns no silver or gold', async () => {
    const prisma = {
      ownership: { findMany: jest.fn().mockResolvedValue([]) },
      spotPrice: { findFirst: priceMock(SILVER_ROW, GOLD_ROW) },
    };

    const result = await new CollectionService(asPrisma(prisma)).getMelt('user-1');

    expect(result.silver.totalUsd).toBe(0);
    expect(result.gold.totalUsd).toBe(0);
    expect(result.totalUsd).toBe(0);
  });
});

describe('CollectionController.getMelt', () => {
  const user: AuthenticatedUser = { userId: 'user-1', email: 'a@example.com' };

  it('delegates to the service with the user id and returns its result', async () => {
    const melt = { silver: { totalUsd: 1, spot: null }, gold: { totalUsd: 0, spot: null }, totalUsd: 1 };
    const getMelt = jest.fn().mockResolvedValue(melt);
    const controller = new CollectionController({ getMelt } as unknown as CollectionService);

    const result = await controller.getMelt(user);

    expect(getMelt).toHaveBeenCalledWith('user-1');
    expect(result).toBe(melt);
  });

  it('is not public (the global JWT guard applies)', () => {
    const handler = CollectionController.prototype.getMelt;
    expect(new Reflector().get(IS_PUBLIC_KEY, handler)).toBeUndefined();
  });
});

describe('SetsService melt on the four detail reads', () => {
  const canonicalSlot = (coin: Record<string, unknown>, position: number) => ({
    id: `slot-${position}`,
    position,
    coin,
  });

  it('findCanonicalById adds melt to the silver coin only', async () => {
    const findFirst = priceMock(SILVER_ROW, null);
    const prisma = {
      canonicalSet: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'c1',
          name: 'Dollars',
          coins: [canonicalSlot({ ...MORGAN }, 1), canonicalSlot({ ...CENT }, 2)],
        }),
      },
      spotPrice: { findFirst },
    };

    const result = await new SetsService(asPrisma(prisma), publicCacheForTests(prisma)).findCanonicalById('c1');

    expect((result.coins[0].coin as { melt?: { valueUsd: number } }).melt?.valueUsd).toBe(23.2);
    expect('melt' in result.coins[1].coin).toBe(false);
  });

  it('findCanonicalById runs no price query for a set of cents', async () => {
    const findFirst = jest.fn();
    const prisma = {
      canonicalSet: {
        findUnique: jest.fn().mockResolvedValue({ id: 'c1', name: 'Cents', coins: [canonicalSlot({ ...CENT }, 1)] }),
      },
      spotPrice: { findFirst },
    };

    await new SetsService(asPrisma(prisma), publicCacheForTests(prisma)).findCanonicalById('c1');

    expect(findFirst).not.toHaveBeenCalled();
  });

  it('findPublicById adds melt, and gives null melt when the metal has no price', async () => {
    const findFirst = priceMock(null, null);
    const prisma = {
      userSet: {
        findUnique: jest.fn().mockResolvedValue({
          id: 's1',
          name: 'Mine',
          coins: [canonicalSlot({ ...MORGAN }, 1)],
        }),
      },
      spotPrice: { findFirst },
    };

    const result = await new SetsService(asPrisma(prisma), publicCacheForTests(prisma)).findPublicById('s1');

    expect('melt' in result.coins[0].coin).toBe(true);
    expect((result.coins[0].coin as { melt?: unknown }).melt).toBeNull();
  });

  it('getGaps adds melt to the slot coins and keeps the ownerships out of them', async () => {
    const findFirst = priceMock(SILVER_ROW, null);
    const prisma = {
      userSet: {
        findUnique: jest.fn().mockResolvedValue({
          id: 's1',
          minGrade: null,
          coins: [
            canonicalSlot({ ...MORGAN, ownerships: [{ grade: null, quantity: 1, pricePaid: null, note: null }] }, 1),
            canonicalSlot({ ...CENT, ownerships: [] }, 2),
          ],
        }),
      },
      spotPrice: { findFirst },
    };

    const result = await new SetsService(asPrisma(prisma), publicCacheForTests(prisma)).getGaps('user-1', 's1');

    expect(result.slots).toHaveLength(2);
    expect((result.slots[0].coin as { melt?: { valueUsd: number } }).melt?.valueUsd).toBe(23.2);
    expect('ownerships' in result.slots[0].coin).toBe(false);
    expect('melt' in result.slots[1].coin).toBe(false);
  });

  it('getGaps runs no price query when no slot coin is precious', async () => {
    const findFirst = jest.fn();
    const prisma = {
      userSet: {
        findUnique: jest.fn().mockResolvedValue({
          id: 's1',
          minGrade: null,
          coins: [canonicalSlot({ ...CENT, ownerships: [] }, 1)],
        }),
      },
      spotPrice: { findFirst },
    };

    await new SetsService(asPrisma(prisma), publicCacheForTests(prisma)).getGaps('user-1', 's1');

    expect(findFirst).not.toHaveBeenCalled();
  });

  it('getCanonicalGaps adds melt to a gold slot coin', async () => {
    const findFirst = priceMock(null, GOLD_ROW);
    const eagle = { id: 'coin-eagle', name: 'Half Eagle', metal: 'gold', purity: 0.9, pureMetalOzt: 0.2419 };
    const prisma = {
      canonicalSet: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'c1',
          coins: [canonicalSlot({ ...eagle, ownerships: [] }, 1)],
        }),
      },
      spotPrice: { findFirst },
    };

    const result = await new SetsService(asPrisma(prisma), publicCacheForTests(prisma)).getCanonicalGaps('user-1', 'c1');

    expect((result.slots[0].coin as { melt?: { metal: string; valueUsd: number } }).melt).toMatchObject({
      metal: 'gold',
      valueUsd: 967.6,
    });
  });
});
