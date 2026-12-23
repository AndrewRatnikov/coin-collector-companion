/**
 * Tests for: CreateCollectionAdditionDto, CollectionAdditionItemDto, UndoCollectionAdditionDto
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract (API: POST /collection/additions)
 * Covers criteria: #19, #20, #32
 *
 * CONTRACT_GAP: none.
 */

import { randomUUID } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateCollectionAdditionDto } from './create-collection-addition.dto';
import { UndoCollectionAdditionDto } from './undo-collection-addition.dto';

const COIN_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

function body(over: Record<string, unknown> = {}) {
  return { id: randomUUID(), items: [{ coinId: COIN_ID, copies: 1 }], ...over };
}

async function errorsFor(value: Record<string, unknown>) {
  const errors = await validate(plainToInstance(CreateCollectionAdditionDto, value));
  return errors.map((e) => e.property);
}

function items(count: number) {
  return Array.from({ length: count }, () => ({ coinId: randomUUID(), copies: 1 }));
}

describe('CreateCollectionAdditionDto', () => {
  it('accepts a v4 id with one item', async () => {
    expect(await errorsFor(body())).toEqual([]);
  });

  it('accepts 9999 copies and 1000 different coins', async () => {
    expect(await errorsFor(body({ items: [{ coinId: COIN_ID, copies: 9999 }] }))).toEqual([]);
    expect(await errorsFor(body({ items: items(1000) }))).toEqual([]);
  });

  it.each([undefined, 'nope', 'a8098c1a-f86e-11da-bd1a-00112444be1e'])('rejects the id %s', async (id) => {
    expect(await errorsFor(body({ id }))).toContain('id');
  });

  it('rejects no items, more than 1000 items and a missing list', async () => {
    expect(await errorsFor(body({ items: [] }))).toContain('items');
    expect(await errorsFor(body({ items: items(1001) }))).toContain('items');
    expect(await errorsFor(body({ items: undefined }))).toContain('items');
  });

  it('rejects the same coin twice', async () => {
    const twice = [
      { coinId: COIN_ID, copies: 1 },
      { coinId: COIN_ID, copies: 2 },
    ];
    expect(await errorsFor(body({ items: twice }))).toContain('items');
  });

  it.each([0, -1, 10000, 1.5, '2', undefined])('rejects copies %s', async (copies) => {
    expect(await errorsFor(body({ items: [{ coinId: COIN_ID, copies }] }))).toContain('items');
  });

  it('rejects a coinId that is not a UUID', async () => {
    expect(await errorsFor(body({ items: [{ coinId: 'coin-1', copies: 1 }] }))).toContain('items');
  });
});

describe('UndoCollectionAdditionDto', () => {
  async function undoErrors(value: Record<string, unknown>) {
    return validate(plainToInstance(UndoCollectionAdditionDto, value));
  }

  it('accepts an empty body and either boolean', async () => {
    expect(await undoErrors({})).toHaveLength(0);
    expect(await undoErrors({ removeDetails: true })).toHaveLength(0);
    expect(await undoErrors({ removeDetails: false })).toHaveLength(0);
  });

  it('rejects a removeDetails that is not a boolean', async () => {
    expect(await undoErrors({ removeDetails: 'yes' })).not.toHaveLength(0);
  });
});
