/**
 * Tests for: CollectionImportService.confirm with details
 * Contract source: plan.md § Interface Contract → API: POST /collection/import/confirm
 * Covers criteria: #23 (from prd.md); #6 (values travel as parameters, never built into SQL)
 *
 * CONTRACT_GAP: none.
 *
 * PrismaService is mocked: `$transaction(callback, options)` runs the callback with a `tx` double. The details are
 * written with ONE tx.$executeRaw tagged template; its first argument is the array of SQL text parts and the rest
 * are the parameters. No real DB.
 */

import { BadRequestException } from '@nestjs/common';
import type { ImportConfirmDetails, ImportConfirmSubmission } from '@coin-collector/shared';
import type { PrismaService } from '../prisma/prisma.service';
import { CollectionImportService } from './collection-import.service';

const ME = 'user-1';
const COIN_A = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
const COIN_B = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const COIN_C = '9b2d7c1e-4a3f-4b6a-8c2d-1e5f7a9b0c3d';

function setup(ids: string[] = [COIN_A, COIN_B, COIN_C]) {
  const calls: string[] = [];
  const rec =
    <T>(name: string, result: T) =>
    () => {
      calls.push(name);
      return Promise.resolve(result);
    };

  const tx = {
    $executeRaw: jest.fn(rec('raw', 1)),
    coin: {
      findMany: jest.fn(rec('coin.findMany', ids.map((id) => ({ id })))),
      count: jest.fn(rec('coin.count', 0)),
      createMany: jest.fn(rec('coin.createMany', { count: 0 })),
    },
    ownership: {
      findMany: jest.fn(rec('ownership.findMany', [])),
      createMany: jest.fn(rec('ownership.createMany', { count: ids.length })),
      updateMany: jest.fn(rec('ownership.updateMany', { count: 1 })),
    },
  };
  const prisma = {
    $transaction: jest.fn((cb: (client: typeof tx) => unknown) => Promise.resolve(cb(tx))),
    $executeRaw: jest.fn(),
    coin: { findMany: jest.fn().mockResolvedValue(ids.map((id) => ({ id }))), count: jest.fn(), createMany: jest.fn() },
    ownership: { findMany: jest.fn(), createMany: jest.fn().mockResolvedValue({ count: ids.length }), updateMany: jest.fn() },
  };
  const service = new CollectionImportService(prisma as unknown as PrismaService);
  return { service, prisma, tx, calls };
}

/** The JSON text passed to the single raw statement, plus its SQL text. */
function rawStatement(tx: ReturnType<typeof setup>['tx']) {
  const call = tx.$executeRaw.mock.calls.at(-1) as unknown as [readonly string[], ...unknown[]];
  const [parts, ...values] = call;
  return { sql: parts.join('?'), values };
}

function jsonParam(tx: ReturnType<typeof setup>['tx']): Array<Record<string, unknown>> {
  const { values } = rawStatement(tx);
  const json = values.find((v) => typeof v === 'string' && v.startsWith('['));
  return JSON.parse(json as string) as Array<Record<string, unknown>>;
}

const sub = (over: Partial<ImportConfirmSubmission> = {}): ImportConfirmSubmission => ({
  line: 2,
  country: 'France',
  denomination: '1 Franc',
  year: 1960,
  mintMark: '',
  variety: '',
  ...over,
});

describe('CollectionImportService.confirm with details: validation (before any query)', () => {
  const bad = async (
    details: ImportConfirmDetails[],
    coinIds: string[] = [COIN_A, COIN_B],
    submissions: ImportConfirmSubmission[] = [],
  ) => {
    const { service, prisma, tx } = setup();
    const promise = service.confirm(ME, coinIds, [], submissions, details);
    await expect(promise).rejects.toBeInstanceOf(BadRequestException);
    await expect(promise).rejects.toMatchObject({ message: 'IMPORT_INVALID_DETAILS' });
    expect(prisma.coin.findMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.ownership.createMany).not.toHaveBeenCalled();
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  };

  it('rejects a details coinId that is not in coinIds', async () => {
    await bad([{ coinId: COIN_C, quantity: 2 }]);
  });

  it('rejects the same coinId twice in details', async () => {
    await bad([
      { coinId: COIN_A, quantity: 2 },
      { coinId: COIN_A, note: 'x' },
    ]);
  });

  it('rejects a price without a currency', async () => {
    await bad([{ coinId: COIN_A, pricePaid: '5.00' }]);
  });

  it('rejects a currency without a price', async () => {
    await bad([{ coinId: COIN_A, currency: 'EUR' }]);
  });

  it('rejects a price without a currency, or the reverse, in a submission', async () => {
    await bad([], [], [sub({ pricePaid: '5.00' })]);
    await bad([], [], [sub({ currency: 'EUR' })]);
  });

  it('accepts the same coin in details once, and a price with its currency', async () => {
    const { service } = setup();
    await expect(
      service.confirm(ME, [COIN_A, COIN_B], [], [], [
        { coinId: COIN_A, pricePaid: '5.00', currency: 'EUR' },
        { coinId: COIN_B, quantity: 3 },
      ]),
    ).resolves.toBeDefined();
  });
});

