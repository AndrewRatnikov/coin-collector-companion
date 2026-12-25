/**
 * Tests for: clearing the public cache on every write that changes public data.
 * Covers:
 * - a coin approved, rejected or edited in review, and an import group approved → `coins`
 * - a user set created (blank or cloned), changed (renamed, coins added or removed, source updates applied) or
 *   deleted → `user-sets`
 * - an account deleted → `user-sets`
 * - new spot prices stored by the daily fetch → reloaded into memory
 * - a write that fails (or changes nothing) clears nothing
 */

import { ForbiddenException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { AdminService } from '../admin/admin.service';
import { AuthService } from '../auth/auth.service';
import type { TokenService } from '../auth/token.service';
import type { PrismaService } from '../prisma/prisma.service';
import { SetsService } from '../sets/sets.service';
import { SpotPricesService } from '../spot-prices/spot-prices.service';
import { publicCacheForTests } from './testing';

const OWNER = 'user-1';
const SET_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
const CANONICAL_ID = '6f9619ff-8b86-4011-b42d-00c04fc964ff';

function cacheSpy() {
  const cache = publicCacheForTests({}, { enabled: true });
  return { cache, invalidate: jest.spyOn(cache, 'invalidate'), reload: jest.spyOn(cache, 'reloadSpotPrices') };
}

describe('AdminService clears `coins`', () => {
  function adminWith(prisma: Record<string, unknown>) {
    const spy = cacheSpy();
    return { service: new AdminService(prisma as unknown as PrismaService, spy.cache), ...spy };
  }

  it.each(['approved', 'rejected'] as const)('after a coin is %s in review', async (status) => {
    const prisma = {
      coin: {
        findUnique: jest.fn().mockResolvedValue({ id: 'c1', status: 'pending' }),
        update: jest.fn().mockResolvedValue({ id: 'c1', status, submitter: null }),
      },
    };
    const { service, invalidate } = adminWith(prisma);
    await service.reviewCoin('c1', { status, name: 'Edited name' });
    expect(invalidate).toHaveBeenCalledWith('coins');
  });

  it('not when the review fails', async () => {
    const prisma = { coin: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', status: 'approved' }), update: jest.fn() } };
    const { service, invalidate } = adminWith(prisma);
    await expect(service.reviewCoin('c1', { status: 'approved' })).rejects.toThrow();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('after an import group is approved, and not when it approved nothing', async () => {
    const updateMany = jest.fn().mockResolvedValueOnce({ count: 4 }).mockResolvedValueOnce({ count: 0 });
    const { service, invalidate } = adminWith({ coin: { updateMany } });
    await service.approveImportGroup({ country: 'USA', denomination: 'Cent' });
    expect(invalidate).toHaveBeenCalledWith('coins');
    invalidate.mockClear();
    await service.approveImportGroup({ country: 'USA', denomination: 'Cent' });
    expect(invalidate).not.toHaveBeenCalled();
  });
});

describe('SetsService clears `user-sets`', () => {
  const ownedSet = {
    id: SET_ID,
    userId: OWNER,
    name: 'Mine',
    minGrade: null,
    clonedFromCanonicalId: CANONICAL_ID,
    clonedFromUserSetId: null,
  };

  function prismaMock() {
    const tx = {
      canonicalSetCoin: {
        findMany: jest.fn().mockResolvedValue([{ coinId: 'c1', position: 1, coin: { id: 'c1' } }]),
      },
      canonicalSet: { findUnique: jest.fn().mockResolvedValue({ id: CANONICAL_ID, name: 'Checklist' }) },
      userSet: { create: jest.fn().mockResolvedValue({ id: 'new' }) },
      userSetCoin: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        aggregate: jest.fn().mockResolvedValue({ _max: { position: 3 } }),
        findMany: jest.fn().mockResolvedValue([{ coinId: 'c1' }]),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      userSetDismissedCoin: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    return {
      tx,
      userSet: {
        create: jest.fn().mockResolvedValue({ id: 'new' }),
        findUnique: jest.fn().mockResolvedValue(ownedSet),
        update: jest.fn().mockResolvedValue(ownedSet),
        delete: jest.fn().mockResolvedValue(ownedSet),
      },
      userSetCoin: { findMany: jest.fn().mockResolvedValue([]), deleteMany: jest.fn() },
      $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    };
  }

  function setsWith(prisma: ReturnType<typeof prismaMock>) {
    const spy = cacheSpy();
    return { service: new SetsService(prisma as unknown as PrismaService, spy.cache), ...spy };
  }

  const writes: Array<[string, (s: SetsService) => Promise<unknown>]> = [
    ['create (blank)', (s) => s.create(OWNER, { name: 'New' })],
    ['create (clone)', (s) => s.create(OWNER, { name: 'Clone', cloneFrom: { type: 'canonical', id: CANONICAL_ID } })],
    ['update', (s) => s.update(OWNER, SET_ID, { name: 'Renamed' })],
    ['remove', (s) => s.remove(OWNER, SET_ID)],
    ['patchCoins (add)', (s) => s.patchCoins(OWNER, SET_ID, { add: ['c9'] })],
    ['patchCoins (remove)', (s) => s.patchCoins(OWNER, SET_ID, { remove: ['c1'] })],
    ['applySourceUpdates', (s) => s.applySourceUpdates(OWNER, SET_ID, { add: ['c1'] })],
  ];

  it.each(writes)('after %s', async (_name, write) => {
    const prisma = prismaMock();
    // The source has c1 only until it's added.
    prisma.tx.canonicalSetCoin.findMany
      .mockResolvedValueOnce([{ coinId: 'c1', position: 1, coin: { id: 'c1' } }])
      .mockResolvedValue([]);
    const { service, invalidate } = setsWith(prisma);
    await write(service);
    expect(invalidate).toHaveBeenCalledWith('user-sets');
    expect(invalidate).not.toHaveBeenCalledWith('coins');
  });

  it.each(writes.filter(([name]) => !name.startsWith('create')))('not when %s is refused', async (_name, write) => {
    const prisma = prismaMock();
    prisma.userSet.findUnique.mockResolvedValue({ ...ownedSet, userId: 'someone-else' });
    const { service, invalidate } = setsWith(prisma);
    await expect(write(service)).rejects.toThrow(ForbiddenException);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('not when patchCoins changes nothing', async () => {
    const prisma = prismaMock();
    const { service, invalidate } = setsWith(prisma);
    await service.patchCoins(OWNER, SET_ID, {});
    expect(invalidate).not.toHaveBeenCalled();
  });
});

describe('AuthService clears `user-sets`', () => {
  it('after an account is deleted', async () => {
    const tx = {
      ownership: { deleteMany: jest.fn() },
      userSet: { deleteMany: jest.fn() },
      user: { delete: jest.fn() },
    };
    const prisma = {
      user: { findUniqueOrThrow: jest.fn().mockResolvedValue({ id: OWNER, email: 'a@example.com', passwordHash: null }) },
      $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const { cache, invalidate } = cacheSpy();
    const service = new AuthService(prisma as unknown as PrismaService, {} as JwtService, {} as TokenService, cache);

    await expect(service.deleteAccount(OWNER, { confirmEmail: 'nope@example.com' })).rejects.toThrow();
    expect(invalidate).not.toHaveBeenCalled();

    await service.deleteAccount(OWNER, { confirmEmail: 'A@example.com' });
    expect(invalidate).toHaveBeenCalledWith('user-sets');
  });
});

describe('SpotPricesService reloads the prices in memory', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  function serviceWith(create: jest.Mock) {
    const prisma = { spotPrice: { create, findFirst: jest.fn().mockResolvedValue(null) } } as unknown as PrismaService;
    const config = { get: () => 'test-key' } as unknown as ConfigService;
    const spy = cacheSpy();
    const service = new SpotPricesService(prisma, config, spy.cache);
    jest.spyOn((service as unknown as { logger: { error: () => void } }).logger, 'error').mockImplementation(() => undefined);
    return { service, ...spy };
  }

  function mockProvider(body: unknown, ok = true) {
    global.fetch = jest.fn().mockResolvedValue({ ok, status: ok ? 200 : 500, json: async () => body }) as unknown as typeof fetch;
  }

  it('after new prices are stored', async () => {
    mockProvider({ status: 'success', metals: { silver: 30.5, gold: 2600 }, currency: 'USD', unit: 'toz' });
    const { service, reload } = serviceWith(jest.fn().mockResolvedValue({}));
    await service.refresh();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('not when the provider fails or nothing could be stored', async () => {
    mockProvider({}, false);
    const failed = serviceWith(jest.fn());
    await failed.service.refresh();
    expect(failed.reload).not.toHaveBeenCalled();

    mockProvider({ status: 'success', metals: { silver: 30.5, gold: 2600 }, currency: 'USD', unit: 'toz' });
    const notStored = serviceWith(jest.fn().mockRejectedValue(new Error('db down')));
    await notStored.service.refresh();
    expect(notStored.reload).not.toHaveBeenCalled();
  });
});
