/**
 * Tests for: an owner's shared progress (unit): builder, DTO, service, and the cached list of shared set ids
 * Contract source: runs/run_20270101_222806/plan.md § Interface Contract, Test notes
 * Covers criteria: #1, #2, #3, #4, #5, #6, #7, #8, #9, #10
 *
 * CONTRACT_GAPs: none
 *
 * Prisma is a plain mock, so the rows are shaped as the queries would return them.
 */

import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import type { PrismaService } from '../prisma/prisma.service';
import { publicCacheForTests } from '../public-cache/testing';
import { UpdateSetDto } from './dto/update-set.dto';
import { buildSharedProgress, withoutShareProgress } from './shared-progress';
import type { SharedProgressSlot } from './shared-progress';
import { SetsController } from './sets.controller';
import { SetsService } from './sets.service';

const SET_ID = 'e2c56db5-dffb-48d3-b1c4-63c7981a9b46';
const OTHER_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

// k1 unowned collector-only, c1 owned, c2 unowned, c3 owned, k2 owned collector-only.
const SLOTS: SharedProgressSlot[] = [
  { coinId: 'k1', coin: { collectorOnly: true }, owned: false },
  { coinId: 'c1', coin: { collectorOnly: false }, owned: true },
  { coinId: 'c2', coin: {}, owned: false },
  { coinId: 'c3', coin: { collectorOnly: false }, owned: true },
  { coinId: 'k2', coin: { collectorOnly: true }, owned: true },
];

/** The live query's row for the same slots. */
function liveRow(circulationOnly: boolean, slots: readonly SharedProgressSlot[] = SLOTS) {
  return {
    circulationOnly,
    coins: slots.map((slot) => ({
      coinId: slot.coinId,
      coin: {
        collectorOnly: slot.coin.collectorOnly ?? false,
        ownerships: slot.owned ? [{ coinId: slot.coinId }] : [],
      },
    })),
  };
}

