/**
 * Tests for: the "Circulation coins only" rule in the API (unit)
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract
 *                  (counted-coins.ts, sets.service.ts, want-list.ts, PATCH /api/v1/sets/:id)
 * Covers criteria: #7, #8, #9, #10, #11, #12, #13, #32, #33
 *
 * CONTRACT_GAPs: none
 *
 * Prisma is a plain mock, so the rows are shaped as the queries would return them.
 */

import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, CoinGrade } from '@coin-collector/shared';
import type { PrismaService } from '../prisma/prisma.service';
import { publicCacheForTests } from '../public-cache/testing';
import { isNotCounted, withoutCirculationOnly } from './counted-coins';
import { UpdateSetDto } from './dto/update-set.dto';
import { buildGapView, SetsService } from './sets.service';
import type { GapSlotSource } from './sets.service';
import { buildWantList } from './want-list';
import type { WantListSlotSource } from './want-list';

const SET_ID = 'e2c56db5-dffb-48d3-b1c4-63c7981a9b46';

function coin(id: string, year: number, collectorOnly: boolean): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: 'Dollar',
    year,
    mintMark: '',
    variety: '',
    name: `Piece ${id}`,
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    collectorOnly,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

type Owned = CoinGrade | null | undefined; // undefined = not owned

interface Row {
  id: string;
  collectorOnly: boolean;
  owned?: Owned;
}

// k1 unowned collector-only, c1 owned F, c2 unowned, c3 owned XF, k2 owned ungraded collector-only.
const ROWS: Row[] = [
  { id: 'k1', collectorOnly: true },
  { id: 'c1', collectorOnly: false, owned: 'F' },
  { id: 'c2', collectorOnly: false },
  { id: 'c3', collectorOnly: false, owned: 'XF' },
  { id: 'k2', collectorOnly: true, owned: null },
];

const sources = (rows: Row[] = ROWS): GapSlotSource[] =>
  rows.map((row, index) => ({
    id: `slot-${row.id}`,
    position: index + 1,
    coin: coin(row.id, 2000 + index, row.collectorOnly),
    ownership: row.owned === undefined ? null : { grade: row.owned },
  }));

function makePrisma() {
  return {
    userSet: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'new' }),
      update: jest.fn().mockResolvedValue({ id: SET_ID }),
    },
    userSetCoin: {
      findMany: jest.fn().mockResolvedValue([]),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    canonicalSet: { findUnique: jest.fn().mockResolvedValue(null) },
    canonicalSetCoin: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(),
  };
}

function makeService() {
  const prisma = makePrisma();
  prisma.$transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback(prisma));
  const cache = publicCacheForTests(prisma);
  const invalidate = jest.spyOn(cache, 'invalidate');
  const service = new SetsService(prisma as unknown as PrismaService, cache);
  return { prisma, service, invalidate };
}

/** A row as getGaps selects it. */
function detailRow(circulationOnly: boolean, rows: Row[] = ROWS, minGrade: CoinGrade | null = 'VF') {
  return {
    id: SET_ID,
    userId: 'owner',
    minGrade,
    circulationOnly,
    coins: rows.map((row, index) => ({
      id: `slot-${row.id}`,
      position: index + 1,
      coin: {
        ...coin(row.id, 2000 + index, row.collectorOnly),
        ownerships: row.owned === undefined ? [] : [{ grade: row.owned, quantity: 1, pricePaid: null, note: null }],
      },
    })),
  };
}

describe('counted-coins', () => {
  it('leaves a coin out only when it is collector only and the switch is on', () => {
    expect(isNotCounted(true, { collectorOnly: true })).toBe(true);
    expect(isNotCounted(true, { collectorOnly: false })).toBe(false);
    expect(isNotCounted(true, {})).toBe(false);
    expect(isNotCounted(false, { collectorOnly: true })).toBe(false);
    expect(isNotCounted(undefined, { collectorOnly: true })).toBe(false);
  });

  it('strips circulationOnly without changing the row it was given', () => {
    const row = { id: 'a', name: 'A', circulationOnly: true };

    expect(withoutCirculationOnly(row)).toEqual({ id: 'a', name: 'A' });
    expect(row).toEqual({ id: 'a', name: 'A', circulationOnly: true });
    expect(withoutCirculationOnly({ id: 'b', circulationOnly: false })).toEqual({ id: 'b' });
  });

  it('returns the same object for a row without the key', () => {
    const row = { id: 'a', name: 'A' };

    expect(withoutCirculationOnly(row)).toBe(row);
  });
});

