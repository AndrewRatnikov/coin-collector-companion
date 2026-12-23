/**
 * Tests for: lib/quick-add-recent-sets
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract → Web lib: quick-add-recent-sets
 * Covers criteria: #15
 *
 * CONTRACT_GAP: none.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import type { UserSetListItem } from '@coin-collector/shared';
import { setStoredToken } from '@/lib/auth-token';
import {
  RECENT_SETS_LIMIT,
  RECENT_SETS_STORAGE_KEY,
  clearRecentSets,
  currentAccountId,
  pickRecentSets,
  readRecentSets,
  recordRecentSet,
} from '@/lib/quick-add-recent-sets';

function fakeToken(payload: Record<string, unknown>): string {
  const encoded = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `header.${encoded}.signature`;
}

function set(id: string, ownedCount: number, totalCount: number): UserSetListItem {
  return {
    id,
    userId: 'user-1',
    name: `Set ${id}`,
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ownedCount,
    totalCount,
    firstMissing: ownedCount < totalCount ? 'Something' : null,
  };
}

beforeEach(() => {
  localStorage.clear();
});

describe('currentAccountId', () => {
  it('reads sub from the stored token', () => {
    setStoredToken(fakeToken({ sub: 'user-1' }));
    expect(currentAccountId()).toBe('user-1');
    setStoredToken(fakeToken({ sub: 'user-2' }));
    expect(currentAccountId()).toBe('user-2');
  });

  it('is null when signed out or the token is unreadable', () => {
    expect(currentAccountId()).toBeNull();
    setStoredToken('not-a-jwt');
    expect(currentAccountId()).toBeNull();
  });
});

describe('recording and reading', () => {
  it('keeps the newest first, without duplicates, per account', () => {
    recordRecentSet('user-1', 'a');
    recordRecentSet('user-1', 'b');
    recordRecentSet('user-1', 'a');
    recordRecentSet('user-2', 'z');

    expect(readRecentSets('user-1')).toEqual(['a', 'b']);
    expect(readRecentSets('user-2')).toEqual(['z']);
  });

  it('keeps at most ten', () => {
    for (let i = 0; i < 12; i += 1) recordRecentSet('user-1', `s${i}`);
    expect(readRecentSets('user-1')).toHaveLength(10);
    expect(readRecentSets('user-1')[0]).toBe('s11');
  });

  it('clears only the given account', () => {
    recordRecentSet('user-1', 'a');
    recordRecentSet('user-2', 'z');
    clearRecentSets('user-1');

    expect(readRecentSets('user-1')).toEqual([]);
    expect(readRecentSets('user-2')).toEqual(['z']);
  });

  it('does nothing without an account and survives bad stored JSON', () => {
    recordRecentSet(null, 'a');
    expect(localStorage.getItem(RECENT_SETS_STORAGE_KEY)).toBeNull();
    expect(readRecentSets(null)).toEqual([]);
    localStorage.setItem(RECENT_SETS_STORAGE_KEY, '{oops');
    expect(readRecentSets('user-1')).toEqual([]);
  });
});

describe('pickRecentSets', () => {
  const sets = [set('full', 4, 4), set('empty', 0, 0), set('a', 1, 4), set('b', 0, 2), set('c', 3, 4)];

  it('keeps the stored order and leaves out complete, empty and deleted sets', () => {
    const picked = pickRecentSets(['gone', 'full', 'c', 'empty', 'a', 'b'], sets);
    expect(RECENT_SETS_LIMIT).toBe(2);
    expect(picked.map((s) => s.id)).toEqual(['c', 'a']);
  });

  it('is empty without sets or ids', () => {
    expect(pickRecentSets(['a'], undefined)).toEqual([]);
    expect(pickRecentSets([], sets)).toEqual([]);
  });
});