function makePrisma() {
  return {
    userSet: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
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

function makeService(cacheEnabled = false) {
  const prisma = makePrisma();
  prisma.$transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback(prisma));
  const cache = publicCacheForTests(prisma, { enabled: cacheEnabled });
  const invalidate = jest.spyOn(cache, 'invalidate');
  const service = new SetsService(prisma as unknown as PrismaService, cache);
  return { prisma, service, invalidate };
}

const notFoundBody = async (attempt: Promise<unknown>) => {
  const error: unknown = await attempt.then(
    () => null,
    (err: unknown) => err,
  );
  expect(error).toBeInstanceOf(NotFoundException);
  return (error as NotFoundException).getResponse();
};

describe('buildSharedProgress', () => {
  it('leaves collector-only coins out, owned or not, when circulationOnly is on', () => {
    expect(buildSharedProgress(true, SLOTS)).toStrictEqual({
      ownedCount: 2,
      totalCount: 3,
      notCountedCount: 2,
      coins: [
        { coinId: 'k1', status: 'notCounted' },
        { coinId: 'c1', status: 'owned' },
        { coinId: 'c2', status: 'missing' },
        { coinId: 'c3', status: 'owned' },
        { coinId: 'k2', status: 'notCounted' },
      ],
    });
  });

  it('counts every coin when circulationOnly is off', () => {
    expect(buildSharedProgress(false, SLOTS)).toStrictEqual({
      ownedCount: 3,
      totalCount: 5,
      notCountedCount: 0,
      coins: [
        { coinId: 'k1', status: 'missing' },
        { coinId: 'c1', status: 'owned' },
        { coinId: 'c2', status: 'missing' },
        { coinId: 'c3', status: 'owned' },
        { coinId: 'k2', status: 'owned' },
      ],
    });
  });

  it('answers an empty set with zeros and no coins', () => {
    expect(buildSharedProgress(true, [])).toStrictEqual({
      ownedCount: 0,
      totalCount: 0,
      notCountedCount: 0,
      coins: [],
    });
  });

  it('answers a set where no coin counts with every coin notCounted', () => {
    const collectors = SLOTS.filter((slot) => slot.coin.collectorOnly === true);

    expect(buildSharedProgress(true, collectors)).toStrictEqual({
      ownedCount: 0,
      totalCount: 0,
      notCountedCount: 2,
      coins: [
        { coinId: 'k1', status: 'notCounted' },
        { coinId: 'k2', status: 'notCounted' },
      ],
    });
  });

  it('copies nothing but the coin id and status from a slot', () => {
    const extra = [{ ...SLOTS[1], grade: 'VF', note: 'private', pricePaid: '12.00' }];

    expect(buildSharedProgress(false, extra).coins).toStrictEqual([{ coinId: 'c1', status: 'owned' }]);
  });
});

describe('withoutShareProgress', () => {
  it('strips the key without changing the row it was given', () => {
    const row = { id: 'a', name: 'A', shareProgress: true };

    expect(withoutShareProgress(row)).toStrictEqual({ id: 'a', name: 'A' });
    expect(row).toStrictEqual({ id: 'a', name: 'A', shareProgress: true });
    expect(withoutShareProgress({ id: 'b', shareProgress: false })).toStrictEqual({ id: 'b' });
  });

  it('returns the same object for a row without the key', () => {
    const row = { id: 'a', name: 'A' };

    expect(withoutShareProgress(row)).toBe(row);
  });
});

describe('UpdateSetDto shareProgress', () => {
  const errorsFor = async (body: object) => validate(plainToInstance(UpdateSetDto, body));

  it.each([true, false])('accepts %j', async (shareProgress) => {
    await expect(errorsFor({ shareProgress })).resolves.toHaveLength(0);
  });

  it('accepts it together with the other fields', async () => {
    await expect(errorsFor({ name: 'A', circulationOnly: true, shareProgress: true })).resolves.toHaveLength(0);
  });

  it.each([null, 'true', 'false', 1, 0])('rejects %j', async (shareProgress) => {
    const errors = await errorsFor({ shareProgress });

    expect(errors.map((e) => e.property)).toEqual(['shareProgress']);
  });
});

describe('SetsService.getPublicProgress', () => {
  it('reads one narrow row for a shared set and answers about the owner', async () => {
    const { prisma, service } = makeService();
    prisma.userSet.findFirst.mockResolvedValue(liveRow(true));

    const result = await service.getPublicProgress(SET_ID);

    expect(result).toStrictEqual(buildSharedProgress(true, SLOTS));
    expect(prisma.userSet.findFirst).toHaveBeenCalledWith({
      where: { id: SET_ID, shareProgress: true },
      select: {
        circulationOnly: true,
        coins: {
          orderBy: { position: 'asc' },
          select: {
            coinId: true,
            coin: {
              select: {
                collectorOnly: true,
                ownerships: { where: { user: { userSets: { some: { id: SET_ID } } } }, select: { coinId: true } },
              },
            },
          },
        },
      },
    });
  });

  it('follows the switch the row carries', async () => {
    const { prisma, service } = makeService();
    prisma.userSet.findFirst.mockResolvedValue(liveRow(false));

    await expect(service.getPublicProgress(SET_ID)).resolves.toMatchObject({
      ownedCount: 3,
      totalCount: 5,
      notCountedCount: 0,
    });
  });

  it('answers 404 "Progress not found" when no shared row matches', async () => {
    const { service } = makeService();

    const body = await notFoundBody(service.getPublicProgress(SET_ID));

    expect(body).toEqual({ statusCode: 404, error: 'Not Found', message: 'Progress not found' });
  });

  it('gives the same 404 from the id list and from the live query', async () => {
    const fromList = makeService(true);
    const fromRow = makeService(false);

    const a = await notFoundBody(fromList.service.getPublicProgress(SET_ID, true));
    const b = await notFoundBody(fromRow.service.getPublicProgress(SET_ID, true));

    expect(a).toEqual(b);
    expect(fromList.prisma.userSet.findFirst).not.toHaveBeenCalled();
    expect(fromRow.prisma.userSet.findFirst).toHaveBeenCalledTimes(1);
  });

  it('keeps only the list of shared ids: two anonymous requests for an unshared set query once', async () => {
    const { prisma, service } = makeService(true);
    prisma.userSet.findMany.mockResolvedValue([{ id: OTHER_ID }]);

    await expect(service.getPublicProgress(SET_ID, true)).rejects.toThrow(NotFoundException);
    await expect(service.getPublicProgress(SET_ID, true)).rejects.toThrow(NotFoundException);

    expect(prisma.userSet.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.userSet.findMany).toHaveBeenCalledWith({ where: { shareProgress: true }, select: { id: true } });
    expect(prisma.userSet.findFirst).not.toHaveBeenCalled();
  });

  it('reads a shared set from the database on every request', async () => {
    const { prisma, service } = makeService(true);
    prisma.userSet.findMany.mockResolvedValue([{ id: SET_ID }]);
    prisma.userSet.findFirst.mockResolvedValueOnce(liveRow(false)).mockResolvedValueOnce(liveRow(true));

    await expect(service.getPublicProgress(SET_ID, true)).resolves.toMatchObject({ totalCount: 5 });
    await expect(service.getPublicProgress(SET_ID, true)).resolves.toMatchObject({ totalCount: 3 });

    expect(prisma.userSet.findFirst).toHaveBeenCalledTimes(2);
    expect(prisma.userSet.findMany).toHaveBeenCalledTimes(1);
  });

  it('is a 404 once sharing is off, even while the id is still listed', async () => {
    const { prisma, service } = makeService(true);
    prisma.userSet.findMany.mockResolvedValue([{ id: SET_ID }]);
    prisma.userSet.findFirst.mockResolvedValueOnce(liveRow(false)).mockResolvedValue(null);

    await service.getPublicProgress(SET_ID, true);

    await expect(service.getPublicProgress(SET_ID, true)).rejects.toThrow('Progress not found');
  });

  it('skips the id list for a caller with a token', async () => {
    const { prisma, service } = makeService(true);
    prisma.userSet.findFirst.mockResolvedValue(liveRow(false));

    await expect(service.getPublicProgress(SET_ID, false)).resolves.toMatchObject({ totalCount: 5 });

    expect(prisma.userSet.findMany).not.toHaveBeenCalled();
  });

  it('reloads the id list after sharing is turned on', async () => {
    const { prisma, service } = makeService(true);
    prisma.userSet.findMany.mockResolvedValueOnce([]).mockResolvedValue([{ id: SET_ID }]);
    prisma.userSet.findUnique.mockResolvedValue({ id: SET_ID, userId: 'owner' });
    prisma.userSet.findFirst.mockResolvedValue(liveRow(false));

    await expect(service.getPublicProgress(SET_ID, true)).rejects.toThrow(NotFoundException);
    await service.update('owner', SET_ID, { shareProgress: true });

    await expect(service.getPublicProgress(SET_ID, true)).resolves.toMatchObject({ ownedCount: 3 });
  });

  it('is a public route', () => {
    const handler = Object.getOwnPropertyDescriptor(SetsController.prototype, 'getPublicProgress')?.value as object;

    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true);
  });
});

