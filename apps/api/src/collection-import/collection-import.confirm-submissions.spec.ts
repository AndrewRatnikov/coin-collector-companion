/**
 * Tests for: CollectionImportService.confirm with submissions
 * Contract source: runs/run_20261211_063437/plan.md § Interface Contract (CollectionImportService) and § Approach 5
 * Covers criteria: #10, #11, #12, #13, #14, #15 (from runs/run_20261211_063437/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * PrismaService is mocked: `$transaction(callback, options)` runs the callback with a `tx` double. Anything called
 * outside the transaction hits the outer mocks, which are asserted to be untouched. No real DB.
 */

import { BadRequestException, ConflictException } from '@nestjs/common';
import { MAX_PENDING_PER_USER, type ImportConfirmSubmission } from '@coin-collector/shared';
import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { CollectionImportService } from './collection-import.service';

const ME = 'user-1';
const OTHER = 'user-2';
const APPROVED_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
const SECOND_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const MY_PENDING_ID = '9b2d7c1e-4a3f-4b6a-8c2d-1e5f7a9b0c3d';

interface Existing {
  id: string;
  country: string;
  denomination: string;
  year: number;
  mintMark: string;
  variety: string;
  status: 'approved' | 'pending' | 'rejected';
  submittedByUserId: string | null;
}

const sub = (overrides: Partial<ImportConfirmSubmission> = {}): ImportConfirmSubmission => ({
  line: 2,
  country: 'France',
  denomination: '1 Franc',
  year: 1960,
  mintMark: '',
  variety: '',
  ...overrides,
});

const existingCoin = (overrides: Partial<Existing> = {}): Existing => ({
  id: APPROVED_ID,
  country: 'France',
  denomination: '1 Franc',
  year: 1960,
  mintMark: '',
  variety: '',
  status: 'approved',
  submittedByUserId: null,
  ...overrides,
});

// `calls` records the order of every database call made inside the transaction.
function setup(options: { ids?: string[]; existing?: Existing[]; pending?: number; owned?: string[] } = {}) {
  const calls: string[] = [];
  const record =
    (name: string, result: (args: unknown) => unknown) =>
    (...args: unknown[]) => {
      calls.push(name);
      return Promise.resolve(result(args[0]));
    };

  const tx = {
    $executeRaw: jest.fn(record('lock', () => 1)),
    coin: {
      findMany: jest.fn(
        record('coin.findMany', (args) => {
          const where = (args as { where: { id?: { in: string[] } } }).where;
          if (where.id) {
            return (options.ids ?? where.id.in).filter((id) => where.id?.in.includes(id)).map((id) => ({ id }));
          }
          return options.existing ?? [];
        }),
      ),
      count: jest.fn(record('coin.count', () => options.pending ?? 0)),
      createMany: jest.fn(record('coin.createMany', (args) => ({ count: (args as { data: unknown[] }).data.length }))),
    },
    ownership: {
      findMany: jest.fn(
        record('ownership.findMany', (args) => {
          const where = (args as { where: { coinId: { in: string[] } } }).where;
          return (options.owned ?? []).filter((id) => where.coinId.in.includes(id)).map((coinId) => ({ coinId }));
        }),
      ),
      createMany: jest.fn(record('ownership.createMany', () => ({ count: 0 }))),
      updateMany: jest.fn(record('ownership.updateMany', () => ({ count: 1 }))),
    },
  };

  const prisma = {
    $transaction: jest.fn((callback: (client: typeof tx) => unknown) => Promise.resolve(callback(tx))),
    coin: { findMany: jest.fn(), count: jest.fn(), createMany: jest.fn() },
    ownership: { findMany: jest.fn(), createMany: jest.fn(), updateMany: jest.fn() },
  };

  const service = new CollectionImportService(prisma as unknown as PrismaService);
  return { service, prisma, tx, calls };
}

function createdData(tx: ReturnType<typeof setup>['tx']): Array<Record<string, unknown>> {
  return (tx.coin.createMany.mock.calls[0][0] as { data: Array<Record<string, unknown>> }).data;
}

function ownedData(tx: ReturnType<typeof setup>['tx']): Array<{ userId: string; coinId: string }> {
  return (tx.ownership.createMany.mock.calls[0][0] as { data: Array<{ userId: string; coinId: string }> }).data;
}

