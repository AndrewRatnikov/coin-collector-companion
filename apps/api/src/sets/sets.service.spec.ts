/**
 * Tests for: SetsService
 * Contract source: runs/run_20260719_200109/plan.md § Interface Contract (Service: SetsService)
 *                   runs/run_20260720_070901/plan.md § Interface Contract (Service: SetsService)
 *                   runs/run_20260720_142942/plan.md § Interface Contract (Service: SetsService — new method)
 *                   runs/run_20260720_171320/plan.md § Interface Contract (Test addition: getGaps — no-coins-owned case)
 *                   runs/run_20261013_062900/plan.md § Interface Contract (API: SetsService — coinCount on list methods)
 *                   runs/run_20261018_105617/plan.md § Interface Contract (API: GET /sets, GET /sets/summary)
 *                   runs/run_20261102_194108/plan.md § Interface Contract (API: PATCH /sets/:id, POST /sets clone,
 *                   GET /sets/:id/gaps)
 *                   runs/run_20261130_224602/plan.md § Interface Contract (API: GET /api/v1/sets/public) and
 *                   Approach §2 (the exact Prisma calls of findAllPublic)
 *                   runs/run_20261207_224401/plan.md § Interface Contract (API: SetsService — getSourceUpdates,
 *                   applySourceUpdates, patchCoins dismissals) and Approach §3 (the exact Prisma calls)
 *                   runs/run_20261212_220243/plan.md § Interface Contract (API: GET /sets/:id/gaps)
 * Covers criteria: #1, #3, #4, #5, #6, #7, #8, #9, #10 (from runs/run_20260719_200109/prd.md)
 *                   #1, #2 [validated in dto spec, not here], #3, #4, #5, #6, #7, #8, #9, #10,
 *                   #11, #12, #17 (from runs/run_20260720_070901/prd.md)
 *                   #9, #10, #11 (from runs/run_20260720_142942/prd.md)
 *                   #10 (from runs/run_20260720_171320/prd.md — pins the nonzero-total/zero-owned
 *                   gap-computation case, distinct from the pre-existing zero-*coin*-set case)
 *                   #18, #19, #20 (from runs/run_20261013_062900/prd.md — coinCount from Prisma _count
 *                   on findAllCanonical and findAllPublic, with no _count key leaking out)
 *                   #2, #3, #7 (from runs/run_20261018_105617/prd.md — findAllForUser progress fields,
 *                   getSummary unique-missing dedupe / no sets / suggestion)
 *                   #10, #11, #12, #13, #14, #15 (from runs/run_20261102_194108/prd.md — minGrade update,
 *                   clone does not copy it, gap view grade / needsUpgrade / upgradeCount)
 *                   #1, #2, #3, #5, #6 (from runs/run_20261130_224602/prd.md — findAllPublic: filtered total,
 *                   q, origin, sort orders, in-memory name_asc, counts)
 *                   #6, #7, #8, #9, #10, #11, #12, #13, #14, #16 (from runs/run_20261207_224401/prd.md — set
 *                   sync: new-coins query, apply, patchCoins dismissals)
 *                   #26, R2, R3, R28 (from runs/run_20261212_220243/prd.md — the gap view carries quantity and
 *                   hasDetails on owned slots only, never a price, currency or note; the canonical gaps query and
 *                   response stay as they were)
 *
 * CONTRACT_GAP: none.
 *
 * PrismaService is mocked entirely (userSet.*, userSetCoin.*, canonicalSetCoin.findMany,
 * canonicalSet.*, ownership.*, $transaction) — no real DB or network call. Per plan.md's
 * "exact Prisma calls the Tester's mock must cover" list for patchCoins, $transaction is
 * mocked to invoke its callback with the same mock object used elsewhere, so assertions on
 * e.g. `mockPrismaService.userSetCoin.aggregate` work whether the implementation calls it via
 * the outer `this.prisma` or the transaction callback's `tx` argument — both resolve to the
 * identical mock in this harness (a known limitation of unit-level Prisma transaction testing,
 * documented in plan.md's Risks section; it does not change what is asserted here).
 *
 * For getGaps (run_20260720_142942), userSet.findUnique's fixture stands in for the real
 * Prisma nested select (`coins.coin.ownerships` filtered to `where: { userId: callerId }`
 * at the DB layer) — the mock's `coins[].coin.ownerships` array is pre-shaped as if that
 * filter already ran, since a mocked Prisma client cannot itself apply a WHERE clause.
 * Every getGaps fixture carries `minGrade` (null when the set has no goal), as the real row does.
 *
 * The same holds for findAllForUser and getSummary (run_20261018_105617): the mocked rows are
 * pre-shaped as if the WHERE / include filters already ran.
 *
 * run_20261130_224602: findAllPublic now always passes a `where` object (`{}` when unfiltered), orders
 * `[{ createdAt: 'desc' }, { id: 'asc' }]` by default and returns `counts`. The old assertions that
 * expected `orderBy: { createdAt: 'asc' }` and an undefined `where` are updated; every other test in
 * this file is unchanged. `userSet.count` is called once with no argument (counts.all) and with
 * `{ where }` objects for the rest, so the count mock below answers by argument, not by call order.
 *
 * run_20261207_224401 (set sync): the shared mock gains `userSetDismissedCoin.{createMany,deleteMany}`,
 * because the patchCoins add transaction now also clears dismissals. Every earlier test and assertion is
 * kept unchanged; their set fixtures carry no clone FKs, which means "no source". New describe blocks at
 * the end cover getSourceUpdates, applySourceUpdates and the patchCoins dismissal writes. With mocked
 * Prisma, "a removed / dismissed / other user's pending coin is not offered" is proven by the exact
 * `where` shape (anti-joins + status OR); the e2e suite proves it against a real database.
 *
 * run_20261212_220243: the two assertions on the `ownerships` select of GET /sets/:id/gaps change from
 * `{ grade: true }` to `{ grade: true, quantity: true, pricePaid: true, note: true }`. A new block after the
 * grade block covers `quantity` and `hasDetails` on owned slots, and that a slot never carries price, currency
 * or note. Another block pins that getCanonicalGaps keeps `select: { grade: true }` and its response.
 */

import { PublicCacheService } from '../public-cache/public-cache.service';
import { publicCacheForTests } from '../public-cache/testing';
import { isDeepStrictEqual } from 'node:util';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SetsService } from './sets.service';
import { PrismaService } from '../prisma/prisma.service';
import { CATALOG_COIN_SELECT } from '../catalog/catalog.service';
import { FindPublicSetsQueryDto } from './dto/find-public-sets-query.dto';

function makePublicQuery(overrides: Partial<FindPublicSetsQueryDto> = {}): FindPublicSetsQueryDto {
  return Object.assign(new FindPublicSetsQueryDto(), overrides);
}

