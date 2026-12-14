/**
 * Tests for: CollectionService
 * Contract source: runs/run_20260720_142942/plan.md § Interface Contract (Service: CollectionService)
 * Extended by: runs/run_20261017_210503/plan.md § Interface Contract (API: PATCH /collection)
 *              runs/run_20261102_194108/plan.md § Interface Contract (API: PATCH /collection/:coinId)
 *              runs/run_20261111_062918/plan.md § Interface Contract (Service: CollectionService.findAll)
 *              runs/run_20261212_220243/plan.md § Interface Contract (API: PATCH /collection/:coinId)
 * Covers criteria: #3, #4, #5, #6, #8 (run_20260720_142942); #10 (run_20261017_210503);
 *                  #5, #6, #7, #9 (run_20261102_194108); #1, #2 (run_20261111_062918);
 *                  #1, #3, #4, #5, #16 (run_20261212_220243)
 *
 * run_20261212_220243: setOwnership now takes a `changes` object (OwnershipPatch) as its fourth
 * argument instead of a grade; the response carries quantity, pricePaid, currency and note; removal runs
 * in a $transaction([findMany, deleteMany]) and returns the deleted values; GET maps the price to a string.
 * The old grade tests are kept, with the grade passed inside `changes`.
 *
 * CONTRACT_GAP: none.
 *
 * PrismaService is mocked entirely (ownership.upsert, ownership.findUnique, ownership.deleteMany,
 * ownership.findMany, ownership.createMany, coin.count, $transaction) — no real DB or network call.
 * The P2003 branch is exercised by throwing a real Prisma.PrismaClientKnownRequestError instance.
 */

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '../generated/prisma/client';
import { CATALOG_COIN_SELECT } from '../catalog/catalog.service';
import { CollectionService } from './collection.service';
import { PrismaService } from '../prisma/prisma.service';
import { FindCollectionQueryDto } from './dto/find-collection-query.dto';

function makeQuery(overrides: Partial<FindCollectionQueryDto> = {}): FindCollectionQueryDto {
  return Object.assign(new FindCollectionQueryDto(), overrides);
}

function makeP2003Error(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Foreign key constraint failed', {
    code: 'P2003',
    clientVersion: '6.19.3',
  });
}