describe('CollectionImportService.confirm with details: writing', () => {
  it('writes all details with ONE raw statement, in one transaction with a 20 s timeout', async () => {
    const { service, prisma, tx } = setup();

    await service.confirm(ME, [COIN_A, COIN_B, COIN_C], [], [], [
      { coinId: COIN_A, quantity: 3 },
      { coinId: COIN_B, pricePaid: '1450.00', currency: 'EUR' },
      { coinId: COIN_C, note: 'hello' },
    ]);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { timeout: 20_000 });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
    expect(prisma.ownership.createMany).not.toHaveBeenCalled();
    expect(tx.ownership.createMany).toHaveBeenCalledTimes(1);
  });

  it('writes the details after the ownership rows', async () => {
    const { service, calls } = setup();

    await service.confirm(ME, [COIN_A], [{ coinId: COIN_A, grade: 'VF' }], [], [{ coinId: COIN_A, quantity: 2 }]);

    expect(calls.indexOf('ownership.createMany')).toBeGreaterThanOrEqual(0);
    expect(calls.lastIndexOf('raw')).toBeGreaterThan(calls.indexOf('ownership.createMany'));
    expect(calls.lastIndexOf('raw')).toBeGreaterThan(calls.indexOf('ownership.updateMany'));
  });

  it('passes the values as one JSON parameter, never inside the SQL text', async () => {
    const { service, tx } = setup();
    const note = "it's \"quoted\"; DROP TABLE \"Ownership\";--";

    await service.confirm(ME, [COIN_A, COIN_B], [], [], [
      { coinId: COIN_A, quantity: 4, note },
      { coinId: COIN_B, pricePaid: '12.50', currency: 'GBP' },
    ]);

    const { sql, values } = rawStatement(tx);
    expect(sql).not.toContain('DROP TABLE');
    expect(sql).not.toContain('12.50');
    expect(sql).not.toContain(COIN_A);
    expect(values).toContain(ME);
    const rows = jsonParam(tx);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ coinId: COIN_A, quantity: 4, note });
    expect(rows[1]).toMatchObject({ coinId: COIN_B, pricePaid: '12.50', currency: 'GBP' });
  });

  it('is an UPDATE of Ownership from jsonb_to_recordset, scoped to the user, keeping stored values for absent ones', async () => {
    const { service, tx } = setup();

    await service.confirm(ME, [COIN_A], [], [], [{ coinId: COIN_A, quantity: 2 }]);

    const { sql } = rawStatement(tx);
    expect(sql).toMatch(/UPDATE\s+"Ownership"/i);
    expect(sql).toContain('jsonb_to_recordset');
    expect(sql).toMatch(/"userId"\s*=/);
    expect(sql).toMatch(/COALESCE\(v\."quantity",\s*o\."quantity"\)/);
    expect(sql).toMatch(/COALESCE\(v\."note",\s*o\."note"\)/);
    expect(sql).toMatch(/COALESCE\(v\."pricePaid",\s*o\."pricePaid"\)/);
    expect(sql).toMatch(/CASE WHEN v\."pricePaid" IS NULL THEN o\."currency" ELSE v\."currency" END/);
  });

  it('writes a different batch for different details', async () => {
    const first = setup();
    await first.service.confirm(ME, [COIN_A], [], [], [{ coinId: COIN_A, quantity: 2 }]);
    const second = setup();
    await second.service.confirm(ME, [COIN_B], [], [], [{ coinId: COIN_B, quantity: 9 }]);

    expect(jsonParam(first.tx)).not.toEqual(jsonParam(second.tx));
  });

  it('never writes the details to the coin table', async () => {
    const { service, tx } = setup();
    await service.confirm(ME, [COIN_A], [], [], [{ coinId: COIN_A, quantity: 2, note: 'n' }]);

    expect(tx.coin.createMany).not.toHaveBeenCalled();
    const { sql } = rawStatement(tx);
    expect(sql).not.toMatch(/UPDATE\s+"Coin"/i);
  });

  it('a transaction without details is not forced onto the long timeout path by details alone', async () => {
    const { service, tx } = setup();
    await service.confirm(ME, [COIN_A], [], [], []);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });
});