describe('SetsService', () => {
  let service: SetsService;
  let mockPrismaService: {
    userSet: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
      count: jest.Mock;
    };
    userSetCoin: {
      findMany: jest.Mock;
      createMany: jest.Mock;
      deleteMany: jest.Mock;
      aggregate: jest.Mock;
    };
    userSetDismissedCoin: {
      createMany: jest.Mock;
      deleteMany: jest.Mock;
    };
    canonicalSet: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
    };
    canonicalSetCoin: {
      findMany: jest.Mock;
    };
    ownership: {
      findMany: jest.Mock;
      upsert: jest.Mock;
      delete: jest.Mock;
      deleteMany: jest.Mock;
      count: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const uuidA = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
  const uuidB = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const uuidC = 'e2c56db5-dffb-48d3-b1c4-63c7981a9b46';

  beforeEach(async () => {
    mockPrismaService = {
      userSet: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
      userSetCoin: {
        findMany: jest.fn().mockResolvedValue([]),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        aggregate: jest.fn().mockResolvedValue({ _max: { position: null } }),
      },
      userSetDismissedCoin: {
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      canonicalSet: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
      },
      canonicalSetCoin: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      ownership: {
        findMany: jest.fn(),
        upsert: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
      $transaction: jest.fn((callback: (tx: unknown) => unknown) => callback(mockPrismaService)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [SetsService, { provide: PrismaService, useValue: mockPrismaService },
        { provide: PublicCacheService, useValue: publicCacheForTests(mockPrismaService) }],
    }).compile();

    service = module.get(SetsService);
  });

  describe('findAllForUser (criterion #1 from run_20260719_200109/prd.md)', () => {
    it('scopes the query to the given userId', async () => {
      await service.findAllForUser('user-1');

      const call = mockPrismaService.userSet.findMany.mock.calls[0][0];
      expect(call.where.userId).toBe('user-1');
    });

    it('returns an empty array when the user has no sets', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([]);

      await expect(service.findAllForUser('user-1')).resolves.toEqual([]);
    });
  });

  describe('findAllForUser — progress fields (criterion #2 from run_20261018_105617/prd.md)', () => {
    function makeCoin(name: string, owned: boolean, extra: Record<string, unknown> = {}) {
      return {
        coinId: `coin-${name}`,
        coin: {
          country: 'Ukraine',
          denomination: '10 Hryvnias',
          year: 2022,
          mintMark: '',
          variety: '',
          name,
          isKeyDate: false,
          ownerships: owned ? [{ coinId: `coin-${name}` }] : [],
          ...extra,
        },
      };
    }

    function makeRow(id: string, name: string, coins: ReturnType<typeof makeCoin>[]) {
      return {
        id,
        userId: 'user-1',
        name,
        clonedFromCanonicalId: null,
        clonedFromUserSetId: null,
        minGrade: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        coins,
      };
    }

    it('asks Prisma for one query ordered by createdAt asc with coins ordered by position and ownerships scoped to the caller', async () => {
      await service.findAllForUser('user-1');

      expect(mockPrismaService.userSet.findMany).toHaveBeenCalledTimes(1);
      const call = mockPrismaService.userSet.findMany.mock.calls[0][0];
      expect(call.where).toEqual({ userId: 'user-1' });
      expect(call.orderBy).toEqual({ createdAt: 'asc' });
      expect(call.include.coins.orderBy).toEqual({ position: 'asc' });
      expect(call.include.coins.select.coin.select.ownerships).toEqual({
        where: { userId: 'user-1' },
        select: { coinId: true },
      });
      expect(mockPrismaService.userSetCoin.findMany).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.findMany).not.toHaveBeenCalled();
    });

    it('adds ownedCount, totalCount and firstMissing and keeps the existing set fields (minGrade included)', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        makeRow('set-1', 'We Are Strong', [
          makeCoin('Kyiv Oblast', true),
          makeCoin('Odesa Oblast', false),
          makeCoin('Lviv Oblast', true),
          makeCoin('Zaporizhzhia Oblast', false),
        ]),
      ]);

      const result = await service.findAllForUser('user-1');

      expect(result).toEqual([
        {
          id: 'set-1',
          userId: 'user-1',
          name: 'We Are Strong',
          clonedFromCanonicalId: null,
          clonedFromUserSetId: null,
          minGrade: null,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          updatedAt: new Date('2026-01-02T00:00:00.000Z'),
          ownedCount: 2,
          totalCount: 4,
          firstMissing: 'Odesa Oblast',
        },
      ]);
    });

    it('carries the stored minGrade through to the list item', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        { ...makeRow('set-1', 'Goal', [makeCoin('Kyiv Oblast', true)]), minGrade: 'XF' },
        makeRow('set-2', 'No goal', [makeCoin('Odesa Oblast', true)]),
      ]);

      const result = await service.findAllForUser('user-1');

      expect(result.map((r) => r.minGrade)).toEqual(['XF', null]);
    });

    it('does not leak the coins key into the response', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        makeRow('set-1', 'A', [makeCoin('Kyiv Oblast', true)]),
      ]);

      const result = await service.findAllForUser('user-1');

      expect(result[0]).not.toHaveProperty('coins');
    });

    it('takes firstMissing from the first unowned coin in position order, not the last', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        makeRow('set-1', 'A', [
          makeCoin('Kyiv Oblast', false),
          makeCoin('Odesa Oblast', false),
        ]),
      ]);

      const [first] = await service.findAllForUser('user-1');
      expect(first.firstMissing).toBe('Kyiv Oblast');

      mockPrismaService.userSet.findMany.mockResolvedValue([
        makeRow('set-1', 'A', [
          makeCoin('Kyiv Oblast', true),
          makeCoin('Odesa Oblast', false),
        ]),
      ]);

      const [second] = await service.findAllForUser('user-1');
      expect(second.firstMissing).toBe('Odesa Oblast');
    });

    it('uses the shared coin title (getCoinName), not the raw name field', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        makeRow('set-1', 'A', [
          makeCoin('Ukraine 10 Hryvnias', false, { year: 2019, mintMark: '', variety: '', isKeyDate: false }),
        ]),
      ]);

      const [item] = await service.findAllForUser('user-1');

      // The name only repeats the country and denomination, so the title falls back to the denomination.
      expect(item.firstMissing).toBe('10 Hryvnias');
    });

    it('returns firstMissing null and ownedCount equal to totalCount for a complete set', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        makeRow('set-1', 'Done', [makeCoin('Kyiv Oblast', true), makeCoin('Odesa Oblast', true)]),
      ]);

      const [item] = await service.findAllForUser('user-1');

      expect(item.ownedCount).toBe(2);
      expect(item.totalCount).toBe(2);
      expect(item.firstMissing).toBeNull();
    });

    it('returns 0, 0 and null for a set with no coins', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([makeRow('set-1', 'Empty', [])]);

      const [item] = await service.findAllForUser('user-1');

      expect(item.ownedCount).toBe(0);
      expect(item.totalCount).toBe(0);
      expect(item.firstMissing).toBeNull();
    });

    it('gives every set its own counts and preserves the row order', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        makeRow('set-1', 'First', [makeCoin('Kyiv Oblast', true), makeCoin('Odesa Oblast', false)]),
        makeRow('set-2', 'Second', [
          makeCoin('Lviv Oblast', false),
          makeCoin('Sumy Oblast', false),
          makeCoin('Poltava Oblast', false),
        ]),
      ]);

      const result = await service.findAllForUser('user-1');

      expect(result.map((r) => r.id)).toEqual(['set-1', 'set-2']);
      expect(result.map((r) => r.ownedCount)).toEqual([1, 0]);
      expect(result.map((r) => r.totalCount)).toEqual([2, 3]);
      expect(result.map((r) => r.firstMissing)).toEqual(['Odesa Oblast', 'Lviv Oblast']);
    });
  });

  describe('getMemberships (criterion #4 from run_20261219_180632/prd.md)', () => {
    it('makes exactly one Prisma call: userSet.findMany scoped to the caller with the contract select', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([]);

      await service.getMemberships('user-1');

      expect(mockPrismaService.userSet.findMany).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.userSet.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        select: {
          id: true,
          name: true,
          minGrade: true,
          circulationOnly: true,
          coins: { select: { coinId: true, coin: { select: { collectorOnly: true } } } },
        },
      });
      expect(mockPrismaService.userSetCoin.findMany).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.findMany).not.toHaveBeenCalled();
    });

    it('scopes the query to whichever user is asking', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([]);

      await service.getMemberships('user-2');

      const call = mockPrismaService.userSet.findMany.mock.calls[0][0];
      expect(call.where).toEqual({ userId: 'user-2' });
    });

    it('maps each row to exactly id, name, minGrade and coinIds', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        {
          id: 'set-1',
          name: 'Wheat',
          minGrade: 'VF',
          coins: [{ coinId: 'coin-a' }, { coinId: 'coin-b' }],
        },
        { id: 'set-2', name: 'Other', minGrade: null, coins: [{ coinId: 'coin-c' }] },
      ]);

      const result = await service.getMemberships('user-1');

      expect(result).toEqual([
        { id: 'set-1', name: 'Wheat', minGrade: 'VF', coinIds: ['coin-a', 'coin-b'] },
        { id: 'set-2', name: 'Other', minGrade: null, coinIds: ['coin-c'] },
      ]);
      for (const entry of result) {
        expect(Object.keys(entry).sort()).toEqual(['coinIds', 'id', 'minGrade', 'name']);
      }
    });

    it('does not leak extra fields of the row', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        { id: 'set-1', name: 'Wheat', minGrade: null, userId: 'user-1', createdAt: new Date(), coins: [] },
      ]);

      const [entry] = await service.getMemberships('user-1');

      expect(entry).not.toHaveProperty('userId');
      expect(entry).not.toHaveProperty('createdAt');
      expect(entry).not.toHaveProperty('coins');
    });

    it('gives a set with no coins an empty coinIds list', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        { id: 'set-1', name: 'Empty', minGrade: null, coins: [] },
      ]);

      const result = await service.getMemberships('user-1');

      expect(result).toEqual([{ id: 'set-1', name: 'Empty', minGrade: null, coinIds: [] }]);
    });

    it('returns an empty list for a user with no sets, and keeps one query for many sets', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([]);
      expect(await service.getMemberships('user-1')).toEqual([]);

      mockPrismaService.userSet.findMany.mockClear();
      mockPrismaService.userSet.findMany.mockResolvedValue(
        Array.from({ length: 25 }, (_, i) => ({ id: `s${i}`, name: `S${i}`, minGrade: null, coins: [] })),
      );
      const result = await service.getMemberships('user-1');

      expect(result).toHaveLength(25);
      expect(mockPrismaService.userSet.findMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('getSummary (criteria #3, #7 from run_20261018_105617/prd.md)', () => {
    const canonical = (id: string, name: string, coins: number) => ({
      id,
      name,
      description: null,
      source: 'admin',
      templateVersion: '1',
      _count: { coins },
    });

    const ownedTally = (canonicalSetId: string, times: number) =>
      Array.from({ length: times }, () => ({ canonicalSetId }));

    beforeEach(() => {
      mockPrismaService.userSetCoin.findMany.mockResolvedValue([]);
      mockPrismaService.ownership.count.mockResolvedValue(0);
      mockPrismaService.userSet.findMany.mockResolvedValue([]);
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([]);
      mockPrismaService.canonicalSet.findMany.mockResolvedValue([]);
    });

    it('scopes every read to the caller', async () => {
      await service.getSummary('user-1');

      expect(mockPrismaService.userSetCoin.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userSet: { userId: 'user-1' },
            coin: { ownerships: { none: { userId: 'user-1' } } },
            OR: [{ userSet: { circulationOnly: false } }, { coin: { collectorOnly: false } }],
          },
          select: { coinId: true },
        }),
      );
      expect(mockPrismaService.ownership.count).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
      expect(mockPrismaService.userSet.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1' },
          select: { clonedFromCanonicalId: true },
        }),
      );
      expect(mockPrismaService.canonicalSetCoin.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { coin: { ownerships: { some: { userId: 'user-1' } } } },
          select: { canonicalSetId: true },
        }),
      );
    });

    it('counts a coin missing from two sets once', async () => {
      mockPrismaService.userSetCoin.findMany.mockResolvedValue([
        { coinId: 'coin-a' },
        { coinId: 'coin-b' },
        { coinId: 'coin-a' },
      ]);

      const result = await service.getSummary('user-1');

      expect(result.uniqueMissingCount).toBe(2);
    });

    it('counts distinct coins when none repeat (different input gives a different count)', async () => {
      mockPrismaService.userSetCoin.findMany.mockResolvedValue([
        { coinId: 'coin-a' },
        { coinId: 'coin-b' },
        { coinId: 'coin-c' },
        { coinId: 'coin-d' },
      ]);

      const result = await service.getSummary('user-1');

      expect(result.uniqueMissingCount).toBe(4);
    });

    it('returns uniqueMissingCount 0 for a user with no sets', async () => {
      const result = await service.getSummary('user-1');

      expect(result.uniqueMissingCount).toBe(0);
      expect(result.suggestedSet).toBeNull();
    });

    it('returns collectionCount from the ownership count', async () => {
      mockPrismaService.ownership.count.mockResolvedValue(17);
      const first = await service.getSummary('user-1');
      expect(first.collectionCount).toBe(17);

      mockPrismaService.ownership.count.mockResolvedValue(3);
      const second = await service.getSummary('user-1');
      expect(second.collectionCount).toBe(3);
    });

    it('suggests the unadded checklist with the most owned coins', async () => {
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([
        ...ownedTally('cs-small', 2),
        ...ownedTally('cs-big', 5),
      ]);
      mockPrismaService.canonicalSet.findMany.mockResolvedValue([
        canonical('cs-small', 'Small Set', 10),
        canonical('cs-big', 'Big Set', 40),
      ]);

      const result = await service.getSummary('user-1');

      expect(result.suggestedSet).toEqual({ id: 'cs-big', name: 'Big Set', coinCount: 40, ownedCount: 5 });
    });

    it('excludes checklists the user already cloned, even when they share the most coins', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        { clonedFromCanonicalId: 'cs-big' },
        { clonedFromCanonicalId: null },
      ]);
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([
        ...ownedTally('cs-small', 2),
        ...ownedTally('cs-big', 5),
      ]);
      mockPrismaService.canonicalSet.findMany.mockResolvedValue([
        canonical('cs-small', 'Small Set', 10),
        canonical('cs-big', 'Big Set', 40),
      ]);

      const result = await service.getSummary('user-1');

      expect(result.suggestedSet).toEqual({ id: 'cs-small', name: 'Small Set', coinCount: 10, ownedCount: 2 });
    });

    it('returns null when the only candidates were already cloned', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([{ clonedFromCanonicalId: 'cs-big' }]);
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue(ownedTally('cs-big', 5));
      mockPrismaService.canonicalSet.findMany.mockResolvedValue([canonical('cs-big', 'Big Set', 40)]);

      const result = await service.getSummary('user-1');

      expect(result.suggestedSet).toBeNull();
    });

    it('returns null when no checklist shares an owned coin', async () => {
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([]);
      mockPrismaService.canonicalSet.findMany.mockResolvedValue([
        canonical('cs-a', 'Alpha', 10),
        canonical('cs-b', 'Beta', 20),
      ]);

      const result = await service.getSummary('user-1');

      expect(result.suggestedSet).toBeNull();
    });

    it('breaks a tally tie by name', async () => {
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([
        ...ownedTally('cs-z', 3),
        ...ownedTally('cs-a', 3),
      ]);
      mockPrismaService.canonicalSet.findMany.mockResolvedValue([
        canonical('cs-z', 'Zebra Set', 10),
        canonical('cs-a', 'Alpha Set', 10),
      ]);

      const result = await service.getSummary('user-1');

      expect(result.suggestedSet?.id).toBe('cs-a');
    });

    it('breaks a tally and name tie by id', async () => {
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([
        ...ownedTally('cs-2', 3),
        ...ownedTally('cs-1', 3),
      ]);
      mockPrismaService.canonicalSet.findMany.mockResolvedValue([
        canonical('cs-2', 'Same Name', 10),
        canonical('cs-1', 'Same Name', 10),
      ]);

      const result = await service.getSummary('user-1');

      expect(result.suggestedSet?.id).toBe('cs-1');
    });

    it('ignores owned-coin rows for checklists that no longer exist', async () => {
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([
        ...ownedTally('cs-gone', 9),
        ...ownedTally('cs-a', 1),
      ]);
      mockPrismaService.canonicalSet.findMany.mockResolvedValue([canonical('cs-a', 'Alpha', 10)]);

      const result = await service.getSummary('user-1');

      expect(result.suggestedSet?.id).toBe('cs-a');
    });
  });

  describe('create — blank set (criterion #3 from run_20260719_200109/prd.md)', () => {
    it('creates a UserSet with no cloneFrom and never touches userSetCoin or $transaction', async () => {
      const created = { id: 'set-new', userId: 'user-1', name: 'Blank Set' };
      mockPrismaService.userSet.create.mockResolvedValue(created);

      const result = await service.create('user-1', { name: 'Blank Set' } as never);

      expect(mockPrismaService.userSet.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: 'user-1', name: 'Blank Set' }),
        }),
      );
      expect(mockPrismaService.userSetCoin.createMany).not.toHaveBeenCalled();
      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
      expect(result).toBe(created);
    });

    it('never names minGrade in the create data (criterion #14 from run_20261102_194108)', async () => {
      mockPrismaService.userSet.create.mockResolvedValue({ id: 'set-new' });

      await service.create('user-1', { name: 'Blank Set' } as never);

      const createArgs = mockPrismaService.userSet.create.mock.calls[0][0];
      expect(createArgs.data).not.toHaveProperty('minGrade');
    });
  });

  describe('create — clone from canonical set (criteria #4, #6, #7 from run_20260719_200109/prd.md)', () => {
    it('copies CanonicalSetCoin rows verbatim (positions not renumbered) and sets clonedFromCanonicalId', async () => {
      const sourceId = '33333333-3333-3333-3333-333333333333';
      const sourceCoins = [
        { id: 'csc-1', canonicalSetId: sourceId, coinId: 'coin-a', position: 1 },
        { id: 'csc-2', canonicalSetId: sourceId, coinId: 'coin-b', position: 5 },
      ];
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue(sourceCoins);
      const created = { id: 'set-clone', userId: 'user-1', name: 'Cloned Set' };
      mockPrismaService.userSet.create.mockResolvedValue(created);

      const result = await service.create('user-1', {
        name: 'Cloned Set',
        cloneFrom: { type: 'canonical', id: sourceId },
      } as never);

      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.canonicalSetCoin.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ canonicalSetId: sourceId }) }),
      );
      expect(mockPrismaService.userSet.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            name: 'Cloned Set',
            clonedFromCanonicalId: sourceId,
            clonedFromUserSetId: null,
          }),
        }),
      );
      const createManyArg = mockPrismaService.userSetCoin.createMany.mock.calls[0][0];
      expect(createManyArg.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ userSetId: created.id, coinId: 'coin-a', position: 1 }),
          expect.objectContaining({ userSetId: created.id, coinId: 'coin-b', position: 5 }),
        ]),
      );
      expect(result).toBe(created);
    });

    it('never names minGrade in the create data (criterion #14 from run_20261102_194108)', async () => {
      const sourceId = '33333333-3333-3333-3333-333333333333';
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([]);
      mockPrismaService.userSet.create.mockResolvedValue({ id: 'set-clone' });

      await service.create('user-1', {
        name: 'Cloned Set',
        cloneFrom: { type: 'canonical', id: sourceId },
      } as never);

      const createArgs = mockPrismaService.userSet.create.mock.calls[0][0];
      expect(createArgs.data).not.toHaveProperty('minGrade');
    });
  });

  describe('create — clone from user set (criteria #5, #6, #7 from run_20260719_200109/prd.md)', () => {
    it('copies UserSetCoin rows from ANY set id (no owner filter) and sets clonedFromUserSetId', async () => {
      const sourceId = '44444444-4444-4444-4444-444444444444';
      const sourceCoins = [{ id: 'usc-1', userSetId: sourceId, coinId: 'coin-c', position: 2 }];
      mockPrismaService.userSetCoin.findMany.mockResolvedValue(sourceCoins);
      const created = { id: 'set-clone-2', userId: 'user-1', name: 'Cloned From User' };
      mockPrismaService.userSet.create.mockResolvedValue(created);

      const result = await service.create('user-1', {
        name: 'Cloned From User',
        cloneFrom: { type: 'user', id: sourceId },
      } as never);

      const findManyCall = mockPrismaService.userSetCoin.findMany.mock.calls[0][0];
      expect(findManyCall.where.userSetId).toBe(sourceId);
      expect(findManyCall.where.userId).toBeUndefined();
      expect(mockPrismaService.userSet.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            clonedFromUserSetId: sourceId,
            clonedFromCanonicalId: null,
          }),
        }),
      );
      const createManyArg = mockPrismaService.userSetCoin.createMany.mock.calls[0][0];
      expect(createManyArg.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ userSetId: created.id, coinId: 'coin-c', position: 2 }),
        ]),
      );
      expect(result).toBe(created);
    });

    it('does not copy the source set minGrade: create data never names it (criterion #14 from run_20261102_194108)', async () => {
      const sourceId = '44444444-4444-4444-4444-444444444444';
      mockPrismaService.userSetCoin.findMany.mockResolvedValue([
        { id: 'usc-1', userSetId: sourceId, coinId: 'coin-c', position: 2 },
      ]);
      // Even if the source set carried a goal, only its coin rows are read by the clone.
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id: sourceId, minGrade: 'XF' });
      mockPrismaService.userSet.create.mockResolvedValue({ id: 'set-clone-2' });

      await service.create('user-1', {
        name: 'Cloned From User',
        cloneFrom: { type: 'user', id: sourceId },
      } as never);

      const createArgs = mockPrismaService.userSet.create.mock.calls[0][0];
      expect(createArgs.data).not.toHaveProperty('minGrade');
      expect(JSON.stringify(createArgs)).not.toContain('XF');
    });

    it('succeeds without throwing when the source set has zero coins', async () => {
      mockPrismaService.userSetCoin.findMany.mockResolvedValue([]);
      const created = { id: 'set-clone-3', userId: 'user-1', name: 'Empty Clone' };
      mockPrismaService.userSet.create.mockResolvedValue(created);

      await expect(
        service.create('user-1', {
          name: 'Empty Clone',
          cloneFrom: { type: 'user', id: '55555555-5555-5555-5555-555555555555' },
        } as never),
      ).resolves.toBe(created);
    });
  });

  describe('update — ownership check (criterion #8 from run_20260719_200109/prd.md)', () => {
    const id = '66666666-6666-6666-6666-666666666666';

    it('throws NotFoundException when no UserSet with that id exists', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(null);

      await expect(service.update('user-1', id, { name: 'X' } as never)).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrismaService.userSet.update).not.toHaveBeenCalled();
    });

    it('throws ForbiddenException when the set belongs to a different user', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'someone-else' });

      await expect(service.update('user-1', id, { name: 'X' } as never)).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockPrismaService.userSet.update).not.toHaveBeenCalled();
    });

    it('updates the name when the caller owns the set', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });
      const updated = { id, userId: 'user-1', name: 'Renamed' };
      mockPrismaService.userSet.update.mockResolvedValue(updated);

      const result = await service.update('user-1', id, { name: 'Renamed' } as never);

      expect(mockPrismaService.userSet.update).toHaveBeenCalledWith({
        where: { id },
        data: { name: 'Renamed' },
      });
      expect(result).toBe(updated);
    });
  });

  describe('update — minGrade (criteria #12, #13 from run_20261102_194108/prd.md)', () => {
    const id = '66666666-6666-6666-6666-666666666666';

    it('sets minGrade for the owner with data { minGrade } only', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });
      const updated = { id, userId: 'user-1', name: 'S', minGrade: 'XF' };
      mockPrismaService.userSet.update.mockResolvedValue(updated);

      const result = await service.update('user-1', id, { minGrade: 'XF' } as never);

      expect(mockPrismaService.userSet.update).toHaveBeenCalledWith({
        where: { id },
        data: { minGrade: 'XF' },
      });
      expect(result).toBe(updated);
    });

    it('writes whichever grade was sent (not hard-coded)', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });
      mockPrismaService.userSet.update.mockResolvedValue({ id });

      await service.update('user-1', id, { minGrade: 'G' } as never);
      await service.update('user-1', id, { minGrade: 'UNC' } as never);

      expect(mockPrismaService.userSet.update).toHaveBeenNthCalledWith(1, {
        where: { id },
        data: { minGrade: 'G' },
      });
      expect(mockPrismaService.userSet.update).toHaveBeenNthCalledWith(2, {
        where: { id },
        data: { minGrade: 'UNC' },
      });
    });

    it('clears minGrade with minGrade: null', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });
      mockPrismaService.userSet.update.mockResolvedValue({ id, minGrade: null });

      await service.update('user-1', id, { minGrade: null } as never);

      expect(mockPrismaService.userSet.update).toHaveBeenCalledWith({
        where: { id },
        data: { minGrade: null },
      });
    });

    it('sends name and minGrade together when both are given', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });
      mockPrismaService.userSet.update.mockResolvedValue({ id });

      await service.update('user-1', id, { name: 'Both', minGrade: 'VF' } as never);

      expect(mockPrismaService.userSet.update).toHaveBeenCalledWith({
        where: { id },
        data: { name: 'Both', minGrade: 'VF' },
      });
    });

    it('a rename-only call does not touch minGrade', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });
      mockPrismaService.userSet.update.mockResolvedValue({ id });

      await service.update('user-1', id, { name: 'Just a name' } as never);

      const data = mockPrismaService.userSet.update.mock.calls[0][0].data;
      expect(data).toEqual({ name: 'Just a name' });
      expect(data).not.toHaveProperty('minGrade');
    });

    it('rejects a non-owner with ForbiddenException and never updates', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'someone-else' });

      await expect(service.update('user-1', id, { minGrade: 'XF' } as never)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.update('user-1', id, { minGrade: 'XF' } as never)).rejects.toThrow(
        'You do not own this set',
      );
      expect(mockPrismaService.userSet.update).not.toHaveBeenCalled();
    });

    it('throws NotFoundException for an unknown id (this includes canonical set ids)', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(null);

      await expect(service.update('user-1', id, { minGrade: 'XF' } as never)).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrismaService.userSet.update).not.toHaveBeenCalled();
    });

    it('throws BadRequestException for an empty body, before any Prisma call', async () => {
      await expect(service.update('user-1', id, {} as never)).rejects.toThrow(BadRequestException);

      expect(mockPrismaService.userSet.findUnique).not.toHaveBeenCalled();
      expect(mockPrismaService.userSet.update).not.toHaveBeenCalled();
    });

    it('does not treat minGrade: null as an empty body', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });
      mockPrismaService.userSet.update.mockResolvedValue({ id });

      await expect(service.update('user-1', id, { minGrade: null } as never)).resolves.toBeDefined();
    });
  });

  describe('remove — ownership check and Ownership isolation (criteria #9, #10 from run_20260719_200109/prd.md)', () => {
    const id = '77777777-7777-7777-7777-777777777777';

    it('throws NotFoundException when no UserSet with that id exists', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(null);

      await expect(service.remove('user-1', id)).rejects.toThrow(NotFoundException);
      expect(mockPrismaService.userSet.delete).not.toHaveBeenCalled();
    });

    it('throws ForbiddenException when the set belongs to a different user', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'someone-else' });

      await expect(service.remove('user-1', id)).rejects.toThrow(ForbiddenException);
      expect(mockPrismaService.userSet.delete).not.toHaveBeenCalled();
    });

    it('deletes the UserSet row when the caller owns it, and never touches prisma.ownership', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });

      await service.remove('user-1', id);

      expect(mockPrismaService.userSet.delete).toHaveBeenCalledWith({ where: { id } });
      expect(mockPrismaService.ownership.findMany).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.delete).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('patchCoins — ownership check (criterion #1 from run_20260720_070901/prd.md)', () => {
    const id = '88888888-8888-8888-8888-888888888888';

    it('throws NotFoundException when no UserSet with that id exists, and never calls userSetCoin.*', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(null);

      await expect(service.patchCoins('user-1', id, { add: [uuidA] })).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrismaService.userSetCoin.createMany).not.toHaveBeenCalled();
      expect(mockPrismaService.userSetCoin.deleteMany).not.toHaveBeenCalled();
      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
    });

    it('throws ForbiddenException when the set belongs to a different user, and never calls userSetCoin.*', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'someone-else' });

      await expect(service.patchCoins('user-1', id, { add: [uuidA] })).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockPrismaService.userSetCoin.createMany).not.toHaveBeenCalled();
      expect(mockPrismaService.userSetCoin.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('patchCoins — adding coins (criteria #3, #4 from run_20260720_070901/prd.md)', () => {
    const id = '99999999-9999-9999-9999-999999999999';

    beforeEach(() => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });
    });

    it('assigns position 1 to the first coin added to an empty set', async () => {
      mockPrismaService.userSetCoin.aggregate.mockResolvedValue({ _max: { position: null } });

      await service.patchCoins('user-1', id, { add: [uuidA] });

      const createManyArg = mockPrismaService.userSetCoin.createMany.mock.calls[0][0];
      expect(createManyArg.data).toEqual([{ userSetId: id, coinId: uuidA, position: 1 }]);
      expect(createManyArg.skipDuplicates).toBe(true);
    });

    it('assigns positions starting at max(position) + 1 for a non-empty set', async () => {
      mockPrismaService.userSetCoin.aggregate.mockResolvedValue({ _max: { position: 5 } });

      await service.patchCoins('user-1', id, { add: [uuidA, uuidB] });

      const createManyArg = mockPrismaService.userSetCoin.createMany.mock.calls[0][0];
      expect(createManyArg.data).toEqual([
        { userSetId: id, coinId: uuidA, position: 6 },
        { userSetId: id, coinId: uuidB, position: 7 },
      ]);
    });

    it('runs the max(position) read and the createMany inside one $transaction', async () => {
      mockPrismaService.userSetCoin.aggregate.mockResolvedValue({ _max: { position: null } });

      await service.patchCoins('user-1', id, { add: [uuidA] });

      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.userSetCoin.aggregate).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userSetId: id }, _max: { position: true } }),
      );
    });

    it('de-dupes the same coin ID appearing twice in one add array to a single createMany entry', async () => {
      mockPrismaService.userSetCoin.aggregate.mockResolvedValue({ _max: { position: null } });

      await service.patchCoins('user-1', id, { add: [uuidA, uuidA] });

      const createManyArg = mockPrismaService.userSetCoin.createMany.mock.calls[0][0];
      const coinIdsInserted = createManyArg.data.map((row: { coinId: string }) => row.coinId);
      expect(coinIdsInserted).toEqual([uuidA]);
    });

    it('uses skipDuplicates so a coin ID already in the set (per a prior separate call) is a no-op, not an error', async () => {
      mockPrismaService.userSetCoin.aggregate.mockResolvedValue({ _max: { position: 1 } });
      mockPrismaService.userSetCoin.createMany.mockResolvedValue({ count: 0 });

      await expect(service.patchCoins('user-1', id, { add: [uuidA] })).resolves.toBeDefined();

      const createManyArg = mockPrismaService.userSetCoin.createMany.mock.calls[0][0];
      expect(createManyArg.skipDuplicates).toBe(true);
    });

    it('does not call $transaction/aggregate/createMany when add is empty or absent', async () => {
      await service.patchCoins('user-1', id, {});

      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
      expect(mockPrismaService.userSetCoin.aggregate).not.toHaveBeenCalled();
      expect(mockPrismaService.userSetCoin.createMany).not.toHaveBeenCalled();
    });
  });

  describe('patchCoins — removing coins, Ownership isolation (criterion #5 from run_20260720_070901/prd.md)', () => {
    const id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

    beforeEach(() => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });
    });

    it('calls deleteMany scoped to userSetId and the given coin IDs', async () => {
      await service.patchCoins('user-1', id, { remove: [uuidA, uuidB] });

      expect(mockPrismaService.userSetCoin.deleteMany).toHaveBeenCalledWith({
        where: { userSetId: id, coinId: { in: [uuidA, uuidB] } },
      });
    });

    it('never reads or writes prisma.ownership when removing coins', async () => {
      await service.patchCoins('user-1', id, { remove: [uuidA] });

      expect(mockPrismaService.ownership.findMany).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.delete).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.deleteMany).not.toHaveBeenCalled();
    });

    it('does not call deleteMany when remove is empty or absent', async () => {
      await service.patchCoins('user-1', id, {});

      expect(mockPrismaService.userSetCoin.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('patchCoins — add-then-remove-then-re-add (criterion #6 from run_20260720_070901/prd.md)', () => {
    const id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    beforeEach(() => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });
    });

    it('re-adding a coin after removal reads a fresh max(position), not a stale one', async () => {
      // First call: add coin A to an empty set -> position 1.
      mockPrismaService.userSetCoin.aggregate.mockResolvedValueOnce({ _max: { position: null } });
      await service.patchCoins('user-1', id, { add: [uuidA] });
      expect(mockPrismaService.userSetCoin.createMany.mock.calls[0][0].data).toEqual([
        { userSetId: id, coinId: uuidA, position: 1 },
      ]);

      // Second call: remove coin A.
      await service.patchCoins('user-1', id, { remove: [uuidA] });
      expect(mockPrismaService.userSetCoin.deleteMany).toHaveBeenCalledWith({
        where: { userSetId: id, coinId: { in: [uuidA] } },
      });

      // Third call: re-add coin A — the set is conceptually empty again, so max(position)
      // is queried fresh (mocked here as if position 1 was never re-used/collided).
      mockPrismaService.userSetCoin.aggregate.mockResolvedValueOnce({ _max: { position: null } });
      await service.patchCoins('user-1', id, { add: [uuidA] });
      expect(mockPrismaService.userSetCoin.createMany.mock.calls[1][0].data).toEqual([
        { userSetId: id, coinId: uuidA, position: 1 },
      ]);
    });
  });

  describe('patchCoins — response shape (criterion #7 from run_20260720_070901/prd.md)', () => {
    const id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

    it('returns the current UserSetCoin rows for the set, ordered by position', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id, userId: 'user-1' });
      const rows = [
        { id: 'usc-1', userSetId: id, coinId: uuidA, position: 1 },
        { id: 'usc-2', userSetId: id, coinId: uuidB, position: 2 },
      ];
      mockPrismaService.userSetCoin.findMany.mockResolvedValue(rows);

      const result = await service.patchCoins('user-1', id, {});

      expect(mockPrismaService.userSetCoin.findMany).toHaveBeenCalledWith({
        where: { userSetId: id },
        orderBy: { position: 'asc' },
      });
      expect(result).toBe(rows);
    });
  });

  describe('findAllCanonical (criterion #8 from run_20260720_070901/prd.md; criterion #18 from run_20261013_062900/prd.md)', () => {
    it('maps each row to a flat coinCount taken from _count.coins and drops the _count key', async () => {
      mockPrismaService.canonicalSet.findMany.mockResolvedValue([
        {
          id: 'cs-1',
          name: 'Lincoln Cents',
          description: null,
          source: 'admin',
          templateVersion: '1',
          _count: { coins: 12 },
        },
      ]);

      const result = await service.findAllCanonical();

      expect(result).toEqual([
        {
          id: 'cs-1',
          name: 'Lincoln Cents',
          description: null,
          source: 'admin',
          templateVersion: '1',
          coinCount: 12,
        },
      ]);
      expect(result[0]).not.toHaveProperty('_count');
    });

    it('gives every row its own count (two rows with different _count.coins)', async () => {
      mockPrismaService.canonicalSet.findMany.mockResolvedValue([
        {
          id: 'cs-1',
          name: 'A',
          description: 'first',
          source: 'admin',
          templateVersion: '1',
          _count: { coins: 187 },
        },
        {
          id: 'cs-2',
          name: 'B',
          description: null,
          source: 'seed-template',
          templateVersion: '2',
          _count: { coins: 0 },
        },
      ]);

      const result = await service.findAllCanonical();

      expect(result.map((row) => row.coinCount)).toEqual([187, 0]);
      expect(result.map((row) => row.id)).toEqual(['cs-1', 'cs-2']);
      result.forEach((row) => expect(row).not.toHaveProperty('_count'));
    });

    it('asks Prisma for the coins count, ordered by name ascending', async () => {
      await service.findAllCanonical();

      expect(mockPrismaService.canonicalSet.findMany).toHaveBeenCalledWith({
        orderBy: { name: 'asc' },
        include: { _count: { select: { coins: true } } },
      });
    });

    it('returns an empty array when there are no canonical sets', async () => {
      mockPrismaService.canonicalSet.findMany.mockResolvedValue([]);

      await expect(service.findAllCanonical()).resolves.toEqual([]);
    });
  });

  describe('findCanonicalById (criterion #9 from run_20260720_070901/prd.md)', () => {
    it('throws NotFoundException when no CanonicalSet with that id exists', async () => {
      mockPrismaService.canonicalSet.findUnique.mockResolvedValue(null);

      await expect(service.findCanonicalById(uuidC)).rejects.toThrow(NotFoundException);
    });

    it('fetches with the coin relation joined and ordered by position ascending', async () => {
      const detail = {
        id: uuidC,
        name: 'Lincoln Cents',
        description: null,
        source: 'admin',
        templateVersion: '1',
        coins: [{ id: 'csc-1', position: 1, coin: { id: 'coin-a' } }],
      };
      mockPrismaService.canonicalSet.findUnique.mockResolvedValue(detail);

      const result = await service.findCanonicalById(uuidC);

      expect(mockPrismaService.canonicalSet.findUnique).toHaveBeenCalledWith({
        where: { id: uuidC },
        include: { coins: { orderBy: { position: 'asc' }, include: { coin: { select: CATALOG_COIN_SELECT } } } },
      });
      expect(result).toBe(detail);
    });
  });

  describe('findAllPublic — pagination (criteria #10, #16 from run_20260720_070901/prd.md; #1 from run_20261130_224602/prd.md)', () => {
    it('defaults to page 1 / limit 20 when the DTO is unmodified', async () => {
      const result = await service.findAllPublic(makePublicQuery());

      const call = mockPrismaService.userSet.findMany.mock.calls[0][0];
      expect(call.skip).toBe(0);
      expect(call.take).toBe(20);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
    });

    it('computes skip from page and limit', async () => {
      await service.findAllPublic(makePublicQuery({ page: 3, limit: 10 }));

      const call = mockPrismaService.userSet.findMany.mock.calls[0][0];
      expect(call.skip).toBe(20);
      expect(call.take).toBe(10);
    });

    it('clamps a limit above 100 down to 100, not honored literally', async () => {
      const result = await service.findAllPublic(makePublicQuery({ limit: 1000 }));

      const call = mockPrismaService.userSet.findMany.mock.calls[0][0];
      expect(call.take).toBe(100);
      expect(result.limit).toBe(100);
    });

    it('passes an empty where object when nothing is filtered — every UserSet row across every user (criterion #12)', async () => {
      await service.findAllPublic(makePublicQuery());

      const call = mockPrismaService.userSet.findMany.mock.calls[0][0];
      expect(call.where).toEqual({});
      expect(mockPrismaService.userSet.count).toHaveBeenCalledWith({ where: {} });
    });

    it('returns total from the separate count query, not items.length', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        { id: 'a', _count: { coins: 1 } },
        { id: 'b', _count: { coins: 2 } },
      ]);
      mockPrismaService.userSet.count.mockResolvedValue(50);

      const result = await service.findAllPublic(makePublicQuery());

      expect(result.items).toHaveLength(2);
      expect(result.total).toBe(50);
    });

    it('returns the { items, page, limit, total, counts } shape', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([{ id: 'x', _count: { coins: 3 } }]);
      mockPrismaService.userSet.count.mockResolvedValue(1);

      const result = await service.findAllPublic(makePublicQuery({ page: 2, limit: 5 }));

      expect(result).toEqual({
        items: [{ id: 'x', coinCount: 3 }],
        page: 2,
        limit: 5,
        total: 1,
        counts: { all: 1, checklist: 1, collector: 1, blank: 1 },
      });
    });
  });

  describe('findAllPublic — coinCount (criterion #19 from run_20261013_062900/prd.md)', () => {
    it('asks Prisma for the coins count alongside where, skip, take and the newest-first ordering', async () => {
      await service.findAllPublic(makePublicQuery({ page: 2, limit: 10 }));

      expect(mockPrismaService.userSet.findMany).toHaveBeenCalledWith({
        where: {},
        skip: 10,
        take: 10,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        include: { _count: { select: { coins: true } } },
      });
    });

    it('maps each item to a flat coinCount from its own _count.coins and drops the _count key', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        { id: 'u1', userId: 'user-2', name: "Bob's Set", _count: { coins: 42 } },
        { id: 'u2', userId: 'user-3', name: 'Empty Set', _count: { coins: 0 } },
      ]);
      mockPrismaService.userSet.count.mockResolvedValue(2);

      const result = await service.findAllPublic(makePublicQuery());

      expect(result.items).toEqual([
        { id: 'u1', userId: 'user-2', name: "Bob's Set", coinCount: 42 },
        { id: 'u2', userId: 'user-3', name: 'Empty Set', coinCount: 0 },
      ]);
      result.items.forEach((item) => expect(item).not.toHaveProperty('_count'));
    });

    it('keeps minGrade on each item (criterion #13 from run_20261102_194108)', async () => {
      mockPrismaService.userSet.findMany.mockResolvedValue([
        { id: 'u1', userId: 'user-2', name: 'Goal', minGrade: 'VF', _count: { coins: 1 } },
        { id: 'u2', userId: 'user-3', name: 'No goal', minGrade: null, _count: { coins: 2 } },
      ]);
      mockPrismaService.userSet.count.mockResolvedValue(2);

      const result = await service.findAllPublic(makePublicQuery());

      expect(result.items.map((item) => item.minGrade)).toEqual(['VF', null]);
    });
  });

  describe('findAllPublic — q, origin, sort and counts (criteria #1-#6 from run_20261130_224602/prd.md)', () => {
    const ORIGIN_WHERE = {
      checklist: { clonedFromCanonicalId: { not: null } },
      collector: { clonedFromUserSetId: { not: null } },
      blank: { clonedFromCanonicalId: null, clonedFromUserSetId: null },
    } as const;
    const ORIGINS = ['checklist', 'collector', 'blank'] as const;
    const INCLUDE_COUNT = { _count: { select: { coins: true } } };

    interface CountAnswers {
      all: number;
      checklist: number;
      collector: number;
      blank: number;
      filtered: number;
    }

    /** Answers userSet.count by its argument: no argument is counts.all, a bare origin where is that origin, any other where is the filtered total. */
    function mockCounts(answers: CountAnswers) {
      mockPrismaService.userSet.count.mockImplementation(async (args?: { where?: unknown }) => {
        if (args === undefined) return answers.all;
        for (const origin of ORIGINS) {
          if (isDeepStrictEqual(args.where, ORIGIN_WHERE[origin])) return answers[origin];
        }
        return answers.filtered;
      });
    }

    const COUNTS: CountAnswers = { all: 30, checklist: 11, collector: 7, blank: 12, filtered: 5 };

    function row(id: string, name: string, createdAt: string, coins = 0) {
      return {
        id,
        userId: 'user-1',
        name,
        clonedFromCanonicalId: null,
        clonedFromUserSetId: null,
        minGrade: null,
        createdAt: new Date(createdAt),
        updatedAt: new Date(createdAt),
        _count: { coins },
      };
    }

    describe('q (criteria #1, #2)', () => {
      it('filters findMany and the total count by a case-insensitive name contains', async () => {
        await service.findAllPublic(makePublicQuery({ q: 'wheat' }));

        const expectedWhere = { name: { contains: 'wheat', mode: 'insensitive' } };
        expect(mockPrismaService.userSet.findMany.mock.calls[0][0].where).toEqual(expectedWhere);
        expect(mockPrismaService.userSet.count).toHaveBeenCalledWith({ where: expectedWhere });
      });

      it('trims the text before matching', async () => {
        await service.findAllPublic(makePublicQuery({ q: '  Morgan  ' }));

        expect(mockPrismaService.userSet.findMany.mock.calls[0][0].where).toEqual({
          name: { contains: 'Morgan', mode: 'insensitive' },
        });
      });

      it('passes whatever text was given, not a hard-coded one', async () => {
        await service.findAllPublic(makePublicQuery({ q: 'peace' }));
        await service.findAllPublic(makePublicQuery({ q: 'Lincoln' }));

        expect(mockPrismaService.userSet.findMany.mock.calls[0][0].where.name.contains).toBe('peace');
        expect(mockPrismaService.userSet.findMany.mock.calls[1][0].where.name.contains).toBe('Lincoln');
      });

      it.each(['', '   ', '\t \n'])('ignores an empty or whitespace-only q (%j)', async (q) => {
        await service.findAllPublic(makePublicQuery({ q }));

        expect(mockPrismaService.userSet.findMany.mock.calls[0][0].where).toEqual({});
        expect(mockPrismaService.userSet.count).toHaveBeenCalledWith({ where: {} });
      });

      it('ignores an absent q', async () => {
        await service.findAllPublic(makePublicQuery({ q: undefined }));

        expect(mockPrismaService.userSet.findMany.mock.calls[0][0].where).toEqual({});
      });
    });

    describe('origin (criterion #3)', () => {
      it.each(ORIGINS)('filters %s sets with its where clause on findMany and the total count', async (origin) => {
        await service.findAllPublic(makePublicQuery({ origin }));

        expect(mockPrismaService.userSet.findMany.mock.calls[0][0].where).toEqual(ORIGIN_WHERE[origin]);
        expect(mockPrismaService.userSet.count).toHaveBeenCalledWith({ where: ORIGIN_WHERE[origin] });
      });

      it('gives different clauses for different origins', async () => {
        await service.findAllPublic(makePublicQuery({ origin: 'checklist' }));
        await service.findAllPublic(makePublicQuery({ origin: 'blank' }));

        const [first, second] = mockPrismaService.userSet.findMany.mock.calls.map((call) => call[0].where);
        expect(first).not.toEqual(second);
      });

      it('combines q and origin in one where object', async () => {
        await service.findAllPublic(makePublicQuery({ q: 'cents', origin: 'collector' }));

        const expectedWhere = {
          name: { contains: 'cents', mode: 'insensitive' },
          clonedFromUserSetId: { not: null },
        };
        expect(mockPrismaService.userSet.findMany.mock.calls[0][0].where).toEqual(expectedWhere);
        expect(mockPrismaService.userSet.count).toHaveBeenCalledWith({ where: expectedWhere });
      });
    });

    describe('counts (criterion #6)', () => {
      it('asks for counts.all with no argument, exactly once, and one count per origin with its bare where', async () => {
        await service.findAllPublic(makePublicQuery());

        const calls = mockPrismaService.userSet.count.mock.calls;
        expect(calls.filter((call) => call.length === 0)).toHaveLength(1);
        expect(calls).toContainEqual([{ where: ORIGIN_WHERE.checklist }]);
        expect(calls).toContainEqual([{ where: ORIGIN_WHERE.collector }]);
        expect(calls).toContainEqual([{ where: ORIGIN_WHERE.blank }]);
        // the filtered total is the fifth count
        expect(calls).toHaveLength(5);
      });

      it('returns the four origin counts next to the filtered total', async () => {
        mockCounts(COUNTS);

        const result = await service.findAllPublic(makePublicQuery({ q: 'wheat' }));

        expect(result.total).toBe(5);
        expect(result.counts).toEqual({ all: 30, checklist: 11, collector: 7, blank: 12 });
      });

      it('leaves counts unchanged by q and origin while total follows them', async () => {
        mockCounts(COUNTS);
        const plain = await service.findAllPublic(makePublicQuery());
        const searched = await service.findAllPublic(makePublicQuery({ q: 'wheat' }));
        const filtered = await service.findAllPublic(makePublicQuery({ q: 'wheat', origin: 'blank' }));

        expect(searched.counts).toEqual(plain.counts);
        expect(filtered.counts).toEqual(plain.counts);
        expect(plain.total).toBe(5);
        expect(plain.counts.all).toBe(30);
      });

      it('never puts q, origin or the page window into the four counts queries', async () => {
        await service.findAllPublic(makePublicQuery({ q: 'wheat', origin: 'blank', page: 3, limit: 10 }));

        const calls = mockPrismaService.userSet.count.mock.calls;
        expect(calls).toHaveLength(5);
        expect(calls.filter((call) => call.length === 0)).toHaveLength(1);
        expect(calls).toContainEqual([{ where: ORIGIN_WHERE.checklist }]);
        expect(calls).toContainEqual([{ where: ORIGIN_WHERE.collector }]);
        expect(calls).toContainEqual([{ where: ORIGIN_WHERE.blank }]);
        // the remaining call is the filtered total and is the only one that carries the search text
        expect(calls).toContainEqual([
          { where: { name: { contains: 'wheat', mode: 'insensitive' }, ...ORIGIN_WHERE.blank } },
        ]);
        for (const call of calls.filter((c) => c.length > 0)) {
          expect(call[0]).not.toHaveProperty('skip');
          expect(call[0]).not.toHaveProperty('take');
        }
      });

      it('reports counts even when the page is empty', async () => {
        mockCounts({ all: 4, checklist: 1, collector: 1, blank: 2, filtered: 0 });

        const result = await service.findAllPublic(makePublicQuery({ q: 'nothing matches' }));

        expect(result.items).toEqual([]);
        expect(result.total).toBe(0);
        expect(result.counts).toEqual({ all: 4, checklist: 1, collector: 1, blank: 2 });
      });
    });

    describe('sort newest and coins_desc (criterion #5)', () => {
      it('orders by createdAt descending, then id, by default and when newest is asked for', async () => {
        await service.findAllPublic(makePublicQuery());
        await service.findAllPublic(makePublicQuery({ sort: 'newest' }));
        await service.findAllPublic(makePublicQuery({ sort: undefined }));

        for (const [args] of mockPrismaService.userSet.findMany.mock.calls) {
          expect(args.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'asc' }]);
        }
        expect(mockPrismaService.userSet.findMany).toHaveBeenCalledTimes(3);
      });

      it('orders coins_desc by coin count, then newest, then id, in one findMany with skip and take', async () => {
        await service.findAllPublic(makePublicQuery({ sort: 'coins_desc', page: 2, limit: 5 }));

        expect(mockPrismaService.userSet.findMany).toHaveBeenCalledTimes(1);
        expect(mockPrismaService.userSet.findMany).toHaveBeenCalledWith({
          where: {},
          skip: 5,
          take: 5,
          orderBy: [{ coins: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'asc' }],
          include: INCLUDE_COUNT,
        });
      });

      it('gives newest and coins_desc different orderings', async () => {
        await service.findAllPublic(makePublicQuery({ sort: 'newest' }));
        await service.findAllPublic(makePublicQuery({ sort: 'coins_desc' }));

        const [first, second] = mockPrismaService.userSet.findMany.mock.calls.map((call) => call[0].orderBy);
        expect(first).not.toEqual(second);
      });
    });

    describe('sort name_asc (criterion #5, decision D2)', () => {
      // Created order (newest first): a2 (Feb), then the January rows.
      const ROWS = [
        row('z', 'Zebra', '2026-01-01T00:00:00.000Z', 1),
        row('a1', 'apple', '2026-01-01T00:00:00.000Z', 2),
        row('b', 'Banana', '2026-01-01T00:00:00.000Z', 3),
        row('a2', 'Apple', '2026-02-01T00:00:00.000Z', 4),
        row('c2', 'Cherry', '2026-01-01T00:00:00.000Z', 5),
        row('c1', 'cherry', '2026-01-01T00:00:00.000Z', 6),
      ];
      const SORTED_IDS = ['a2', 'a1', 'b', 'c1', 'c2', 'z'];

      function byId(ids: string[]) {
        return ids.map((id) => {
          const found = ROWS.find((r) => r.id === id);
          if (!found) throw new Error(`missing fixture ${id}`);
          return found;
        });
      }

      function mockTwoSteps(ids: string[]) {
        mockPrismaService.userSet.findMany
          .mockResolvedValueOnce(
            ROWS.map(({ id, name, createdAt }) => ({ id, name, createdAt })),
          )
          // the second query returns the page rows in a different order than the sort
          .mockResolvedValueOnce(byId(ids).reverse());
      }

      it('reads every matching row with a select first, with no skip or take', async () => {
        mockTwoSteps(['a2', 'a1', 'b', 'c1', 'c2', 'z']);

        await service.findAllPublic(makePublicQuery({ sort: 'name_asc' }));

        const first = mockPrismaService.userSet.findMany.mock.calls[0][0];
        expect(first).toEqual({ where: {}, select: { id: true, name: true, createdAt: true } });
        expect(first).not.toHaveProperty('skip');
        expect(first).not.toHaveProperty('take');
      });

      it('orders names case-insensitively: "apple" before "Zebra", ties by newest then id', async () => {
        mockTwoSteps(SORTED_IDS);

        const result = await service.findAllPublic(makePublicQuery({ sort: 'name_asc', limit: 20 }));

        // Apple (Feb) and apple (Jan) tie on name, so the newer one comes first.
        // Cherry and cherry tie on name and date, so id ascending decides (c1 before c2).
        expect(result.items.map((item) => item.id)).toEqual(SORTED_IDS);
        const secondCall = mockPrismaService.userSet.findMany.mock.calls[1][0];
        expect(secondCall.where.id.in).toEqual(SORTED_IDS);
      });

      it('fetches only the page ids with the coin count, and keeps the sorted order whatever order Prisma answers in', async () => {
        mockTwoSteps(['b', 'c1']);

        const result = await service.findAllPublic(makePublicQuery({ sort: 'name_asc', page: 2, limit: 2 }));

        expect(mockPrismaService.userSet.findMany).toHaveBeenCalledTimes(2);
        expect(mockPrismaService.userSet.findMany).toHaveBeenNthCalledWith(2, {
          where: { id: { in: ['b', 'c1'] } },
          include: INCLUDE_COUNT,
        });
        expect(result.items.map((item) => item.id)).toEqual(['b', 'c1']);
        expect(result.page).toBe(2);
        expect(result.limit).toBe(2);
      });

      it('slices a different window for a different page', async () => {
        mockTwoSteps(['c2', 'z']);

        const result = await service.findAllPublic(makePublicQuery({ sort: 'name_asc', page: 3, limit: 2 }));

        expect(mockPrismaService.userSet.findMany.mock.calls[1][0].where).toEqual({ id: { in: ['c2', 'z'] } });
        expect(result.items.map((item) => item.id)).toEqual(['c2', 'z']);
      });

      it('maps the rows to a flat coinCount without _count', async () => {
        mockTwoSteps(['c2', 'z']);

        const result = await service.findAllPublic(makePublicQuery({ sort: 'name_asc', page: 3, limit: 2 }));

        expect(result.items.map((item) => item.coinCount)).toEqual([5, 1]);
        result.items.forEach((item) => expect(item).not.toHaveProperty('_count'));
      });

      it('returns no items and runs no second query when the page is past the end', async () => {
        mockPrismaService.userSet.findMany.mockResolvedValueOnce(
          ROWS.map(({ id, name, createdAt }) => ({ id, name, createdAt })),
        );
        mockCounts({ ...COUNTS, filtered: 6 });

        const result = await service.findAllPublic(makePublicQuery({ sort: 'name_asc', page: 9, limit: 20 }));

        expect(mockPrismaService.userSet.findMany).toHaveBeenCalledTimes(1);
        expect(result.items).toEqual([]);
        expect(result.total).toBe(6);
        expect(result.counts.all).toBe(30);
      });

      it('applies q and origin to the first query', async () => {
        mockPrismaService.userSet.findMany.mockResolvedValueOnce([]);

        await service.findAllPublic(makePublicQuery({ sort: 'name_asc', q: ' cherry ', origin: 'blank' }));

        expect(mockPrismaService.userSet.findMany.mock.calls[0][0].where).toEqual({
          name: { contains: 'cherry', mode: 'insensitive' },
          clonedFromCanonicalId: null,
          clonedFromUserSetId: null,
        });
      });

      it('does not order by name in the database', async () => {
        mockTwoSteps(SORTED_IDS);

        await service.findAllPublic(makePublicQuery({ sort: 'name_asc' }));

        for (const [args] of mockPrismaService.userSet.findMany.mock.calls) {
          expect(args).not.toHaveProperty('orderBy');
        }
      });
    });
  });

  describe('findPublicById (criteria #11, #12 from run_20260720_070901/prd.md)', () => {
    it('throws NotFoundException when no UserSet with that id exists', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(null);

      await expect(service.findPublicById(uuidC)).rejects.toThrow(NotFoundException);
    });

    it('fetches with the coin relation joined and ordered by position ascending, for any set (no owner filter)', async () => {
      const detail = {
        id: uuidC,
        userId: 'someone-else',
        name: 'A Public Set',
        clonedFromCanonicalId: null,
        clonedFromUserSetId: null,
        minGrade: 'XF',
        coins: [{ id: 'usc-1', position: 1, coin: { id: 'coin-a' } }],
      };
      mockPrismaService.userSet.findUnique.mockResolvedValue(detail);

      const result = await service.findPublicById(uuidC);

      expect(mockPrismaService.userSet.findUnique).toHaveBeenCalledWith({
        where: { id: uuidC },
        include: { coins: { orderBy: { position: 'asc' }, include: { coin: { select: CATALOG_COIN_SELECT } } } },
      });
      expect(result).toBe(detail);
      expect(result.minGrade).toBe('XF');
    });
  });

  describe('getGaps — unknown set (criterion #9 from run_20260720_142942/prd.md)', () => {
    it('throws NotFoundException when no UserSet with that id exists', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(null);

      await expect(service.getGaps('user-1', uuidC)).rejects.toThrow(NotFoundException);
    });
  });

  describe('getGaps — not owner-restricted (criterion #9 from run_20260720_142942/prd.md)', () => {
    it('never calls getOwnedSetOrThrow-style ownership checks — no ForbiddenException even for a set owned by someone else', async () => {
      const detail = {
        id: uuidC,
        userId: 'someone-else',
        minGrade: null,
        coins: [{ id: 'usc-1', position: 1, coin: { id: 'coin-a', ownerships: [] } }],
      };
      mockPrismaService.userSet.findUnique.mockResolvedValue(detail);

      await expect(service.getGaps('user-1', uuidC)).resolves.toBeDefined();
    });

    it('fetches with the coins relation joined, ordered by position, and ownerships filtered to the caller', async () => {
      const detail = { id: uuidC, userId: 'someone-else', minGrade: null, coins: [] };
      mockPrismaService.userSet.findUnique.mockResolvedValue(detail);

      await service.getGaps('user-1', uuidC);

      expect(mockPrismaService.userSet.findUnique).toHaveBeenCalledWith({
        where: { id: uuidC },
        select: {
          id: true,
          userId: true,
          minGrade: true,
          circulationOnly: true,
          shareProgress: true,
          coins: {
            orderBy: { position: 'asc' },
            select: {
              id: true,
              position: true,
              coin: {
                select: {
                  ...CATALOG_COIN_SELECT,
                  ownerships: {
                    where: { userId: 'user-1' },
                    select: { grade: true, quantity: true, pricePaid: true, note: true },
                  },
                },
              },
            },
          },
        },
      });
    });

    it('never returns submittedByUserId or the ownerships array on a slot coin', async () => {
      // Honors the query's select the way Prisma does, so a query that fetches the full row
      // leaks submittedByUserId into the result here just as it would against the real DB.
      const row: Record<string, unknown> = {
        id: 'coin-a',
        name: 'Coin A',
        submittedByUserId: 'submitter-1',
        ownerships: [{ grade: 'VF' }],
      };
      mockPrismaService.userSet.findUnique.mockImplementation(
        async (args: { select?: { coins: { select: { coin: { select: Record<string, unknown> } } } } }) => {
          const coinSelect = args.select?.coins.select.coin.select;
          const coin = coinSelect
            ? Object.fromEntries(Object.entries(row).filter(([key]) => key in coinSelect))
            : row;
          return { id: uuidC, minGrade: null, coins: [{ id: 'usc-1', position: 1, coin }] };
        },
      );

      const result = await service.getGaps('user-1', uuidC);

      expect(result.slots[0].owned).toBe(true);
      expect(result.slots[0].coin).not.toHaveProperty('submittedByUserId');
      expect(result.slots[0].coin).not.toHaveProperty('ownerships');
    });

    it('is a single query — no per-slot/N+1 lookups against userSetCoin or ownership', async () => {
      const detail = {
        id: uuidC,
        minGrade: null,
        coins: [
          { id: 'usc-1', position: 1, coin: { id: 'coin-a', ownerships: [{ userId: 'user-1' }] } },
          { id: 'usc-2', position: 2, coin: { id: 'coin-b', ownerships: [] } },
          { id: 'usc-3', position: 3, coin: { id: 'coin-c', ownerships: [] } },
        ],
      };
      mockPrismaService.userSet.findUnique.mockResolvedValue(detail);

      await service.getGaps('user-1', uuidC);

      // Exactly one round trip for the whole set, regardless of how many slots it has —
      // a per-slot implementation would call one of these once per coin (3 times here)
      // instead of the nested `select` doing it in the single findUnique call above.
      expect(mockPrismaService.userSet.findUnique).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.userSetCoin.findMany).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.findMany).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.delete).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('getGaps — computation (criteria #10, #11 from run_20260720_142942/prd.md)', () => {
    it('marks a slot owned when the caller has a matching ownership row, not owned when the array is empty', async () => {
      const detail = {
        id: uuidC,
        minGrade: null,
        coins: [
          { id: 'usc-1', position: 1, coin: { id: 'coin-a', ownerships: [{ userId: 'user-1', coinId: 'coin-a' }] } },
          { id: 'usc-2', position: 2, coin: { id: 'coin-b', ownerships: [] } },
        ],
      };
      mockPrismaService.userSet.findUnique.mockResolvedValue(detail);

      const result = await service.getGaps('user-1', uuidC);

      // A mocked row without the new columns reads as 1 copy and no details.
      expect(result.slots).toEqual([
        {
          id: 'usc-1',
          position: 1,
          coin: { id: 'coin-a' },
          owned: true,
          grade: null,
          quantity: 1,
          hasDetails: false,
        },
        { id: 'usc-2', position: 2, coin: { id: 'coin-b' }, owned: false, grade: null },
      ]);
    });

    it('computes ownedCount, totalCount, and completionPercent rounded to the nearest integer', async () => {
      const detail = {
        id: uuidC,
        minGrade: null,
        coins: [
          { id: 'usc-1', position: 1, coin: { id: 'coin-a', ownerships: [{ userId: 'user-1' }] } },
          { id: 'usc-2', position: 2, coin: { id: 'coin-b', ownerships: [] } },
          { id: 'usc-3', position: 3, coin: { id: 'coin-c', ownerships: [] } },
        ],
      };
      mockPrismaService.userSet.findUnique.mockResolvedValue(detail);

      const result = await service.getGaps('user-1', uuidC);

      expect(result.ownedCount).toBe(1);
      expect(result.totalCount).toBe(3);
      // 1/3 = 33.33...% -> rounds to 33.
      expect(result.completionPercent).toBe(33);
      expect(result.setId).toBe(uuidC);
    });

    it('returns completionPercent: 0 for a set with zero coins, without dividing by zero', async () => {
      const detail = { id: uuidC, minGrade: null, coins: [] };
      mockPrismaService.userSet.findUnique.mockResolvedValue(detail);

      const result = await service.getGaps('user-1', uuidC);

      expect(result.totalCount).toBe(0);
      expect(result.ownedCount).toBe(0);
      expect(result.completionPercent).toBe(0);
      expect(result.slots).toEqual([]);
    });

    it('returns completionPercent: 100 when every coin is owned by the caller', async () => {
      const detail = {
        id: uuidC,
        minGrade: null,
        coins: [
          { id: 'usc-1', position: 1, coin: { id: 'coin-a', ownerships: [{ userId: 'user-1' }] } },
          { id: 'usc-2', position: 2, coin: { id: 'coin-b', ownerships: [{ userId: 'user-1' }] } },
        ],
      };
      mockPrismaService.userSet.findUnique.mockResolvedValue(detail);

      const result = await service.getGaps('user-1', uuidC);

      expect(result.completionPercent).toBe(100);
    });

    it("returns completionPercent: 0 when the caller owns none of the set's coins", async () => {
      const detail = {
        id: uuidC,
        minGrade: null,
        coins: [
          { id: 'usc-1', position: 1, coin: { id: 'coin-a', ownerships: [] } },
          { id: 'usc-2', position: 2, coin: { id: 'coin-b', ownerships: [] } },
        ],
      };
      mockPrismaService.userSet.findUnique.mockResolvedValue(detail);

      const result = await service.getGaps('user-1', uuidC);

      expect(result.ownedCount).toBe(0);
      expect(result.totalCount).toBe(2);
      expect(result.completionPercent).toBe(0);
    });
  });

  describe('getGaps — grades and upgrades (criteria #10, #11, #15 from run_20261102_194108/prd.md)', () => {
    const own = (coinId: string, grade: string | null) => [
      { userId: 'user-1', coinId, ownedAt: new Date('2026-01-01T00:00:00.000Z'), grade },
    ];

    function makeDetail(minGrade: string | null) {
      return {
        id: uuidC,
        userId: 'someone-else',
        minGrade,
        coins: [
          { id: 'usc-1', position: 1, coin: { id: 'coin-a', ownerships: own('coin-a', 'XF') } },
          { id: 'usc-2', position: 2, coin: { id: 'coin-b', ownerships: own('coin-b', 'F') } },
          { id: 'usc-3', position: 3, coin: { id: 'coin-c', ownerships: own('coin-c', null) } },
          { id: 'usc-4', position: 4, coin: { id: 'coin-d', ownerships: [] } },
        ],
      };
    }

    it('with minGrade VF flags lower-graded and ungraded owned coins, never an unowned one', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(makeDetail('VF'));

      const result = await service.getGaps('user-1', uuidC);

      expect(result.minGrade).toBe('VF');
      expect(result.slots.map((s) => s.grade)).toEqual(['XF', 'F', null, null]);
      expect(result.slots.map((s) => s.owned)).toEqual([true, true, true, false]);
      expect(result.slots.map((s) => s.needsUpgrade)).toEqual([false, true, true, false]);
      expect(result.upgradeCount).toBe(2);
    });

    it('a coin graded exactly at the minimum does not need an upgrade', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(makeDetail('XF'));

      const result = await service.getGaps('user-1', uuidC);

      expect(result.slots.map((s) => s.needsUpgrade)).toEqual([false, true, true, false]);
      expect(result.upgradeCount).toBe(2);
    });

    it('a higher minimum flags more coins (different input gives a different upgradeCount)', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(makeDetail('G'));
      const low = await service.getGaps('user-1', uuidC);

      mockPrismaService.userSet.findUnique.mockResolvedValue(makeDetail('UNC'));
      const high = await service.getGaps('user-1', uuidC);

      // With minGrade G only the ungraded owned coin fails; with UNC every owned coin fails.
      expect(low.upgradeCount).toBe(1);
      expect(high.upgradeCount).toBe(3);
      expect(low.slots.map((s) => s.needsUpgrade)).toEqual([false, false, true, false]);
      expect(high.slots.map((s) => s.needsUpgrade)).toEqual([true, true, true, false]);
    });

    it('does not change ownedCount, totalCount or completionPercent (same set with and without a minGrade)', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(makeDetail(null));
      const without = await service.getGaps('user-1', uuidC);

      mockPrismaService.userSet.findUnique.mockResolvedValue(makeDetail('UNC'));
      const withGoal = await service.getGaps('user-1', uuidC);

      expect(without.ownedCount).toBe(3);
      expect(without.totalCount).toBe(4);
      expect(without.completionPercent).toBe(75);
      expect(withGoal.ownedCount).toBe(without.ownedCount);
      expect(withGoal.totalCount).toBe(without.totalCount);
      expect(withGoal.completionPercent).toBe(without.completionPercent);
    });

    it('with minGrade null every slot has a grade but no needsUpgrade key, and the response has no upgradeCount key', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(makeDetail(null));

      const result = await service.getGaps('user-1', uuidC);

      expect(result.minGrade).toBeNull();
      expect(result.slots.map((s) => s.grade)).toEqual(['XF', 'F', null, null]);
      for (const slot of result.slots) {
        expect(slot).not.toHaveProperty('needsUpgrade');
      }
      expect(result).not.toHaveProperty('upgradeCount');
    });

    it('an empty set with a minGrade has upgradeCount 0 and no slots', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({
        id: uuidC,
        userId: 'someone-else',
        minGrade: 'VF',
        coins: [],
      });

      const result = await service.getGaps('user-1', uuidC);

      expect(result.upgradeCount).toBe(0);
      expect(result.slots).toEqual([]);
      expect(result.minGrade).toBe('VF');
    });

    it('a caller who owns nothing in a set with a minGrade gets upgradeCount 0 and every needsUpgrade false', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({
        id: uuidC,
        userId: 'someone-else',
        minGrade: 'XF',
        coins: [
          { id: 'usc-1', position: 1, coin: { id: 'coin-a', ownerships: [] } },
          { id: 'usc-2', position: 2, coin: { id: 'coin-b', ownerships: [] } },
        ],
      });

      const result = await service.getGaps('user-1', uuidC);

      expect(result.upgradeCount).toBe(0);
      expect(result.slots.map((s) => s.needsUpgrade)).toEqual([false, false]);
      expect(result.completionPercent).toBe(0);
    });

    it('still filters ownerships by the caller id, so the grades are the caller\'s own', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(makeDetail('VF'));

      await service.getGaps('user-9', uuidC);

      expect(mockPrismaService.userSet.findUnique).toHaveBeenCalledWith({
        where: { id: uuidC },
        select: {
          id: true,
          userId: true,
          minGrade: true,
          circulationOnly: true,
          shareProgress: true,
          coins: {
            orderBy: { position: 'asc' },
            select: {
              id: true,
              position: true,
              coin: {
                select: {
                  ...CATALOG_COIN_SELECT,
                  ownerships: {
                    where: { userId: 'user-9' },
                    select: { grade: true, quantity: true, pricePaid: true, note: true },
                  },
                },
              },
            },
          },
        },
      });
    });
  });

  describe('getGaps — quantity and hasDetails (criterion #26, R2, R3, R28 from run_20261212_220243/prd.md)', () => {
    type OwnershipRow = Record<string, unknown>;

    function detailFor(...ownerships: (OwnershipRow[] | null)[]) {
      return {
        id: uuidC,
        userId: 'someone-else',
        minGrade: null,
        coins: ownerships.map((rows, index) => ({
          id: `usc-${index + 1}`,
          position: index + 1,
          coin: { id: `coin-${index + 1}`, ownerships: rows ?? [] },
        })),
      };
    }

    const row = (values: OwnershipRow) => [
      { grade: null, quantity: 1, pricePaid: null, note: null, ...values },
    ];

    it('gives an owned slot its number of copies and hasDetails true when there are 2 or more copies', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(detailFor(row({ quantity: 3 })));

      const result = await service.getGaps('user-1', uuidC);

      expect(result.slots[0].owned).toBe(true);
      expect(result.slots[0].quantity).toBe(3);
      expect(result.slots[0].hasDetails).toBe(true);
    });

    it('follows the stored quantity (a different row gives a different number)', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(
        detailFor(row({ quantity: 2 }), row({ quantity: 9999 })),
      );

      const result = await service.getGaps('user-1', uuidC);

      expect(result.slots.map((s) => s.quantity)).toEqual([2, 9999]);
    });

    it('has hasDetails false for one copy, no price and no note', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(detailFor(row({})));

      const result = await service.getGaps('user-1', uuidC);

      expect(result.slots[0].quantity).toBe(1);
      expect(result.slots[0].hasDetails).toBe(false);
    });

    it('a grade alone is not details', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(detailFor(row({ grade: 'XF' })));

      const result = await service.getGaps('user-1', uuidC);

      expect(result.slots[0].grade).toBe('XF');
      expect(result.slots[0].hasDetails).toBe(false);
    });

    it('a price of 0 counts as a price, so hasDetails is true', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(detailFor(row({ pricePaid: '0.00' })));

      const result = await service.getGaps('user-1', uuidC);

      expect(result.slots[0].quantity).toBe(1);
      expect(result.slots[0].hasDetails).toBe(true);
    });

    it('a note alone makes hasDetails true', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(detailFor(row({ note: 'from my uncle' })));

      const result = await service.getGaps('user-1', uuidC);

      expect(result.slots[0].hasDetails).toBe(true);
    });

    it('gives a missing slot neither key', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(detailFor(row({ quantity: 4 }), null));

      const result = await service.getGaps('user-1', uuidC);

      expect(result.slots[0]).toHaveProperty('quantity', 4);
      expect(result.slots[1].owned).toBe(false);
      expect(result.slots[1]).not.toHaveProperty('quantity');
      expect(result.slots[1]).not.toHaveProperty('hasDetails');
    });

    it('never returns a price, a currency or a note, only quantity and hasDetails', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(
        detailFor(
          row({ quantity: 2, pricePaid: '1450.00', currency: 'EUR', note: 'secret provenance note', grade: 'VF' }),
        ),
      );

      const result = await service.getGaps('user-1', uuidC);

      const slot = result.slots[0];
      expect(Object.keys(slot).sort()).toEqual(
        ['coin', 'grade', 'hasDetails', 'id', 'owned', 'position', 'quantity'].sort(),
      );
      expect(slot).not.toHaveProperty('pricePaid');
      expect(slot).not.toHaveProperty('currency');
      expect(slot).not.toHaveProperty('note');
      const body = JSON.stringify(result);
      expect(body).not.toContain('secret provenance note');
      expect(body).not.toContain('1450');
      expect(body).not.toContain('EUR');
    });

    it('reads a mocked row without the new columns as 1 copy and no details', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(detailFor([{ grade: 'F' }]));

      const result = await service.getGaps('user-1', uuidC);

      expect(result.slots[0].quantity).toBe(1);
      expect(result.slots[0].hasDetails).toBe(false);
    });

    it('does not change ownedCount, totalCount, completionPercent or the upgrade fields (R3)', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({
        ...detailFor(row({ quantity: 5, grade: 'F' }), row({ quantity: 1, grade: 'XF' }), null, null),
        minGrade: 'VF',
      });

      const result = await service.getGaps('user-1', uuidC);

      expect(result.ownedCount).toBe(2);
      expect(result.totalCount).toBe(4);
      expect(result.completionPercent).toBe(50);
      expect(result.slots.map((s) => s.needsUpgrade)).toEqual([true, false, false, false]);
      expect(result.upgradeCount).toBe(1);
    });
  });

  describe('getCanonicalGaps — unchanged by copies, price and note (criterion #26 from run_20261212_220243/prd.md)', () => {
    const CHECKLIST_ID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

    it('keeps ownerships select { grade: true }, filtered to the caller', async () => {
      mockPrismaService.canonicalSet.findUnique.mockResolvedValue({ id: CHECKLIST_ID, coins: [] });

      await service.getCanonicalGaps('user-1', CHECKLIST_ID);

      expect(mockPrismaService.canonicalSet.findUnique).toHaveBeenCalledWith({
        where: { id: CHECKLIST_ID },
        select: {
          id: true,
          coins: {
            orderBy: { position: 'asc' },
            select: {
              id: true,
              position: true,
              coin: {
                select: {
                  ...CATALOG_COIN_SELECT,
                  ownerships: { where: { userId: 'user-1' }, select: { grade: true } },
                },
              },
            },
          },
        },
      });
    });

    it('returns slots with only the old keys: no quantity and no hasDetails, owned or not', async () => {
      mockPrismaService.canonicalSet.findUnique.mockResolvedValue({
        id: CHECKLIST_ID,
        coins: [
          { id: 'csc-1', position: 1, coin: { id: 'coin-a', ownerships: [{ grade: 'XF' }] } },
          { id: 'csc-2', position: 2, coin: { id: 'coin-b', ownerships: [] } },
        ],
      });

      const result = await service.getCanonicalGaps('user-1', CHECKLIST_ID);

      expect(result.slots).toEqual([
        { id: 'csc-1', position: 1, coin: { id: 'coin-a' }, owned: true, grade: 'XF' },
        { id: 'csc-2', position: 2, coin: { id: 'coin-b' }, owned: false, grade: null },
      ]);
      for (const slot of result.slots) {
        expect(slot).not.toHaveProperty('quantity');
        expect(slot).not.toHaveProperty('hasDetails');
      }
    });
  });

  // ---------------------------------------------------------------------------------------------
  // run_20261207_224401: set sync (source updates). Exact Prisma calls from plan.md Approach §3.
  // ---------------------------------------------------------------------------------------------

  const SYNC_SET_ID = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const CANON_ID = '9b2e4c1a-6d3f-4a8b-9c7e-1f2a3b4c5d6e';
  const SOURCE_SET_ID = 'c56a4180-65aa-42ec-a945-5fd21dec0538';
  const CANON_NAME = 'We Are Strong. We Are Together';
  const SOURCE_SET_NAME = "Bob's Lincoln Cents";

  function syncSet(overrides: Record<string, unknown> = {}) {
    return {
      id: SYNC_SET_ID,
      userId: 'user-1',
      name: 'My Clone',
      clonedFromCanonicalId: null,
      clonedFromUserSetId: null,
      minGrade: null,
      ...overrides,
    };
  }

  function catalogCoin(id: string, name: string) {
    return { id, name, country: 'Ukraine', denomination: '10 Hryvnias', year: 2025, status: 'approved' };
  }

  const LVIV = catalogCoin(uuidA, 'Lviv Oblast');
  const TERNOPIL = catalogCoin(uuidB, 'Ternopil Oblast');
  const CHERNIVTSI = catalogCoin(uuidC, 'Chernivtsi Oblast');

  /** The `coin` filter every new-coins query applies (plan.md Approach §3). */
  function newCoinFilter(callerId: string) {
    return {
      userSetCoins: { none: { userSetId: SYNC_SET_ID } },
      userSetDismissals: { none: { userSetId: SYNC_SET_ID } },
      OR: [{ status: 'approved' }, { status: 'pending', submittedByUserId: callerId }],
    };
  }

  function canonicalSourceCall(callerId: string) {
    return {
      where: { canonicalSetId: CANON_ID, coin: newCoinFilter(callerId) },
      orderBy: { position: 'asc' },
      select: { coin: { select: CATALOG_COIN_SELECT } },
    };
  }

  function userSourceCall(callerId: string) {
    return {
      where: { userSetId: SOURCE_SET_ID, coin: newCoinFilter(callerId) },
      orderBy: { position: 'asc' },
      select: { coin: { select: CATALOG_COIN_SELECT } },
    };
  }

  function expectNoWrites() {
    expect(mockPrismaService.userSetCoin.createMany).not.toHaveBeenCalled();
    expect(mockPrismaService.userSetCoin.deleteMany).not.toHaveBeenCalled();
    expect(mockPrismaService.userSetDismissedCoin.createMany).not.toHaveBeenCalled();
    expect(mockPrismaService.userSetDismissedCoin.deleteMany).not.toHaveBeenCalled();
  }

  describe('getSourceUpdates — canonical source (criteria #7, #8, #9, #16 from run_20261207_224401/prd.md)', () => {
    beforeEach(() => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet({ clonedFromCanonicalId: CANON_ID }));
      mockPrismaService.canonicalSet.findUnique.mockResolvedValue({ id: CANON_ID, name: CANON_NAME });
    });

    it('offers the coins added to the canonical source, with the source named', async () => {
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([{ coin: LVIV }, { coin: TERNOPIL }]);

      const result = await service.getSourceUpdates('user-1', SYNC_SET_ID);

      expect(result).toEqual({
        source: { type: 'canonical', id: CANON_ID, name: CANON_NAME },
        coins: [LVIV, TERNOPIL],
      });
    });

    it('returns whatever coins the query yields (one coin vs none differ)', async () => {
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValueOnce([{ coin: CHERNIVTSI }]);
      const one = await service.getSourceUpdates('user-1', SYNC_SET_ID);

      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValueOnce([]);
      const none = await service.getSourceUpdates('user-1', SYNC_SET_ID);

      expect(one.coins).toEqual([CHERNIVTSI]);
      expect(none.coins).toEqual([]);
      expect(none.source).toEqual({ type: 'canonical', id: CANON_ID, name: CANON_NAME });
    });

    it('looks up the canonical set by the clone FK, selecting only id and name', async () => {
      await service.getSourceUpdates('user-1', SYNC_SET_ID);

      expect(mockPrismaService.userSet.findUnique).toHaveBeenCalledWith({ where: { id: SYNC_SET_ID } });
      expect(mockPrismaService.canonicalSet.findUnique).toHaveBeenCalledWith({
        where: { id: CANON_ID },
        select: { id: true, name: true },
      });
    });

    it('queries the source rows minus coins in the set, minus dismissed coins, approved or own pending, in position order with CATALOG_COIN_SELECT', async () => {
      await service.getSourceUpdates('user-1', SYNC_SET_ID);

      expect(mockPrismaService.canonicalSetCoin.findMany).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.canonicalSetCoin.findMany).toHaveBeenCalledWith(canonicalSourceCall('user-1'));
      expect(mockPrismaService.userSetCoin.findMany).not.toHaveBeenCalled();
    });

    it('excludes coins the owner removed (in the set) and dismissed coins through the anti-joins', async () => {
      await service.getSourceUpdates('user-1', SYNC_SET_ID);

      const coinWhere = mockPrismaService.canonicalSetCoin.findMany.mock.calls[0][0].where.coin;
      expect(coinWhere.userSetCoins).toEqual({ none: { userSetId: SYNC_SET_ID } });
      expect(coinWhere.userSetDismissals).toEqual({ none: { userSetId: SYNC_SET_ID } });
    });

    it('scopes pending coins to the caller (different callers give different filters)', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(
        syncSet({ userId: 'user-7', clonedFromCanonicalId: CANON_ID }),
      );

      await service.getSourceUpdates('user-7', SYNC_SET_ID);

      expect(mockPrismaService.canonicalSetCoin.findMany).toHaveBeenCalledWith(canonicalSourceCall('user-7'));
      expect(mockPrismaService.canonicalSetCoin.findMany).not.toHaveBeenCalledWith(canonicalSourceCall('user-1'));
    });

    it('stores nothing: no write, no transaction', async () => {
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([{ coin: LVIV }]);

      await service.getSourceUpdates('user-1', SYNC_SET_ID);

      expectNoWrites();
      expect(mockPrismaService.userSetCoin.aggregate).not.toHaveBeenCalled();
      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
    });

    it('prefers the canonical source when both clone FKs are set', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(
        syncSet({ clonedFromCanonicalId: CANON_ID, clonedFromUserSetId: SOURCE_SET_ID }),
      );
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([{ coin: LVIV }]);

      const result = await service.getSourceUpdates('user-1', SYNC_SET_ID);

      expect(result.source).toEqual({ type: 'canonical', id: CANON_ID, name: CANON_NAME });
      expect(mockPrismaService.userSetCoin.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getSourceUpdates — user-set source (criteria #7, #8, #16 from run_20261207_224401/prd.md)', () => {
    beforeEach(() => {
      mockPrismaService.userSet.findUnique
        .mockResolvedValueOnce(syncSet({ clonedFromUserSetId: SOURCE_SET_ID }))
        .mockResolvedValueOnce({ id: SOURCE_SET_ID, name: SOURCE_SET_NAME });
    });

    it('offers the source set’s new coins with type user and the set name as stored', async () => {
      mockPrismaService.userSetCoin.findMany.mockResolvedValue([{ coin: TERNOPIL }]);

      const result = await service.getSourceUpdates('user-1', SYNC_SET_ID);

      expect(result).toEqual({ source: { type: 'user', id: SOURCE_SET_ID, name: SOURCE_SET_NAME }, coins: [TERNOPIL] });
    });

    it('looks the source set up with a second userSet.findUnique selecting id and name', async () => {
      await service.getSourceUpdates('user-1', SYNC_SET_ID);

      expect(mockPrismaService.userSet.findUnique).toHaveBeenNthCalledWith(1, { where: { id: SYNC_SET_ID } });
      expect(mockPrismaService.userSet.findUnique).toHaveBeenNthCalledWith(2, {
        where: { id: SOURCE_SET_ID },
        select: { id: true, name: true },
      });
      expect(mockPrismaService.canonicalSet.findUnique).not.toHaveBeenCalled();
    });

    it('does not offer another user’s pending coin: pending coins are limited to the caller, not the source owner', async () => {
      await service.getSourceUpdates('user-1', SYNC_SET_ID);

      expect(mockPrismaService.userSetCoin.findMany).toHaveBeenCalledWith(userSourceCall('user-1'));
      const coinWhere = mockPrismaService.userSetCoin.findMany.mock.calls[0][0].where.coin;
      expect(coinWhere.OR).toEqual([{ status: 'approved' }, { status: 'pending', submittedByUserId: 'user-1' }]);
      expect(mockPrismaService.canonicalSetCoin.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getSourceUpdates — no source (criteria #7, #16 from run_20261207_224401/prd.md)', () => {
    it('returns source: null and no coins when both clone FKs are null (blank set or deleted source)', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet());

      await expect(service.getSourceUpdates('user-1', SYNC_SET_ID)).resolves.toEqual({ source: null, coins: [] });
      expect(mockPrismaService.userSet.findUnique).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.canonicalSet.findUnique).not.toHaveBeenCalled();
      expect(mockPrismaService.canonicalSetCoin.findMany).not.toHaveBeenCalled();
      expect(mockPrismaService.userSetCoin.findMany).not.toHaveBeenCalled();
    });

    it('treats a set row without the clone FK fields as having no source', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue({ id: SYNC_SET_ID, userId: 'user-1' });

      await expect(service.getSourceUpdates('user-1', SYNC_SET_ID)).resolves.toEqual({ source: null, coins: [] });
    });

    it('returns source: null when the canonical source row is gone, without querying its coins', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet({ clonedFromCanonicalId: CANON_ID }));
      mockPrismaService.canonicalSet.findUnique.mockResolvedValue(null);

      await expect(service.getSourceUpdates('user-1', SYNC_SET_ID)).resolves.toEqual({ source: null, coins: [] });
      expect(mockPrismaService.canonicalSetCoin.findMany).not.toHaveBeenCalled();
    });

    it('returns source: null when the source user set is gone, without querying its coins', async () => {
      mockPrismaService.userSet.findUnique
        .mockResolvedValueOnce(syncSet({ clonedFromUserSetId: SOURCE_SET_ID }))
        .mockResolvedValueOnce(null);

      await expect(service.getSourceUpdates('user-1', SYNC_SET_ID)).resolves.toEqual({ source: null, coins: [] });
      expect(mockPrismaService.userSetCoin.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getSourceUpdates — ownership (criterion #6 from run_20261207_224401/prd.md)', () => {
    it('throws NotFoundException for an unknown set and reads no source', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(null);

      await expect(service.getSourceUpdates('user-1', SYNC_SET_ID)).rejects.toThrow(NotFoundException);
      expect(mockPrismaService.canonicalSet.findUnique).not.toHaveBeenCalled();
      expect(mockPrismaService.canonicalSetCoin.findMany).not.toHaveBeenCalled();
    });

    it('throws ForbiddenException for another user’s set and reads no source', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(
        syncSet({ userId: 'someone-else', clonedFromCanonicalId: CANON_ID }),
      );

      await expect(service.getSourceUpdates('user-1', SYNC_SET_ID)).rejects.toThrow(ForbiddenException);
      expect(mockPrismaService.canonicalSet.findUnique).not.toHaveBeenCalled();
      expect(mockPrismaService.canonicalSetCoin.findMany).not.toHaveBeenCalled();
    });
  });

  describe('applySourceUpdates — validation (criteria #10, #11, #16 from run_20261207_224401/prd.md)', () => {
    beforeEach(() => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet({ clonedFromCanonicalId: CANON_ID }));
      mockPrismaService.canonicalSet.findUnique.mockResolvedValue({ id: CANON_ID, name: CANON_NAME });
      mockPrismaService.canonicalSetCoin.findMany.mockResolvedValue([{ coin: LVIV }, { coin: TERNOPIL }]);
    });

    const emptyBodies: { label: string; dto: { add?: string[]; dismiss?: string[] } }[] = [
      { label: 'an empty body', dto: {} },
      { label: 'two empty arrays', dto: { add: [], dismiss: [] } },
      { label: 'an empty add only', dto: { add: [] } },
    ];

    it.each(emptyBodies)('rejects $label with 400 before any Prisma call', async ({ dto }) => {
      await expect(service.applySourceUpdates('user-1', SYNC_SET_ID, dto)).rejects.toThrow(BadRequestException);

      expect(mockPrismaService.userSet.findUnique).not.toHaveBeenCalled();
      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
      expectNoWrites();
    });

    it('rejects an id in both add and dismiss with 400 before any Prisma call', async () => {
      await expect(
        service.applySourceUpdates('user-1', SYNC_SET_ID, { add: [uuidA], dismiss: [uuidB, uuidA] }),
      ).rejects.toThrow(BadRequestException);

      expect(mockPrismaService.userSet.findUnique).not.toHaveBeenCalled();
      expectNoWrites();
    });

    it('rejects an add id that is not in the current new-coins list with 400 and writes nothing', async () => {
      await expect(
        service.applySourceUpdates('user-1', SYNC_SET_ID, { add: [uuidA, uuidC] }),
      ).rejects.toThrow(BadRequestException);

      expectNoWrites();
      expect(mockPrismaService.userSetCoin.aggregate).not.toHaveBeenCalled();
    });

    it('rejects a dismiss id that is not in the current new-coins list with 400 and writes nothing', async () => {
      await expect(
        service.applySourceUpdates('user-1', SYNC_SET_ID, { dismiss: [uuidC] }),
      ).rejects.toThrow(BadRequestException);

      expectNoWrites();
    });

    it('accepts the same ids once they are in the list (the 400 depends on the list, not the ids)', async () => {
      mockPrismaService.canonicalSetCoin.findMany
        .mockResolvedValueOnce([{ coin: LVIV }, { coin: CHERNIVTSI }])
        .mockResolvedValueOnce([{ coin: LVIV }]);

      await expect(service.applySourceUpdates('user-1', SYNC_SET_ID, { dismiss: [uuidC] })).resolves.toBeDefined();
      expect(mockPrismaService.userSetDismissedCoin.createMany).toHaveBeenCalledTimes(1);
    });

    it('rejects any id on a set with no source with 400 and writes nothing', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet());

      await expect(service.applySourceUpdates('user-1', SYNC_SET_ID, { add: [uuidA] })).rejects.toThrow(
        BadRequestException,
      );
      expectNoWrites();
    });

    it('throws NotFoundException for an unknown set and writes nothing', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(null);

      await expect(service.applySourceUpdates('user-1', SYNC_SET_ID, { add: [uuidA] })).rejects.toThrow(
        NotFoundException,
      );
      expectNoWrites();
      expect(mockPrismaService.canonicalSetCoin.findMany).not.toHaveBeenCalled();
    });

    it('throws ForbiddenException for another user’s set and writes nothing', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(
        syncSet({ userId: 'someone-else', clonedFromCanonicalId: CANON_ID }),
      );

      await expect(service.applySourceUpdates('user-1', SYNC_SET_ID, { add: [uuidA] })).rejects.toThrow(
        ForbiddenException,
      );
      expectNoWrites();
      expect(mockPrismaService.canonicalSetCoin.findMany).not.toHaveBeenCalled();
    });
  });

  describe('applySourceUpdates — writes (criteria #12, #13, #16 from run_20261207_224401/prd.md)', () => {
    beforeEach(() => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet({ clonedFromCanonicalId: CANON_ID }));
      mockPrismaService.canonicalSet.findUnique.mockResolvedValue({ id: CANON_ID, name: CANON_NAME });
    });

    it('appends added coins at max(position) + 1 in the source order, whatever order they were sent in', async () => {
      // Source order: Lviv, Ternopil, Chernivtsi. Sent: Chernivtsi then Lviv.
      mockPrismaService.canonicalSetCoin.findMany
        .mockResolvedValueOnce([{ coin: LVIV }, { coin: TERNOPIL }, { coin: CHERNIVTSI }])
        .mockResolvedValueOnce([{ coin: TERNOPIL }]);
      mockPrismaService.userSetCoin.aggregate.mockResolvedValue({ _max: { position: 7 } });

      await service.applySourceUpdates('user-1', SYNC_SET_ID, { add: [uuidC, uuidA] });

      expect(mockPrismaService.userSetCoin.aggregate).toHaveBeenCalledWith({
        where: { userSetId: SYNC_SET_ID },
        _max: { position: true },
      });
      expect(mockPrismaService.userSetCoin.createMany).toHaveBeenCalledWith({
        data: [
          { userSetId: SYNC_SET_ID, coinId: uuidA, position: 8 },
          { userSetId: SYNC_SET_ID, coinId: uuidC, position: 9 },
        ],
        skipDuplicates: true,
      });
      expect(mockPrismaService.userSetDismissedCoin.createMany).not.toHaveBeenCalled();
    });

    it('starts at position 1 for an empty set', async () => {
      mockPrismaService.canonicalSetCoin.findMany
        .mockResolvedValueOnce([{ coin: LVIV }, { coin: TERNOPIL }])
        .mockResolvedValueOnce([]);
      mockPrismaService.userSetCoin.aggregate.mockResolvedValue({ _max: { position: null } });

      await service.applySourceUpdates('user-1', SYNC_SET_ID, { add: [uuidB, uuidA] });

      expect(mockPrismaService.userSetCoin.createMany.mock.calls[0][0].data).toEqual([
        { userSetId: SYNC_SET_ID, coinId: uuidA, position: 1 },
        { userSetId: SYNC_SET_ID, coinId: uuidB, position: 2 },
      ]);
    });

    it('treats duplicate ids in one array as one', async () => {
      mockPrismaService.canonicalSetCoin.findMany
        .mockResolvedValueOnce([{ coin: LVIV }, { coin: TERNOPIL }])
        .mockResolvedValueOnce([{ coin: TERNOPIL }]);
      mockPrismaService.userSetCoin.aggregate.mockResolvedValue({ _max: { position: 2 } });

      await service.applySourceUpdates('user-1', SYNC_SET_ID, { add: [uuidA, uuidA] });

      expect(mockPrismaService.userSetCoin.createMany.mock.calls[0][0].data).toEqual([
        { userSetId: SYNC_SET_ID, coinId: uuidA, position: 3 },
      ]);
    });

    it('inserts a dismissal row per dismissed coin and adds nothing to the set', async () => {
      mockPrismaService.canonicalSetCoin.findMany
        .mockResolvedValueOnce([{ coin: LVIV }, { coin: TERNOPIL }, { coin: CHERNIVTSI }])
        .mockResolvedValueOnce([{ coin: LVIV }]);

      await service.applySourceUpdates('user-1', SYNC_SET_ID, { dismiss: [uuidC, uuidB] });

      expect(mockPrismaService.userSetDismissedCoin.createMany).toHaveBeenCalledWith({
        data: [
          { userSetId: SYNC_SET_ID, coinId: uuidB },
          { userSetId: SYNC_SET_ID, coinId: uuidC },
        ],
        skipDuplicates: true,
      });
      expect(mockPrismaService.userSetCoin.createMany).not.toHaveBeenCalled();
      expect(mockPrismaService.userSetCoin.aggregate).not.toHaveBeenCalled();
    });

    it('adds and dismisses in one transaction, and never deletes set coins', async () => {
      mockPrismaService.canonicalSetCoin.findMany
        .mockResolvedValueOnce([{ coin: LVIV }, { coin: TERNOPIL }])
        .mockResolvedValueOnce([]);
      mockPrismaService.userSetCoin.aggregate.mockResolvedValue({ _max: { position: 4 } });

      await service.applySourceUpdates('user-1', SYNC_SET_ID, { add: [uuidB], dismiss: [uuidA] });

      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.userSetCoin.createMany).toHaveBeenCalledWith({
        data: [{ userSetId: SYNC_SET_ID, coinId: uuidB, position: 5 }],
        skipDuplicates: true,
      });
      expect(mockPrismaService.userSetDismissedCoin.createMany).toHaveBeenCalledWith({
        data: [{ userSetId: SYNC_SET_ID, coinId: uuidA }],
        skipDuplicates: true,
      });
      expect(mockPrismaService.userSetCoin.deleteMany).not.toHaveBeenCalled();
      expect(mockPrismaService.userSetDismissedCoin.deleteMany).not.toHaveBeenCalled();
    });

    it('returns the updated list from a second query, not the list it validated against', async () => {
      mockPrismaService.canonicalSetCoin.findMany
        .mockResolvedValueOnce([{ coin: LVIV }, { coin: TERNOPIL }, { coin: CHERNIVTSI }])
        .mockResolvedValueOnce([{ coin: TERNOPIL }, { coin: CHERNIVTSI }]);
      mockPrismaService.userSetCoin.aggregate.mockResolvedValue({ _max: { position: 3 } });

      const result = await service.applySourceUpdates('user-1', SYNC_SET_ID, { add: [uuidA] });

      expect(mockPrismaService.canonicalSetCoin.findMany).toHaveBeenCalledTimes(2);
      expect(mockPrismaService.canonicalSetCoin.findMany).toHaveBeenNthCalledWith(1, canonicalSourceCall('user-1'));
      expect(mockPrismaService.canonicalSetCoin.findMany).toHaveBeenNthCalledWith(2, canonicalSourceCall('user-1'));
      expect(result).toEqual({
        source: { type: 'canonical', id: CANON_ID, name: CANON_NAME },
        coins: [TERNOPIL, CHERNIVTSI],
      });
    });

    it('works the same for a user-set source', async () => {
      mockPrismaService.userSet.findUnique
        .mockReset()
        .mockResolvedValueOnce(syncSet({ clonedFromUserSetId: SOURCE_SET_ID }))
        .mockResolvedValue({ id: SOURCE_SET_ID, name: SOURCE_SET_NAME });
      mockPrismaService.userSetCoin.findMany
        .mockResolvedValueOnce([{ coin: LVIV }, { coin: TERNOPIL }])
        .mockResolvedValueOnce([{ coin: LVIV }]);
      mockPrismaService.userSetCoin.aggregate.mockResolvedValue({ _max: { position: 10 } });

      const result = await service.applySourceUpdates('user-1', SYNC_SET_ID, { add: [uuidB] });

      expect(mockPrismaService.userSetCoin.findMany).toHaveBeenNthCalledWith(1, userSourceCall('user-1'));
      expect(mockPrismaService.userSetCoin.createMany).toHaveBeenCalledWith({
        data: [{ userSetId: SYNC_SET_ID, coinId: uuidB, position: 11 }],
        skipDuplicates: true,
      });
      expect(result).toEqual({ source: { type: 'user', id: SOURCE_SET_ID, name: SOURCE_SET_NAME }, coins: [LVIV] });
      expect(mockPrismaService.canonicalSetCoin.findMany).not.toHaveBeenCalled();
    });
  });

  describe('patchCoins — dismissals (criteria #14, #15, #16 from run_20261207_224401/prd.md)', () => {
    const id = SYNC_SET_ID;

    it('adding coins clears their dismissal rows, on a set without a source too', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet());

      await service.patchCoins('user-1', id, { add: [uuidA, uuidB, uuidA] });

      expect(mockPrismaService.userSetDismissedCoin.deleteMany).toHaveBeenCalledWith({
        where: { userSetId: id, coinId: { in: [uuidA, uuidB] } },
      });
      expect(mockPrismaService.userSetDismissedCoin.createMany).not.toHaveBeenCalled();
    });

    it('adding coins to a set with a source clears their dismissals (re-adding by hand)', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet({ clonedFromCanonicalId: CANON_ID }));

      await service.patchCoins('user-1', id, { add: [uuidC] });

      expect(mockPrismaService.userSetDismissedCoin.deleteMany).toHaveBeenCalledWith({
        where: { userSetId: id, coinId: { in: [uuidC] } },
      });
    });

    it('removing coins from a set with a source dismisses only the coins that were in the set', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet({ clonedFromCanonicalId: CANON_ID }));
      mockPrismaService.userSetCoin.findMany.mockResolvedValueOnce([{ coinId: uuidA }]);

      await service.patchCoins('user-1', id, { remove: [uuidA, uuidB] });

      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.userSetCoin.findMany).toHaveBeenNthCalledWith(1, {
        where: { userSetId: id, coinId: { in: [uuidA, uuidB] } },
        select: { coinId: true },
      });
      expect(mockPrismaService.userSetCoin.deleteMany).toHaveBeenCalledWith({
        where: { userSetId: id, coinId: { in: [uuidA, uuidB] } },
      });
      expect(mockPrismaService.userSetDismissedCoin.createMany).toHaveBeenCalledWith({
        data: [{ userSetId: id, coinId: uuidA }],
        skipDuplicates: true,
      });
    });

    it('dismisses every present coin (different present rows give different dismissals)', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet({ clonedFromUserSetId: SOURCE_SET_ID }));
      mockPrismaService.userSetCoin.findMany.mockResolvedValueOnce([{ coinId: uuidB }, { coinId: uuidC }]);

      await service.patchCoins('user-1', id, { remove: [uuidA, uuidB, uuidC] });

      expect(mockPrismaService.userSetDismissedCoin.createMany).toHaveBeenCalledWith({
        data: [
          { userSetId: id, coinId: uuidB },
          { userSetId: id, coinId: uuidC },
        ],
        skipDuplicates: true,
      });
    });

    it('writes no dismissal when none of the removed coins was in the set', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet({ clonedFromCanonicalId: CANON_ID }));
      mockPrismaService.userSetCoin.findMany.mockResolvedValueOnce([]);

      await service.patchCoins('user-1', id, { remove: [uuidA] });

      expect(mockPrismaService.userSetCoin.deleteMany).toHaveBeenCalledWith({
        where: { userSetId: id, coinId: { in: [uuidA] } },
      });
      expect(mockPrismaService.userSetDismissedCoin.createMany).not.toHaveBeenCalled();
    });

    it('removing coins from a set without a source writes no dismissal and uses no transaction', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet());

      await service.patchCoins('user-1', id, { remove: [uuidA, uuidB] });

      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
      expect(mockPrismaService.userSetCoin.deleteMany).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.userSetCoin.deleteMany).toHaveBeenCalledWith({
        where: { userSetId: id, coinId: { in: [uuidA, uuidB] } },
      });
      expect(mockPrismaService.userSetDismissedCoin.createMany).not.toHaveBeenCalled();
    });

    it('an id in both add and remove on a set with a source ends removed and dismissed (clear runs before the write)', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet({ clonedFromCanonicalId: CANON_ID }));
      mockPrismaService.userSetCoin.findMany.mockResolvedValueOnce([{ coinId: uuidA }]);

      await service.patchCoins('user-1', id, { add: [uuidA], remove: [uuidA] });

      const clearOrder = mockPrismaService.userSetDismissedCoin.deleteMany.mock.invocationCallOrder[0];
      const writeOrder = mockPrismaService.userSetDismissedCoin.createMany.mock.invocationCallOrder[0];
      expect(clearOrder).toBeLessThan(writeOrder);
      const addOrder = mockPrismaService.userSetCoin.createMany.mock.invocationCallOrder[0];
      const removeOrder = mockPrismaService.userSetCoin.deleteMany.mock.invocationCallOrder[0];
      expect(addOrder).toBeLessThan(removeOrder);
      expect(mockPrismaService.userSetDismissedCoin.createMany).toHaveBeenCalledWith({
        data: [{ userSetId: id, coinId: uuidA }],
        skipDuplicates: true,
      });
    });

    it('keeps the response: the set’s rows ordered by position', async () => {
      mockPrismaService.userSet.findUnique.mockResolvedValue(syncSet({ clonedFromCanonicalId: CANON_ID }));
      const rows = [{ id: 'usc-1', userSetId: id, coinId: uuidB, position: 1 }];
      mockPrismaService.userSetCoin.findMany.mockResolvedValueOnce([{ coinId: uuidA }]).mockResolvedValueOnce(rows);

      const result = await service.patchCoins('user-1', id, { remove: [uuidA] });

      expect(mockPrismaService.userSetCoin.findMany).toHaveBeenLastCalledWith({
        where: { userSetId: id },
        orderBy: { position: 'asc' },
      });
      expect(result).toBe(rows);
    });
  });
});