describe('CollectionImportService.confirm with submissions', () => {
  it('runs everything in one transaction with a 20 s timeout, locking the user first', async () => {
    const { service, prisma, calls } = setup();

    await service.confirm(ME, [APPROVED_ID], [], [sub()]);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { timeout: 20_000 });
    expect(calls).toEqual([
      'lock',
      'coin.findMany',
      'coin.findMany',
      'coin.count',
      'coin.createMany',
      'ownership.findMany',
      'ownership.createMany',
    ]);
    expect(prisma.coin.findMany).not.toHaveBeenCalled();
    expect(prisma.coin.createMany).not.toHaveBeenCalled();
    expect(prisma.ownership.createMany).not.toHaveBeenCalled();
  });

  it('skips the id query when coinIds is empty', async () => {
    const { service, tx } = setup();

    await service.confirm(ME, [], [], [sub()]);

    expect(tx.coin.findMany).toHaveBeenCalledTimes(1);
    expect(tx.coin.findMany.mock.calls[0][0]).toMatchObject({
      where: {
        OR: [
          {
            country: { equals: 'France', mode: 'insensitive' },
            denomination: { equals: '1 Franc', mode: 'insensitive' },
            year: 1960,
            mintMark: '',
            variety: '',
          },
        ],
      },
    });
  });

  it('accepts only approved or own pending coinIds and rejects others before any write', async () => {
    const { service, tx } = setup({ ids: [APPROVED_ID] });

    await expect(service.confirm(ME, [APPROVED_ID, SECOND_ID], [], [sub()])).rejects.toThrow('IMPORT_UNKNOWN_COIN');

    expect(tx.coin.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: [APPROVED_ID, SECOND_ID] },
        OR: [{ status: 'approved' }, { status: 'pending', submittedByUserId: ME }],
      },
      select: { id: true },
    });
    expect(tx.coin.createMany).not.toHaveBeenCalled();
    expect(tx.ownership.createMany).not.toHaveBeenCalled();
  });

  it('creates a pending import coin from the identity facts only', async () => {
    const { service, tx } = setup();
    const polluted = {
      ...sub({ mintMark: 'A', variety: 'Proof', grade: 'VF' }),
      name: 'Title from the file',
      status: 'approved',
      material: 'gold',
    };

    const result = await service.confirm(ME, [], [], [polluted]);

    const [data] = createdData(tx);
    expect(data).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-/),
      country: 'France',
      denomination: '1 Franc',
      year: 1960,
      mintMark: 'A',
      variety: 'Proof',
      name: 'France 1 Franc',
      status: 'pending',
      submittedByUserId: ME,
      submittedAt: expect.any(Date),
      submissionSource: 'import',
    });
    expect(ownedData(tx)).toEqual([{ userId: ME, coinId: data.id }]);
    expect(tx.ownership.createMany).toHaveBeenCalledWith(expect.objectContaining({ skipDuplicates: true }));
    expect(tx.ownership.updateMany).toHaveBeenCalledWith({
      where: { userId: ME, coinId: { in: [data.id] } },
      data: { grade: 'VF' },
    });
    expect(result).toEqual({
      requested: 0,
      created: 0,
      alreadyOwned: 0,
      submitted: 1,
      ownedExisting: 0,
      skipped: [],
    });
    expect(JSON.stringify(result)).not.toContain(ME);
  });

  it('collapses duplicate keys to the lowest line, including its grade', async () => {
    const { service, tx } = setup();

    const result = await service.confirm(
      ME,
      [],
      [],
      [sub({ line: 8, country: 'FRANCE', grade: 'UNC' }), sub({ line: 3, grade: 'G' })],
    );

    expect(createdData(tx).map((d) => d.country)).toEqual(['France']);
    expect(tx.ownership.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.ownership.updateMany.mock.calls[0][0]).toMatchObject({ data: { grade: 'G' } });
    expect(result.submitted).toBe(1);
  });

  it('reuses approved and own pending coins and skips taken keys', async () => {
    const { service, tx } = setup({
      existing: [
        existingCoin({ id: APPROVED_ID, year: 1960 }),
        existingCoin({ id: MY_PENDING_ID, year: 1961, status: 'pending', submittedByUserId: ME }),
        existingCoin({ id: SECOND_ID, year: 1962, status: 'pending', submittedByUserId: OTHER }),
      ],
    });

    const result = await service.confirm(
      ME,
      [],
      [],
      [sub({ line: 2, year: 1960 }), sub({ line: 3, year: 1961 }), sub({ line: 4, year: 1962, grade: 'AU' })],
    );

    expect(tx.coin.createMany).not.toHaveBeenCalled();
    expect(ownedData(tx).map((d) => d.coinId)).toEqual([APPROVED_ID, MY_PENDING_ID]);
    expect(tx.ownership.updateMany).not.toHaveBeenCalled();
    expect(result).toEqual({
      requested: 0,
      created: 0,
      alreadyOwned: 0,
      submitted: 1,
      ownedExisting: 1,
      skipped: [{ line: 4, reason: 'already_submitted' }],
    });
    expect(JSON.stringify(result)).not.toContain(SECOND_ID);
  });

  it('counts each distinct coin once, a coin in both lists as a coinIds coin, and the grades entry wins', async () => {
    const { service, tx } = setup({
      existing: [
        existingCoin({ id: APPROVED_ID, year: 1960 }),
        existingCoin({ id: MY_PENDING_ID, year: 1961, status: 'pending', submittedByUserId: ME }),
      ],
      owned: [MY_PENDING_ID, SECOND_ID],
    });

    const result = await service.confirm(
      ME,
      [APPROVED_ID, SECOND_ID, APPROVED_ID],
      [{ coinId: APPROVED_ID, grade: 'XF' }],
      [sub({ line: 2, year: 1960, grade: 'G' }), sub({ line: 3, year: 1961 })],
    );

    expect(result).toEqual({
      requested: 2,
      created: 1,
      alreadyOwned: 2,
      submitted: 0,
      ownedExisting: 0,
      skipped: [],
    });
    expect(ownedData(tx).map((d) => d.coinId)).toEqual([APPROVED_ID, SECOND_ID, MY_PENDING_ID]);
    expect(tx.ownership.updateMany.mock.calls.map((c) => c[0])).toEqual([
      { where: { userId: ME, coinId: { in: [APPROVED_ID] } }, data: { grade: 'XF' } },
    ]);
  });

  describe('pending cap', () => {
    const two = [sub({ line: 2, year: 1960 }), sub({ line: 3, year: 1961 })];

    it('counts the caller pending coins and allows reaching exactly the cap', async () => {
      const { service, tx } = setup({ pending: MAX_PENDING_PER_USER - 2 });

      const result = await service.confirm(ME, [], [], two);

      expect(tx.coin.count).toHaveBeenCalledWith({ where: { submittedByUserId: ME, status: 'pending' } });
      expect(result.submitted).toBe(2);
    });

    it('rejects one past the cap with IMPORT_TOO_MANY_PENDING before any write', async () => {
      const { service, tx } = setup({ pending: MAX_PENDING_PER_USER - 1 });

      const attempt = service.confirm(ME, [APPROVED_ID], [], two);

      await expect(attempt).rejects.toThrow(BadRequestException);
      await expect(attempt).rejects.toThrow('IMPORT_TOO_MANY_PENDING');
      expect(tx.coin.createMany).not.toHaveBeenCalled();
      expect(tx.ownership.createMany).not.toHaveBeenCalled();
      expect(tx.ownership.updateMany).not.toHaveBeenCalled();
    });

    it('does not count reused or skipped submissions', async () => {
      const { service } = setup({
        pending: MAX_PENDING_PER_USER,
        existing: [
          existingCoin({ year: 1960 }),
          existingCoin({ id: SECOND_ID, year: 1961, status: 'rejected', submittedByUserId: ME }),
        ],
      });

      const result = await service.confirm(ME, [], [], two);

      expect(result.ownedExisting).toBe(1);
      expect(result.skipped).toEqual([{ line: 3, reason: 'already_submitted' }]);
    });
  });

  it('turns a natural-key conflict into 409 without retrying', async () => {
    const { service, tx, prisma } = setup();
    tx.coin.createMany.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'x' }),
    );

    const attempt = service.confirm(ME, [], [], [sub()]);

    await expect(attempt).rejects.toThrow(ConflictException);
    await expect(attempt).rejects.toThrow('A coin with this natural key already exists');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.ownership.createMany).not.toHaveBeenCalled();
  });

  it('lets other errors through unchanged', async () => {
    const { service, tx } = setup();
    tx.ownership.createMany.mockRejectedValue(new Error('connection lost'));

    await expect(service.confirm(ME, [], [], [sub()])).rejects.toThrow('connection lost');
  });
});
