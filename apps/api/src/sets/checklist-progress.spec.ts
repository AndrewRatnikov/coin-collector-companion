/**
 * Tests for: checklist progress (pure functions, SetsService.getChecklistProgress, the controller route)
 * Contract source: runs/run_20261225_123215/plan.md § Approach §3 and § Interface Contract
 *                  (API: GET /api/v1/sets/checklist-progress)
 * Covers criteria: #12, #13
 *
 * CONTRACT_GAP: none.
 *
 * PrismaService is mocked with only the three reads the contract names, so any other query throws.
 */

import { publicCacheForTests } from '../public-cache/testing';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import { buildChecklistProgress, compareChecklistProgress } from './checklist-progress';
import { SetsController } from './sets.controller';
import { SetsService } from './sets.service';

const list = (id: string, name: string, coinCount: number) => ({ id, name, coinCount });
const owned = (...ids: string[]) => ids.map((canonicalSetId) => ({ canonicalSetId }));
const clone = (id: string, from: string | null, createdAt: string) => ({
  id,
  clonedFromCanonicalId: from,
  createdAt: new Date(createdAt),
});
const item = (id: string, name: string, ownedCount: number) => ({
  id,
  name,
  ownedCount,
  coinCount: 10,
  yourSetId: null,
});

describe('compareChecklistProgress', () => {
  it('puts the higher owned count first, whatever the names', () => {
    const sorted = [item('a', 'Alpha', 1), item('b', 'Zulu', 5)].sort(compareChecklistProgress);
    expect(sorted.map((i) => i.id)).toEqual(['b', 'a']);
  });

  it('breaks a tie by name with the English locale, then by id', () => {
    const sorted = [item('3', 'beta', 2), item('2', 'Alpha', 2), item('1', 'Alpha', 2)].sort(compareChecklistProgress);
    expect(sorted.map((i) => i.id)).toEqual(['1', '2', '3']);
    expect(compareChecklistProgress(item('1', 'A', 1), item('1', 'A', 1))).toBe(0);
  });
});

describe('buildChecklistProgress', () => {
  const CHECKLISTS = [list('wheat', 'Wheat Cents', 142), list('peace', 'Peace Dollars', 24), list('none', 'Untouched', 5)];

  it('returns nothing when the user owns no checklist coin', () => {
    expect(buildChecklistProgress(CHECKLISTS, [], [])).toEqual([]);
  });

  it('counts owned coins per checklist and leaves out checklists with none', () => {
    const result = buildChecklistProgress(CHECKLISTS, owned('peace', 'wheat', 'wheat', 'wheat'), []);

    expect(result).toEqual([
      { id: 'wheat', name: 'Wheat Cents', ownedCount: 3, coinCount: 142, yourSetId: null },
      { id: 'peace', name: 'Peace Dollars', ownedCount: 1, coinCount: 24, yourSetId: null },
    ]);
  });

  it('reports a full checklist with ownedCount equal to coinCount', () => {
    const result = buildChecklistProgress([list('s', 'Small', 2)], owned('s', 's'), []);
    expect(result).toEqual([{ id: 's', name: 'Small', ownedCount: 2, coinCount: 2, yourSetId: null }]);
  });

  it('names the newest set cloned from the checklist, and ignores sets cloned from nothing or elsewhere', () => {
    const result = buildChecklistProgress(CHECKLISTS, owned('wheat', 'peace'), [
      clone('old', 'wheat', '2026-01-01T00:00:00Z'),
      clone('new', 'wheat', '2026-03-01T00:00:00Z'),
      clone('middle', 'wheat', '2026-02-01T00:00:00Z'),
      clone('blank', null, '2026-05-01T00:00:00Z'),
      clone('other', 'none', '2026-06-01T00:00:00Z'),
    ]);

    expect(result.map((r) => [r.id, r.yourSetId])).toEqual([
      ['peace', null],
      ['wheat', 'new'],
    ]);
  });

  it('breaks a tie in creation time by the higher id', () => {
    const result = buildChecklistProgress(CHECKLISTS, owned('wheat'), [
      clone('b', 'wheat', '2026-01-01T00:00:00Z'),
      clone('c', 'wheat', '2026-01-01T00:00:00Z'),
      clone('a', 'wheat', '2026-01-01T00:00:00Z'),
    ]);

    expect(result[0].yourSetId).toBe('c');
  });
});