describe('CollectionService', () => {
  let service: CollectionService;
  let mockPrismaService: {
    ownership: {
      upsert: jest.Mock;
      findUnique: jest.Mock;
      deleteMany: jest.Mock;
      findMany: jest.Mock;
      createMany: jest.Mock;
    };
    coin: {
      count: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const userId = 'user-1';
  const coinId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
  const coinIdB = '9b2e4f1c-8d3a-4c5b-a6e7-1f2d3c4b5a69';
  const coinIdC = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const ownedAt = new Date('2026-01-01T00:00:00.000Z');

  function upsertRow(over: Record<string, unknown> = {}) {
    return {
      userId,
      coinId,
      ownedAt,
      grade: null,
      quantity: 1,
      pricePaid: null,
      currency: null,
      note: null,
      ...over,
    };
  }

  beforeEach(async () => {
    mockPrismaService = {
      ownership: {
        upsert: jest.fn(),
        findUnique: jest.fn().mockResolvedValue(null),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        findMany: jest.fn().mockResolvedValue([]),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      coin: {
        count: jest.fn().mockResolvedValue(0),
      },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [CollectionService, { provide: PrismaService, useValue: mockPrismaService }],
    }).compile();

    service = module.get(CollectionService);
  });

  describe('setOwnership — owned: true (criterion #3)', () => {
    it('upserts with the composite key, create, and an empty update object', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow());

      await service.setOwnership(userId, coinId, true);

      expect(mockPrismaService.ownership.upsert).toHaveBeenCalledWith({
        where: { userId_coinId: { userId, coinId } },
        create: { userId, coinId },
        update: {},
      });
      expect(mockPrismaService.ownership.deleteMany).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.findUnique).not.toHaveBeenCalled();
    });

    it('an empty changes object is the same call as no changes', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow());

      await service.setOwnership(userId, coinId, true, {});

      expect(mockPrismaService.ownership.upsert).toHaveBeenCalledWith({
        where: { userId_coinId: { userId, coinId } },
        create: { userId, coinId },
        update: {},
      });
    });

    it('returns the values from the upsert result, with the price as a 2-decimal string', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue(
        upsertRow({
          grade: 'VF',
          quantity: 3,
          pricePaid: new Prisma.Decimal('1450'),
          currency: 'EUR',
          note: 'fair',
        }),
      );

      const result = await service.setOwnership(userId, coinId, true);

      expect(result).toEqual({
        coinId,
        owned: true,
        ownedAt,
        grade: 'VF',
        quantity: 3,
        pricePaid: '1450.00',
        currency: 'EUR',
        note: 'fair',
      });
    });

    it('returns a price of zero as "0.00", not null', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue(
        upsertRow({ pricePaid: new Prisma.Decimal('0'), currency: 'USD' }),
      );

      const result = await service.setOwnership(userId, coinId, true);

      expect(result).toMatchObject({ pricePaid: '0.00', currency: 'USD' });
    });

    it('returns the defaults when the row lacks the new columns (mocked rows)', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue({ userId, coinId, ownedAt, grade: null });

      const result = await service.setOwnership(userId, coinId, true);

      expect(result).toEqual({
        coinId,
        owned: true,
        ownedAt,
        grade: null,
        quantity: 1,
        pricePaid: null,
        currency: null,
        note: null,
      });
    });

    it('re-upserting an already-owned coin preserves the original ownedAt (no error, same timestamp both times)', async () => {
      const originalOwnedAt = new Date('2025-06-01T00:00:00.000Z');
      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow({ ownedAt: originalOwnedAt }));

      const first = await service.setOwnership(userId, coinId, true);
      const second = await service.setOwnership(userId, coinId, true);

      expect(first.ownedAt).toEqual(originalOwnedAt);
      expect(second.ownedAt).toEqual(originalOwnedAt);
      expect(mockPrismaService.ownership.upsert).toHaveBeenCalledTimes(2);
    });

    it('maps a P2003 (foreign key violation) error to NotFoundException, not a raw 500', async () => {
      mockPrismaService.ownership.upsert.mockRejectedValue(makeP2003Error());

      await expect(service.setOwnership(userId, coinId, true)).rejects.toThrow(NotFoundException);
    });

    it('rethrows any other error unchanged (not swallowed as a 404)', async () => {
      mockPrismaService.ownership.upsert.mockRejectedValue(new Error('unexpected failure'));

      await expect(service.setOwnership(userId, coinId, true)).rejects.toThrow('unexpected failure');
    });
  });

  describe('setOwnership — grade on owned: true (criteria #5, #6 from run_20261102_194108)', () => {
    it('treats an explicit undefined grade like an absent one: create { userId, coinId }, update {}', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow({ grade: 'XF' }));

      await service.setOwnership(userId, coinId, true, { grade: undefined });

      const arg = mockPrismaService.ownership.upsert.mock.calls[0][0];
      expect(arg.create).toEqual({ userId, coinId });
      expect(arg.create).not.toHaveProperty('grade');
      expect(arg.update).toEqual({});
    });

    it('a grade sets it on create and on update', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow({ grade: 'VF' }));

      await service.setOwnership(userId, coinId, true, { grade: 'VF' });

      expect(mockPrismaService.ownership.upsert).toHaveBeenCalledWith({
        where: { userId_coinId: { userId, coinId } },
        create: { userId, coinId, grade: 'VF' },
        update: { grade: 'VF' },
      });
    });

    it('a different grade writes that grade (the value is not hard-coded)', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow({ grade: 'UNC' }));

      await service.setOwnership(userId, coinId, true, { grade: 'UNC' });

      const arg = mockPrismaService.ownership.upsert.mock.calls[0][0];
      expect(arg.create).toEqual({ userId, coinId, grade: 'UNC' });
      expect(arg.update).toEqual({ grade: 'UNC' });
    });

    it('grade: null clears the stored grade on update', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow());

      await service.setOwnership(userId, coinId, true, { grade: null });

      const arg = mockPrismaService.ownership.upsert.mock.calls[0][0];
      expect(arg.update).toEqual({ grade: null });
      expect(arg.create).toEqual({ userId, coinId, grade: null });
    });

    it('returns the grade from the upsert row', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow({ grade: 'VF' }));
      const withGrade = await service.setOwnership(userId, coinId, true, { grade: 'VF' });

      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow({ grade: null }));
      const cleared = await service.setOwnership(userId, coinId, true, { grade: null });

      expect(withGrade).toMatchObject({ coinId, owned: true, ownedAt, grade: 'VF' });
      expect(cleared).toMatchObject({ coinId, owned: true, ownedAt, grade: null });
    });

    it('re-marking owned without a grade returns the kept grade from the existing row', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow({ grade: 'XF' }));

      const result = await service.setOwnership(userId, coinId, true);

      expect(result.grade).toBe('XF');
      expect(mockPrismaService.ownership.upsert.mock.calls[0][0].update).toEqual({});
    });

    it('returns grade null when the upsert row has no grade value (undefined from a bare row)', async () => {
      mockPrismaService.ownership.upsert.mockResolvedValue({ userId, coinId, ownedAt });

      const result = await service.setOwnership(userId, coinId, true);

      expect(result.grade).toBeNull();
    });
  });

  describe('setOwnership — quantity and note on owned: true (criteria #3, #4)', () => {
    beforeEach(() => {
      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow());
    });

    it('writes a quantity on create and update, with no read', async () => {
      await service.setOwnership(userId, coinId, true, { quantity: 4 });

      const arg = mockPrismaService.ownership.upsert.mock.calls[0][0];
      expect(arg.create).toEqual({ userId, coinId, quantity: 4 });
      expect(arg.update).toEqual({ quantity: 4 });
      expect(mockPrismaService.ownership.findUnique).not.toHaveBeenCalled();
    });

    it('writes a different quantity when given a different one', async () => {
      await service.setOwnership(userId, coinId, true, { quantity: 9999 });

      expect(mockPrismaService.ownership.upsert.mock.calls[0][0].update).toEqual({ quantity: 9999 });
    });

    it('writes a note', async () => {
      await service.setOwnership(userId, coinId, true, { note: 'first line\nsecond' });

      const arg = mockPrismaService.ownership.upsert.mock.calls[0][0];
      expect(arg.update).toEqual({ note: 'first line\nsecond' });
      expect(arg.create).toEqual({ userId, coinId, note: 'first line\nsecond' });
    });

    it('writes note: null to clear and an empty note as null', async () => {
      await service.setOwnership(userId, coinId, true, { note: null });
      await service.setOwnership(userId, coinId, true, { note: '' });

      expect(mockPrismaService.ownership.upsert.mock.calls[0][0].update).toEqual({ note: null });
      expect(mockPrismaService.ownership.upsert.mock.calls[1][0].update).toEqual({ note: null });
    });

    it('writes grade, quantity and note together and only those keys', async () => {
      await service.setOwnership(userId, coinId, true, { grade: 'F', quantity: 2, note: 'x' });

      expect(mockPrismaService.ownership.upsert.mock.calls[0][0].update).toEqual({
        grade: 'F',
        quantity: 2,
        note: 'x',
      });
    });
  });

  describe('setOwnership — price and currency rules (criterion #3)', () => {
    beforeEach(() => {
      mockPrismaService.ownership.upsert.mockResolvedValue(upsertRow());
    });

    const stored = (pricePaid: string | null, currency: string | null) =>
      mockPrismaService.ownership.findUnique.mockResolvedValue({
        pricePaid: pricePaid === null ? null : new Prisma.Decimal(pricePaid),
        currency,
      });

    it('price + currency: writes both together with no read', async () => {
      await service.setOwnership(userId, coinId, true, { pricePaid: '1450.00', currency: 'EUR' });

      expect(mockPrismaService.ownership.findUnique).not.toHaveBeenCalled();
      const arg = mockPrismaService.ownership.upsert.mock.calls[0][0];
      expect(String(arg.update.pricePaid)).toBe('1450');
      expect(arg.update.currency).toBe('EUR');
      expect(String(arg.create.pricePaid)).toBe('1450');
      expect(arg.create.currency).toBe('EUR');
    });

    it('a price of zero is a price', async () => {
      await service.setOwnership(userId, coinId, true, { pricePaid: '0.00', currency: 'USD' });

      const arg = mockPrismaService.ownership.upsert.mock.calls[0][0];
      expect(arg.update.pricePaid).not.toBeNull();
      expect(Number(arg.update.pricePaid)).toBe(0);
      expect(arg.update.currency).toBe('USD');
    });

    it('price without currency: reads the stored row and keeps its currency', async () => {
      stored('10.00', 'GBP');

      await service.setOwnership(userId, coinId, true, { pricePaid: '20.00' });

      expect(mockPrismaService.ownership.findUnique).toHaveBeenCalledWith({
        where: { userId_coinId: { userId, coinId } },
        select: { pricePaid: true, currency: true },
      });
      const arg = mockPrismaService.ownership.upsert.mock.calls[0][0];
      expect(String(arg.update.pricePaid)).toBe('20');
      expect(arg.update.currency).toBe('GBP');
    });

    it('price without currency and no stored currency: 400, nothing written', async () => {
      stored(null, null);
      await expect(service.setOwnership(userId, coinId, true, { pricePaid: '20.00' })).rejects.toThrow(
        BadRequestException,
      );

      mockPrismaService.ownership.findUnique.mockResolvedValue(null);
      await expect(service.setOwnership(userId, coinId, true, { pricePaid: '20.00' })).rejects.toThrow(
        BadRequestException,
      );
      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
    });

    it('currency without price: replaces the currency when a price is stored', async () => {
      stored('10.00', 'GBP');

      await service.setOwnership(userId, coinId, true, { currency: 'CHF' });

      expect(mockPrismaService.ownership.findUnique).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.ownership.upsert.mock.calls[0][0].update.currency).toBe('CHF');
    });

    it('currency without price and none stored: 400', async () => {
      stored(null, null);

      await expect(service.setOwnership(userId, coinId, true, { currency: 'CHF' })).rejects.toThrow(
        BadRequestException,
      );
      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
    });

    it('currency without a row at all: 400', async () => {
      mockPrismaService.ownership.findUnique.mockResolvedValue(null);

      await expect(service.setOwnership(userId, coinId, true, { currency: 'CHF' })).rejects.toThrow(
        BadRequestException,
      );
      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
    });

    it('currency: null with a stored price: 400', async () => {
      stored('10.00', 'GBP');

      await expect(service.setOwnership(userId, coinId, true, { currency: null })).rejects.toThrow(
        BadRequestException,
      );
      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
    });

    it('currency: null with no stored price: succeeds and sets no price', async () => {
      stored(null, null);

      await service.setOwnership(userId, coinId, true, { currency: null });

      expect(mockPrismaService.ownership.upsert).toHaveBeenCalledTimes(1);
      const arg = mockPrismaService.ownership.upsert.mock.calls[0][0];
      expect(arg.update.pricePaid ?? null).toBeNull();
      expect(arg.update.currency ?? null).toBeNull();
    });

    it('price + currency: null is a 400', async () => {
      await expect(
        service.setOwnership(userId, coinId, true, { pricePaid: '5.00', currency: null }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
    });

    it('price: null clears both price and currency with no read', async () => {
      await service.setOwnership(userId, coinId, true, { pricePaid: null });
      await service.setOwnership(userId, coinId, true, { pricePaid: null, currency: null });

      expect(mockPrismaService.ownership.findUnique).not.toHaveBeenCalled();
      for (const call of mockPrismaService.ownership.upsert.mock.calls) {
        expect(call[0].update).toEqual({ pricePaid: null, currency: null });
        expect(call[0].create).toEqual({ userId, coinId, pricePaid: null, currency: null });
      }
    });

    it('price: null with a currency code is a 400', async () => {
      await expect(
        service.setOwnership(userId, coinId, true, { pricePaid: null, currency: 'EUR' }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
    });
  });

  describe('setOwnership — owned: false (criterion #4, #16)', () => {
    it('runs findMany and deleteMany in one $transaction, scoped to userId and coinId, never upsert', async () => {
      await service.setOwnership(userId, coinId, false);

      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.ownership.deleteMany).toHaveBeenCalledWith({ where: { userId, coinId } });
      const findArg = mockPrismaService.ownership.findMany.mock.calls[0][0];
      expect(findArg.where).toEqual({ userId, coinId });
      expect(findArg.select).toMatchObject({
        coinId: true,
        grade: true,
        quantity: true,
        pricePaid: true,
        currency: true,
        note: true,
      });
      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
    });

    it('returns removed: null when no row existed', async () => {
      const result = await service.setOwnership(userId, coinId, false);

      expect(result).toEqual({ coinId, owned: false, ownedAt: null, grade: null, removed: null });
    });

    it('returns the deleted values, without coinId, with the price as a string', async () => {
      mockPrismaService.ownership.findMany.mockResolvedValue([
        {
          coinId,
          grade: 'VF',
          quantity: 5,
          pricePaid: new Prisma.Decimal('12.5'),
          currency: 'GBP',
          note: 'gift',
        },
      ]);

      const result = await service.setOwnership(userId, coinId, false);

      expect(result).toEqual({
        coinId,
        owned: false,
        ownedAt: null,
        grade: null,
        removed: { grade: 'VF', quantity: 5, pricePaid: '12.50', currency: 'GBP', note: 'gift' },
      });
      expect(result.removed).not.toHaveProperty('coinId');
    });

    it('does not throw when the coin was never owned', async () => {
      await expect(service.setOwnership(userId, coinId, false)).resolves.toMatchObject({
        coinId,
        owned: false,
        ownedAt: null,
        grade: null,
      });
    });

    it('ignores changes: only the transaction runs and no price rule is checked', async () => {
      const result = await service.setOwnership(userId, coinId, false, {
        grade: 'VF',
        currency: 'EUR',
        pricePaid: null,
      });

      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
      expect(mockPrismaService.ownership.findUnique).not.toHaveBeenCalled();
      expect(result).toMatchObject({ coinId, owned: false, ownedAt: null, grade: null });
    });
  });

  describe('setOwnershipBulk — owned: true (criterion #10)', () => {
    it('checks the coins exist, then createMany with skipDuplicates scoped to the user', async () => {
      mockPrismaService.coin.count.mockResolvedValue(2);

      await service.setOwnershipBulk(userId, [coinId, coinIdB], true);

      expect(mockPrismaService.coin.count).toHaveBeenCalledWith({
        where: { id: { in: [coinId, coinIdB] } },
      });
      expect(mockPrismaService.ownership.createMany).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.ownership.createMany).toHaveBeenCalledWith({
        data: [
          { userId, coinId },
          { userId, coinId: coinIdB },
        ],
        skipDuplicates: true,
      });
      expect(mockPrismaService.ownership.deleteMany).not.toHaveBeenCalled();
    });

    it('never writes a grade or any detail and never upserts, so existing values survive', async () => {
      mockPrismaService.coin.count.mockResolvedValue(2);

      await service.setOwnershipBulk(userId, [coinId, coinIdB], true);

      const arg = mockPrismaService.ownership.createMany.mock.calls[0][0] as {
        data: Record<string, unknown>[];
      };
      for (const row of arg.data) {
        expect(Object.keys(row).sort()).toEqual(['coinId', 'userId']);
        expect(row).not.toHaveProperty('grade');
      }
      expect(mockPrismaService.ownership.upsert).not.toHaveBeenCalled();
    });

    it('returns { coinIds, owned: true } with no removed key', async () => {
      mockPrismaService.coin.count.mockResolvedValue(2);

      const result = await service.setOwnershipBulk(userId, [coinId, coinIdB], true);

      expect(result).toEqual({ coinIds: [coinId, coinIdB], owned: true });
      expect(result).not.toHaveProperty('removed');
    });

    it('de-duplicates ids keeping first-seen order, for the count check, the insert and the result', async () => {
      mockPrismaService.coin.count.mockResolvedValue(3);

      const result = await service.setOwnershipBulk(userId, [coinIdB, coinId, coinIdB, coinIdC, coinId], true);

      expect(mockPrismaService.coin.count).toHaveBeenCalledWith({
        where: { id: { in: [coinIdB, coinId, coinIdC] } },
      });
      expect(mockPrismaService.ownership.createMany).toHaveBeenCalledWith({
        data: [
          { userId, coinId: coinIdB },
          { userId, coinId },
          { userId, coinId: coinIdC },
        ],
        skipDuplicates: true,
      });
      expect(result.coinIds).toEqual([coinIdB, coinId, coinIdC]);
    });

    it('throws NotFoundException and writes nothing when a coin does not exist', async () => {
      mockPrismaService.coin.count.mockResolvedValue(1);

      await expect(service.setOwnershipBulk(userId, [coinId, coinIdB], true)).rejects.toThrow(NotFoundException);
      expect(mockPrismaService.ownership.createMany).not.toHaveBeenCalled();
    });

    it('does not 404 when duplicates in the input would exceed the count but every distinct coin exists', async () => {
      mockPrismaService.coin.count.mockResolvedValue(1);

      await expect(service.setOwnershipBulk(userId, [coinId, coinId], true)).resolves.toEqual({
        coinIds: [coinId],
        owned: true,
      });
    });

    it('maps a P2003 from the insert to NotFoundException', async () => {
      mockPrismaService.coin.count.mockResolvedValue(1);
      mockPrismaService.ownership.createMany.mockRejectedValue(makeP2003Error());

      await expect(service.setOwnershipBulk(userId, [coinId], true)).rejects.toThrow(NotFoundException);
    });

    it('rethrows any other insert error unchanged', async () => {
      mockPrismaService.coin.count.mockResolvedValue(1);
      mockPrismaService.ownership.createMany.mockRejectedValue(new Error('db down'));

      await expect(service.setOwnershipBulk(userId, [coinId], true)).rejects.toThrow('db down');
    });

    it('is idempotent: owning already-owned coins (createMany count 0) still succeeds', async () => {
      mockPrismaService.coin.count.mockResolvedValue(1);
      mockPrismaService.ownership.createMany.mockResolvedValue({ count: 0 });

      await expect(service.setOwnershipBulk(userId, [coinId], true)).resolves.toEqual({
        coinIds: [coinId],
        owned: true,
      });
    });
  });

  describe('setOwnershipBulk — owned: false (criterion #10, #16)', () => {
    it('reads and deletes in one transaction scoped to the user and the ids, never createMany or a coin lookup', async () => {
      await service.setOwnershipBulk(userId, [coinId, coinIdB], false);

      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.ownership.deleteMany).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.ownership.deleteMany).toHaveBeenCalledWith({
        where: { userId, coinId: { in: [coinId, coinIdB] } },
      });
      expect(mockPrismaService.ownership.findMany.mock.calls[0][0].where).toEqual({
        userId,
        coinId: { in: [coinId, coinIdB] },
      });
      expect(mockPrismaService.ownership.createMany).not.toHaveBeenCalled();
      expect(mockPrismaService.coin.count).not.toHaveBeenCalled();
    });

    it('returns { coinIds, owned: false, removed } with de-duplicated ids', async () => {
      const result = await service.setOwnershipBulk(userId, [coinIdB, coinId, coinIdB], false);

      expect(result).toEqual({ coinIds: [coinIdB, coinId], owned: false, removed: [] });
      expect(mockPrismaService.ownership.deleteMany).toHaveBeenCalledWith({
        where: { userId, coinId: { in: [coinIdB, coinId] } },
      });
    });

    it('returns the deleted values of each removed coin, with coinId', async () => {
      mockPrismaService.ownership.findMany.mockResolvedValue([
        { coinId, grade: 'F', quantity: 2, pricePaid: new Prisma.Decimal('3'), currency: 'USD', note: null },
        { coinId: coinIdB, grade: null, quantity: 1, pricePaid: null, currency: null, note: 'n' },
      ]);

      const result = await service.setOwnershipBulk(userId, [coinId, coinIdB, coinIdC], false);

      expect(result.removed).toEqual([
        { coinId, grade: 'F', quantity: 2, pricePaid: '3.00', currency: 'USD', note: null },
        { coinId: coinIdB, grade: null, quantity: 1, pricePaid: null, currency: null, note: 'n' },
      ]);
    });

    it('is idempotent: un-owning coins that were never owned does not throw', async () => {
      await expect(service.setOwnershipBulk(userId, [coinId], false)).resolves.toEqual({
        coinIds: [coinId],
        owned: false,
        removed: [],
      });
    });
  });

  describe('findAll — no filters (criterion #7)', () => {
    it('scopes the query to userId with an empty coin filter and selects the details', async () => {
      await service.findAll(userId, makeQuery());

      const call = mockPrismaService.ownership.findMany.mock.calls[0][0];
      expect(call.where.userId).toBe(userId);
      expect(call.where.coin).toEqual({});
      expect(call.include).toBeUndefined();
      expect(call.select.coin).toEqual({ select: CATALOG_COIN_SELECT });
      expect(call.select.userId).toBe(true);
      expect(call.select.coinId).toBe(true);
      expect(call.select.ownedAt).toBe(true);
      expect(call.select.grade).toBe(true);
      expect(call.select.quantity).toBe(true);
      expect(call.select.pricePaid).toBe(true);
      expect(call.select.currency).toBe(true);
      expect(call.select.note).toBe(true);
    });

    it('never returns submittedByUserId on an item coin (criterion #2 from run_20261111_062918)', async () => {
      const coinRow: Record<string, unknown> = {
        id: coinId,
        country: 'USA',
        year: 1943,
        name: 'Lincoln Cent',
        submittedByUserId: 'submitter-1',
      };
      const ownershipRow: Record<string, unknown> = {
        userId,
        coinId,
        ownedAt: new Date('2026-01-01T00:00:00.000Z'),
        grade: 'VF',
      };
      mockPrismaService.ownership.findMany.mockImplementation(
        async (args: { select?: { coin?: { select?: Record<string, unknown> } } }) => {
          const coinSelect = args.select?.coin?.select;
          const coin = coinSelect
            ? Object.fromEntries(Object.entries(coinRow).filter(([key]) => key in coinSelect))
            : coinRow;
          return [{ ...ownershipRow, coin }];
        },
      );

      const result = await service.findAll(userId, makeQuery());

      expect(result).toHaveLength(1);
      for (const item of result) {
        expect(item.coin).not.toHaveProperty('submittedByUserId');
      }
      expect(result[0].coin.country).toBe('USA');
      expect(result[0].grade).toBe('VF');
    });

    it('returns the grade of each row (criterion #9 from run_20261102_194108)', async () => {
      const rows = [
        {
          coinId,
          coin: { id: coinId, country: 'USA', year: 1943 },
          ownedAt: new Date('2026-01-01T00:00:00.000Z'),
          grade: 'VF',
        },
        {
          coinId: coinIdB,
          coin: { id: coinIdB, country: 'USA', year: 1944 },
          ownedAt: new Date('2026-01-02T00:00:00.000Z'),
          grade: null,
        },
      ];
      mockPrismaService.ownership.findMany.mockResolvedValue(rows);

      const result = await service.findAll(userId, makeQuery());

      expect(result.map((r) => r.grade)).toEqual(['VF', null]);
    });

    it('maps the price of each row to a 2-decimal string and keeps the other details (criterion #5)', async () => {
      mockPrismaService.ownership.findMany.mockResolvedValue([
        {
          coinId,
          coin: { id: coinId },
          ownedAt,
          grade: null,
          quantity: 3,
          pricePaid: new Prisma.Decimal('1450'),
          currency: 'EUR',
          note: 'a',
        },
        {
          coinId: coinIdB,
          coin: { id: coinIdB },
          ownedAt,
          grade: null,
          quantity: 1,
          pricePaid: new Prisma.Decimal('0'),
          currency: 'USD',
          note: null,
        },
        {
          coinId: coinIdC,
          coin: { id: coinIdC },
          ownedAt,
          grade: null,
          quantity: 1,
          pricePaid: null,
          currency: null,
          note: null,
        },
      ]);

      const result = await service.findAll(userId, makeQuery());

      expect(result.map((r) => r.pricePaid)).toEqual(['1450.00', '0.00', null]);
      expect(result.map((r) => r.quantity)).toEqual([3, 1, 1]);
      expect(result.map((r) => r.currency)).toEqual(['EUR', 'USD', null]);
      expect(result.map((r) => r.note)).toEqual(['a', null, null]);
    });
  });

  describe('findAll — country/year filters (criterion #8)', () => {
    it('adds country to the coin relation filter when provided', async () => {
      await service.findAll(userId, makeQuery({ country: 'USA' }));

      const call = mockPrismaService.ownership.findMany.mock.calls[0][0];
      expect(call.where.coin.country).toBe('USA');
      expect(call.where.coin.year).toBeUndefined();
    });

    it('adds year to the coin relation filter when provided', async () => {
      await service.findAll(userId, makeQuery({ year: 1943 }));

      const call = mockPrismaService.ownership.findMany.mock.calls[0][0];
      expect(call.where.coin.year).toBe(1943);
      expect(call.where.coin.country).toBeUndefined();
    });

    it('combines both filters when both are provided', async () => {
      await service.findAll(userId, makeQuery({ country: 'USA', year: 1943 }));

      const call = mockPrismaService.ownership.findMany.mock.calls[0][0];
      expect(call.where.coin).toEqual({ country: 'USA', year: 1943 });
    });

    it('only returns rows matching the filter (simulated at the mock boundary — the real filtering happens in Postgres)', async () => {
      const matching = [
        {
          coinId,
          coin: { id: coinId, country: 'USA', year: 1943 },
          ownedAt: new Date(),
          grade: null,
        },
      ];
      mockPrismaService.ownership.findMany.mockResolvedValue(matching);

      const result = await service.findAll(userId, makeQuery({ country: 'USA', year: 1943 }));

      expect(result).toHaveLength(1);
      expect(result.every((r) => r.coin.country === 'USA' && r.coin.year === 1943)).toBe(true);
    });
  });
});