describe('buildGapView', () => {
  it('adds no new key when circulationOnly is not passed', () => {
    const view = buildGapView(SET_ID, 'VF', sources());

    expect(view).toMatchObject({ ownedCount: 3, totalCount: 5, completionPercent: 60, upgradeCount: 2 });
    expect(view).not.toHaveProperty('circulationOnly');
    expect(view).not.toHaveProperty('notCountedCount');
    for (const slot of view.slots) expect(slot).not.toHaveProperty('notCounted');
  });

  it('with false adds only circulationOnly: false and counts every coin', () => {
    const view = buildGapView(SET_ID, 'VF', sources(), false);

    expect(view).toEqual({ ...buildGapView(SET_ID, 'VF', sources()), circulationOnly: false });
    for (const slot of view.slots) expect(slot).not.toHaveProperty('notCounted');
  });

  it('with true leaves collector-only coins out of every number and marks their slots', () => {
    const view = buildGapView(SET_ID, 'VF', sources(), true);

    expect(view).toMatchObject({
      circulationOnly: true,
      notCountedCount: 2,
      ownedCount: 2,
      totalCount: 3,
      completionPercent: 67,
      upgradeCount: 1,
    });
    expect(view.slots.map((s) => s.coin.id)).toEqual(['k1', 'c1', 'c2', 'c3', 'k2']);
    expect(view.slots.filter((s) => s.notCounted === true).map((s) => s.coin.id)).toEqual(['k1', 'k2']);
    for (const slot of view.slots.filter((s) => !s.coin.collectorOnly)) expect(slot).not.toHaveProperty('notCounted');
    // The owned, ungraded collector-only coin keeps its state but never needs an upgrade.
    expect(view.slots[4]).toMatchObject({ owned: true, grade: null, needsUpgrade: false });
  });

  it('gives a set with only collector-only coins 0 of 0 and its not-counted number', () => {
    const view = buildGapView(SET_ID, null, sources([ROWS[0], ROWS[4]]), true);

    expect(view).toMatchObject({ ownedCount: 0, totalCount: 0, completionPercent: 0, notCountedCount: 2 });
    expect(view.slots).toHaveLength(2);
    expect(view).not.toHaveProperty('upgradeCount');
  });

  it('gives a switched-on set without collector-only coins a not-counted number of 0', () => {
    const view = buildGapView(SET_ID, null, sources([ROWS[1], ROWS[2]]), true);

    expect(view).toMatchObject({ notCountedCount: 0, ownedCount: 1, totalCount: 2, completionPercent: 50 });
  });
});

describe('SetsService.getGaps', () => {
  it("applies the switch to the owner's view", async () => {
    const { prisma, service } = makeService();
    prisma.userSet.findUnique.mockResolvedValue(detailRow(true));

    const view = await service.getGaps('owner', SET_ID);

    expect(view).toMatchObject({ circulationOnly: true, notCountedCount: 2, totalCount: 3, ownedCount: 2 });
  });

  it('tells the owner the switch is off', async () => {
    const { prisma, service } = makeService();
    prisma.userSet.findUnique.mockResolvedValue(detailRow(false));

    const view = await service.getGaps('owner', SET_ID);

    expect(view).toMatchObject({ circulationOnly: false, totalCount: 5 });
    expect(view).not.toHaveProperty('notCountedCount');
  });

  it('counts every coin for anyone else and does not send the switch', async () => {
    const { prisma, service } = makeService();
    prisma.userSet.findUnique.mockResolvedValue(detailRow(true));

    const view = await service.getGaps('someone-else', SET_ID);

    expect(view.totalCount).toBe(5);
    expect(view).not.toHaveProperty('circulationOnly');
    expect(view).not.toHaveProperty('notCountedCount');
    for (const slot of view.slots) expect(slot).not.toHaveProperty('notCounted');
  });

  it('counts every coin on a curated checklist', async () => {
    const { prisma, service } = makeService();
    const { coins } = detailRow(true);
    prisma.canonicalSet.findUnique.mockResolvedValue({ id: SET_ID, coins });

    const view = await service.getCanonicalGaps('owner', SET_ID);

    expect(view.totalCount).toBe(5);
    expect(view).not.toHaveProperty('circulationOnly');
    for (const slot of view.slots) expect(slot).not.toHaveProperty('notCounted');
  });
});