describe('SetsService.getChecklistProgress', () => {
  function makePrisma(checklistCount: number) {
    return {
      canonicalSetCoin: {
        findMany: jest.fn().mockResolvedValue(owned('set-0', 'set-0', `set-${checklistCount - 1}`)),
      },
      canonicalSet: {
        findMany: jest.fn().mockResolvedValue(
          Array.from({ length: checklistCount }, (_, i) => ({ id: `set-${i}`, name: `List ${i}`, _count: { coins: 7 } })),
        ),
      },
      userSet: { findMany: jest.fn().mockResolvedValue([clone('mine', 'set-0', '2026-01-01T00:00:00Z')]) },
    };
  }

  it.each([2, 40])('uses exactly three reads with %d checklists', async (count) => {
    const prisma = makePrisma(count);

    const result = await new SetsService(prisma as never, publicCacheForTests(prisma)).getChecklistProgress('user-1');

    expect(prisma.canonicalSetCoin.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.canonicalSet.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.userSet.findMany).toHaveBeenCalledTimes(1);
    expect(result).toEqual([
      { id: 'set-0', name: 'List 0', ownedCount: 2, coinCount: 7, yourSetId: 'mine' },
      { id: `set-${count - 1}`, name: `List ${count - 1}`, ownedCount: 1, coinCount: 7, yourSetId: null },
    ]);
  });

  it.each(['user-1', 'user-2'])('limits the user-scoped reads to %s', async (userId) => {
    const prisma = makePrisma(2);

    await new SetsService(prisma as never, publicCacheForTests(prisma)).getChecklistProgress(userId);

    expect(prisma.canonicalSetCoin.findMany.mock.calls[0][0].where).toEqual({
      coin: { ownerships: { some: { userId } } },
    });
    expect(prisma.userSet.findMany.mock.calls[0][0].where).toEqual({
      userId,
      clonedFromCanonicalId: { not: null },
    });
  });
});

describe('SetsController checklist-progress route', () => {
  const prototype = SetsController.prototype;

  it('is a signed-in GET on checklist-progress', () => {
    expect(Reflect.getMetadata('path', prototype.getChecklistProgress)).toBe('checklist-progress');
    // RequestMethod.GET === 0
    expect(Reflect.getMetadata('method', prototype.getChecklistProgress)).toBe(0);
    expect(new Reflector().get<boolean>(IS_PUBLIC_KEY, prototype.getChecklistProgress)).toBeFalsy();
  });

  it('is declared after getMemberships and before every :id route', () => {
    const names = Object.getOwnPropertyNames(prototype);
    const index = names.indexOf('getChecklistProgress');
    const idRoutes = names.filter((name) => {
      const handler = (prototype as unknown as Record<string, object>)[name];
      const route: unknown = name === 'constructor' ? undefined : Reflect.getMetadata('path', handler);
      return typeof route === 'string' && route.startsWith(':');
    });

    expect(index).toBeGreaterThan(names.indexOf('getMemberships'));
    expect(idRoutes.length).toBeGreaterThan(0);
    for (const name of idRoutes) {
      expect(index).toBeLessThan(names.indexOf(name));
    }
  });

  it('asks the service for the signed-in user only', async () => {
    const service = { getChecklistProgress: jest.fn().mockResolvedValue([item('x', 'X', 1)]) };
    const module = await Test.createTestingModule({
      controllers: [SetsController],
      providers: [{ provide: SetsService, useValue: service }],
    }).compile();

    const result = await module.get(SetsController).getChecklistProgress({ userId: 'user-9', email: 'a@example.com' });

    expect(service.getChecklistProgress).toHaveBeenCalledWith('user-9');
    expect(result).toEqual([item('x', 'X', 1)]);
  });
});