describe('SetsService.update shareProgress', () => {
  it.each([true, false])('saves %j for the owner and clears both tags', async (shareProgress) => {
    const { prisma, service, invalidate } = makeService();
    prisma.userSet.findUnique.mockResolvedValue({ id: SET_ID, userId: 'owner' });

    await service.update('owner', SET_ID, { shareProgress });

    expect(prisma.userSet.update).toHaveBeenCalledWith({ where: { id: SET_ID }, data: { shareProgress } });
    expect(invalidate).toHaveBeenCalledWith('user-sets');
    expect(invalidate).toHaveBeenCalledWith('shared-sets');
  });

  it('leaves the switch and the shared list alone on a rename', async () => {
    const { prisma, service, invalidate } = makeService();
    prisma.userSet.findUnique.mockResolvedValue({ id: SET_ID, userId: 'owner' });

    await service.update('owner', SET_ID, { name: 'Renamed' });

    expect(prisma.userSet.update).toHaveBeenCalledWith({ where: { id: SET_ID }, data: { name: 'Renamed' } });
    expect(invalidate).not.toHaveBeenCalledWith('shared-sets');
  });

  it('refuses a non-owner and writes nothing', async () => {
    const { prisma, service, invalidate } = makeService();
    prisma.userSet.findUnique.mockResolvedValue({ id: SET_ID, userId: 'owner' });

    await expect(service.update('other', SET_ID, { shareProgress: true })).rejects.toThrow(ForbiddenException);
    expect(prisma.userSet.update).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('answers 404 for an unknown set', async () => {
    const { prisma, service } = makeService();

    await expect(service.update('owner', SET_ID, { shareProgress: true })).rejects.toThrow(NotFoundException);
    expect(prisma.userSet.update).not.toHaveBeenCalled();
  });

  it('names shareProgress in the empty-body message', async () => {
    const { service } = makeService();

    await expect(service.update('owner', SET_ID, {})).rejects.toThrow(BadRequestException);
    await expect(service.update('owner', SET_ID, {})).rejects.toThrow(
      'Send name, minGrade, circulationOnly and/or shareProgress',
    );
  });
});

describe('SetsService.getGaps shareProgress', () => {
  const row = (shareProgress: boolean) => ({
    id: SET_ID,
    userId: 'owner',
    minGrade: null,
    circulationOnly: false,
    shareProgress,
    coins: [],
  });

  it.each([true, false])('tells the owner the saved value %j', async (shareProgress) => {
    const { prisma, service } = makeService();
    prisma.userSet.findUnique.mockResolvedValue(row(shareProgress));

    await expect(service.getGaps('owner', SET_ID)).resolves.toMatchObject({ shareProgress });
  });

  it('adds no key for anyone else', async () => {
    const { prisma, service } = makeService();
    prisma.userSet.findUnique.mockResolvedValue(row(true));

    const view = await service.getGaps('someone-else', SET_ID);

    expect(view.setId).toBe(SET_ID);
    expect(view).not.toHaveProperty('shareProgress');
  });

  it('adds no key on a checklist gap view', async () => {
    const { prisma, service } = makeService();
    prisma.canonicalSet.findUnique.mockResolvedValue({ id: SET_ID, coins: [] });

    const view = await service.getCanonicalGaps('owner', SET_ID);

    expect(view).not.toHaveProperty('shareProgress');
  });
});

describe('public reads and clones never carry shareProgress', () => {
  const publicRow = {
    id: SET_ID,
    userId: 'owner',
    name: 'Public',
    minGrade: null,
    circulationOnly: true,
    shareProgress: true,
    createdAt: new Date(0),
  };

  it('findPublicById strips it', async () => {
    const { prisma, service } = makeService();
    prisma.userSet.findUnique.mockResolvedValue({ ...publicRow, coins: [] });

    const result = await service.findPublicById(SET_ID);

    expect(result).toMatchObject({ id: SET_ID, name: 'Public' });
    expect(result).not.toHaveProperty('shareProgress');
  });

  it('findAllPublic strips it', async () => {
    const { prisma, service } = makeService();
    prisma.userSet.findMany.mockResolvedValue([{ ...publicRow, _count: { coins: 2 } }]);

    const result = await service.findAllPublic({ page: 1, limit: 20, sort: 'newest' });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ id: SET_ID, coinCount: 2 });
    expect(result.items[0]).not.toHaveProperty('shareProgress');
  });

  it.each(['user', 'canonical'] as const)('does not name it when cloning a %s set', async (type) => {
    const { prisma, service } = makeService();
    prisma.userSet.findUnique.mockResolvedValue({ id: SET_ID, userId: 'other', shareProgress: true });

    await service.create('owner', { name: 'Clone', cloneFrom: { type, id: SET_ID } });

    expect(prisma.userSet.create).toHaveBeenCalledTimes(1);
    expect(prisma.userSet.create.mock.calls[0][0].data).not.toHaveProperty('shareProgress');
  });
});