describe('SetsService.findAllForUser', () => {
  const listSlot = (name: string, collectorOnly: boolean, owned: boolean) => ({
    coinId: name,
    coin: {
      country: 'Ukraine',
      denomination: 'Dollar',
      year: 2012,
      mintMark: '',
      variety: '',
      name,
      isKeyDate: false,
      collectorOnly,
      ownerships: owned ? [{ coinId: name }] : [],
    },
  });
  const row = (id: string, circulationOnly: boolean, coins: ReturnType<typeof listSlot>[]) => ({
    id,
    userId: 'owner',
    name: id,
    minGrade: null,
    circulationOnly,
    coins,
  });
  const coins = [
    listSlot('Kyiv Oblast', true, false),
    listSlot('Odesa Oblast', false, false),
    listSlot('Lviv Oblast', false, true),
    listSlot('Sumy Oblast', true, true),
  ];

  it('selects collectorOnly and applies each set\'s own switch', async () => {
    const { prisma, service } = makeService();
    prisma.userSet.findMany.mockResolvedValue([
      row('on', true, coins),
      row('off', false, coins),
      row('only', true, [coins[0], coins[3]]),
      row('empty', true, []),
    ]);

    const [on, off, only, empty] = await service.findAllForUser('owner');

    expect(prisma.userSet.findMany.mock.calls[0][0].include.coins.select.coin.select.collectorOnly).toBe(true);
    expect(on).toMatchObject({ ownedCount: 1, totalCount: 2, notCountedCount: 2, firstMissing: 'Odesa Oblast' });
    expect(off).toMatchObject({ ownedCount: 2, totalCount: 4, firstMissing: 'Kyiv Oblast' });
    expect(off).not.toHaveProperty('notCountedCount');
    expect(only).toMatchObject({ ownedCount: 0, totalCount: 0, notCountedCount: 2, firstMissing: null });
    expect(empty).toMatchObject({ totalCount: 0, notCountedCount: 0 });
  });
});

describe('SetsService.getMemberships', () => {
  const slot = (coinId: string, collectorOnly: boolean) => ({ coinId, coin: { collectorOnly } });

  it("lists an on set's not-counted coins and keeps coinIds complete", async () => {
    const { prisma, service } = makeService();
    const coins = [slot('a', true), slot('b', false), slot('c', true)];
    prisma.userSet.findMany.mockResolvedValue([
      { id: '1', name: 'On', minGrade: null, circulationOnly: true, coins },
      { id: '2', name: 'Off', minGrade: null, circulationOnly: false, coins },
      { id: '3', name: 'None left out', minGrade: 'VF', circulationOnly: true, coins: [slot('b', false)] },
    ]);

    const result = await service.getMemberships('owner');

    expect(result).toEqual([
      { id: '1', name: 'On', minGrade: null, coinIds: ['a', 'b', 'c'], notCountedCoinIds: ['a', 'c'] },
      { id: '2', name: 'Off', minGrade: null, coinIds: ['a', 'b', 'c'] },
      { id: '3', name: 'None left out', minGrade: 'VF', coinIds: ['b'], notCountedCoinIds: [] },
    ]);
  });
});

describe('buildWantList with circulationOnly', () => {
  const want = (
    id: string,
    collectorOnly: boolean,
    setId: string,
    circulationOnly: boolean,
    minGrade: CoinGrade | null = null,
  ): WantListSlotSource => ({
    coin: coin(id, 2012, collectorOnly),
    userSet: { id: setId, name: setId, minGrade, circulationOnly },
  });

  it('lists a coin only for the sets where it counts', () => {
    const result = buildWantList(
      2,
      [want('k1', true, 'on', true), want('k1', true, 'off', false), want('k2', true, 'on', true)],
      [],
    );

    expect(result.missing.map((m) => m.coin.id)).toEqual(['k1']);
    expect(result.missing[0].sets).toEqual([{ id: 'off', name: 'off' }]);
    expect(result.setCount).toBe(2);
  });

  it('takes the upgrade target only from sets where the coin counts', () => {
    const slots = [want('k1', true, 'strict', true, 'UNC'), want('k1', true, 'loose', false, 'VF')];

    const result = buildWantList(2, slots, [{ coinId: 'k1', grade: 'F' }]);

    expect(result.upgrades).toHaveLength(1);
    expect(result.upgrades[0].targetGrade).toBe('VF');
    expect(result.upgrades[0].sets).toEqual([{ id: 'loose', name: 'loose' }]);
  });

  it('keeps circulation coins of an on set', () => {
    const result = buildWantList(1, [want('c1', false, 'on', true)], []);

    expect(result.missing.map((m) => m.coin.id)).toEqual(['c1']);
    expect(result.missing[0].sets).toEqual([{ id: 'on', name: 'on' }]);
  });
});

describe('public reads strip the switch', () => {
  it('findPublicById returns the set without circulationOnly', async () => {
    const { prisma, service } = makeService();
    const row = { id: SET_ID, userId: 'owner', name: 'Public', minGrade: 'VF', circulationOnly: true, coins: [] };
    prisma.userSet.findUnique.mockResolvedValue(row);

    const result = await service.findPublicById(SET_ID);

    expect(result).toMatchObject({ id: SET_ID, name: 'Public', minGrade: 'VF' });
    expect(result).not.toHaveProperty('circulationOnly');
  });
});

describe('UpdateSetDto circulationOnly', () => {
  const errorsFor = async (body: object) => validate(plainToInstance(UpdateSetDto, body));

  it.each([true, false])('accepts %j', async (circulationOnly) => {
    await expect(errorsFor({ circulationOnly })).resolves.toHaveLength(0);
  });

  it.each([null, 'true', 'false', 1, 0])('rejects %j', async (circulationOnly) => {
    const errors = await errorsFor({ circulationOnly });

    expect(errors.map((e) => e.property)).toEqual(['circulationOnly']);
  });
});

describe('SetsService.update circulationOnly', () => {
  it.each([true, false])('saves %j for the owner and clears the user-set cache', async (circulationOnly) => {
    const { prisma, service, invalidate } = makeService();
    prisma.userSet.findUnique.mockResolvedValue({ id: SET_ID, userId: 'owner' });

    await service.update('owner', SET_ID, { circulationOnly });

    expect(prisma.userSet.update).toHaveBeenCalledWith({ where: { id: SET_ID }, data: { circulationOnly } });
    expect(invalidate).toHaveBeenCalledWith('user-sets');
  });

  it('leaves the switch alone on a rename', async () => {
    const { prisma, service } = makeService();
    prisma.userSet.findUnique.mockResolvedValue({ id: SET_ID, userId: 'owner' });

    await service.update('owner', SET_ID, { name: 'Renamed' });

    expect(prisma.userSet.update).toHaveBeenCalledWith({ where: { id: SET_ID }, data: { name: 'Renamed' } });
  });

  it('refuses a non-owner and writes nothing', async () => {
    const { prisma, service, invalidate } = makeService();
    prisma.userSet.findUnique.mockResolvedValue({ id: SET_ID, userId: 'owner' });

    await expect(service.update('other', SET_ID, { circulationOnly: true })).rejects.toThrow(ForbiddenException);
    expect(prisma.userSet.update).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('names circulationOnly in the empty-body message', async () => {
    const { service } = makeService();

    const attempt = service.update('owner', SET_ID, {});

    await expect(attempt).rejects.toThrow(BadRequestException);
    await expect(service.update('owner', SET_ID, {})).rejects.toThrow(
      'Send name, minGrade, circulationOnly and/or shareProgress',
    );
  });
});

describe('SetsService.create never copies the switch', () => {
  it.each(['user', 'canonical'] as const)('does not name circulationOnly when cloning a %s set', async (type) => {
    const { prisma, service } = makeService();
    prisma.userSet.findUnique.mockResolvedValue({ id: SET_ID, userId: 'other', circulationOnly: true });

    await service.create('owner', { name: 'Clone', cloneFrom: { type, id: SET_ID } });

    expect(prisma.userSet.create).toHaveBeenCalledTimes(1);
    expect(prisma.userSet.create.mock.calls[0][0].data).not.toHaveProperty('circulationOnly');
  });
});
