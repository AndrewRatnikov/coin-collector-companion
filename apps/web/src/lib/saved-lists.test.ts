/**
 * Tests for: lib/saved-lists (the per-account device store)
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → src/lib/saved-lists.ts, Approach 2
 * Covers criteria: #10, #11, #12, #32 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, GapViewResponse, WantListResponse } from '@coin-collector/shared';
import { clearStoredToken, getStoredToken, setStoredToken } from '@/lib/auth-token';
import {
  SAVED_LIST_FORMAT,
  SAVED_LIST_KEY_PREFIX,
  SAVED_SETS_LIMIT,
  WANT_LIST_PATH,
  clearSavedLists,
  formatSavedAt,
  listSavedLists,
  markListOpened,
  readSetList,
  readWantList,
  removeSetList,
  saveSetList,
  saveWantList,
  savedListPaths,
  setListPath,
} from '@/lib/saved-lists';

const NOW = new Date(2026, 9, 1, 12, 0, 0).getTime();
const T0 = new Date(2026, 8, 20, 9, 5, 0).getTime();

function signIn(accountId: string) {
  const payload = btoa(JSON.stringify({ sub: accountId })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
}

function makeCoin(id: string, year: number, extra: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year,
    mintMark: 'D',
    variety: 'Wheat',
    name: `Coin ${id}`,
    ...NO_COIN_PHOTOS,
    obverseImageUrl: 'https://images.example.test/obverse.jpg',
    diameterMm: 19,
    weightG: 3.1,
    thicknessMm: null,
    material: 'copper',
    mintage: 1234,
    isKeyDate: true,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...extra,
  };
}

const WANTS: WantListResponse = {
  setCount: 2,
  missing: [{ coin: makeCoin('c1', 1914), sets: [{ id: 'a', name: 'Wheat' }] }],
  upgrades: [
    { coin: makeCoin('c2', 1920), sets: [{ id: 'a', name: 'Wheat' }], grade: 'F', targetGrade: 'VF' },
  ],
};

const GAPS: GapViewResponse = {
  setId: 'set-a',
  ownedCount: 2,
  totalCount: 3,
  completionPercent: 67,
  minGrade: 'VF',
  upgradeCount: 1,
  slots: [
    { id: 's1', position: 0, coin: makeCoin('missing', 1914), owned: false, grade: null, needsUpgrade: false },
    { id: 's2', position: 1, coin: makeCoin('fine', 1915), owned: true, grade: 'XF', needsUpgrade: false },
    { id: 's3', position: 2, coin: makeCoin('upgrade', 1916), owned: true, grade: 'F', needsUpgrade: true },
  ],
};

function key(account: string, scope: string) {
  return `${SAVED_LIST_KEY_PREFIX}${account}:${scope}`;
}

function rawEntry(account: string, scope: string): Record<string, unknown> {
  return JSON.parse(localStorage.getItem(key(account, scope)) ?? 'null') as Record<string, unknown>;
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  signIn('user-1');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('constants and paths', () => {
  it('match the contract', () => {
    expect(SAVED_LIST_FORMAT).toBe(2);
    expect(SAVED_LIST_KEY_PREFIX).toBe('ccc-saved-list:');
    expect(SAVED_SETS_LIMIT).toBe(20);
    expect(WANT_LIST_PATH).toBe('/want-list');
    expect(setListPath('abc')).toBe('/sets/abc/missing');
    expect(setListPath('def')).toBe('/sets/def/missing');
  });

  it('formats the saved time as a medium date and short time in the given language', () => {
    const options = { dateStyle: 'medium', timeStyle: 'short' } as const;
    expect(formatSavedAt(T0, 'en')).toBe(new Date(T0).toLocaleString('en', options));
    expect(formatSavedAt(NOW, 'es')).toBe(new Date(NOW).toLocaleString('es', options));
    expect(formatSavedAt(T0, 'en')).not.toBe(formatSavedAt(T0, 'es'));
  });
});

describe('the combined list', () => {
  it('is stored under the account key with the version, saved time and opened time', () => {
    expect(saveWantList(WANTS, T0)).toEqual({ saved: true, evicted: [] });

    const entry = rawEntry('user-1', 'all');
    expect(entry.v).toBe(2);
    expect(entry.savedAt).toBe(T0);
    expect(entry.openedAt).toBe(NOW);
    expect(entry.data).toBeDefined();
  });

  it('reads back every listed coin field, sets and grades, and leaves photos out', () => {
    saveWantList(WANTS, T0);

    const copy = readWantList();
    expect(copy?.savedAt).toBe(T0);
    expect(copy?.data.setCount).toBe(2);
    expect(copy?.data.missing[0]?.sets).toEqual([{ id: 'a', name: 'Wheat' }]);
    expect(copy?.data.missing[0]?.coin).toMatchObject({
      id: 'c1',
      country: 'USA',
      denomination: '1 Cent',
      year: 1914,
      mintMark: 'D',
      variety: 'Wheat',
      name: 'Coin c1',
      mintage: 1234,
      isKeyDate: true,
    });
    expect(copy?.data.missing[0]?.coin.obverseImageUrl).toBeNull();
    expect(copy?.data.missing[0]?.coin.material).toBeNull();
    expect(copy?.data.missing[0]?.coin.status).toBe('approved');
    expect(copy?.data.missing[0]?.coin.createdAt).toEqual(new Date(0));
    expect(copy?.data.upgrades[0]).toMatchObject({ grade: 'F', targetGrade: 'VF' });
    expect(localStorage.getItem(key('user-1', 'all'))).not.toContain('images.example.test');
  });

  it('is null before anything is saved', () => {
    expect(readWantList()).toBeNull();
  });
});

describe('a set list', () => {
  it('keeps the name and counts, and only the slots that are missing or need an upgrade', () => {
    expect(saveSetList('set-a', { name: 'Wheat Cents', gaps: GAPS }, T0).saved).toBe(true);

    const copy = readSetList('set-a');
    expect(copy?.savedAt).toBe(T0);
    expect(copy?.data.name).toBe('Wheat Cents');
    expect(copy?.data.gaps).toMatchObject({
      setId: 'set-a',
      ownedCount: 2,
      totalCount: 3,
      completionPercent: 67,
      minGrade: 'VF',
      upgradeCount: 1,
    });
    expect(copy?.data.gaps.slots.map((s) => s.coin.id)).toEqual(['missing', 'upgrade']);
    expect(copy?.data.gaps.slots[1]).toMatchObject({ owned: true, grade: 'F', needsUpgrade: true, position: 2 });
    expect(readSetList('set-b')).toBeNull();
  });
});

describe('a set list with "Circulation coins only" on', () => {
  const gapsOn = (notCountedCount: number): GapViewResponse => ({
    ...GAPS,
    circulationOnly: true,
    notCountedCount,
    slots: [
      ...GAPS.slots,
      {
        id: 's4',
        position: 3,
        coin: makeCoin('collectors', 1917, { collectorOnly: true }),
        owned: false,
        grade: null,
        needsUpgrade: false,
        notCounted: true,
      },
    ],
  });

  it('stores the not-counted number, not the not-counted slots', () => {
    saveSetList('set-a', { name: 'On', gaps: gapsOn(1) }, T0);

    const copy = readSetList('set-a');
    expect(copy?.data.gaps.notCountedCount).toBe(1);
    expect(copy?.data.gaps.totalCount).toBe(3);
    expect(copy?.data.gaps.slots.map((s) => s.coin.id)).toEqual(['missing', 'upgrade']);
  });

  it('keeps the number of a set where no coin counts, so it is not read as complete', () => {
    const none: GapViewResponse = {
      setId: 'set-n',
      ownedCount: 0,
      totalCount: 0,
      completionPercent: 0,
      minGrade: null,
      circulationOnly: true,
      notCountedCount: 4,
      slots: [],
    };
    saveSetList('set-n', { name: 'None', gaps: none }, T0);

    expect(readSetList('set-n')?.data.gaps.notCountedCount).toBe(4);
  });

  it('adds no number to a set without the switch', () => {
    saveSetList('set-a', { name: 'Off', gaps: GAPS }, T0);

    expect(readSetList('set-a')?.data.gaps).not.toHaveProperty('notCountedCount');
  });

  it('ignores a copy whose not-counted number is not a number', () => {
    saveSetList('set-a', { name: 'On', gaps: gapsOn(1) }, T0);
    const raw = localStorage.getItem(key('user-1', 'set-a')) ?? '';
    localStorage.setItem(key('user-1', 'set-a'), raw.replace('"notCountedCount":1', '"notCountedCount":"1"'));

    expect(readSetList('set-a')).toBeNull();
  });
});

describe('accounts', () => {
  it('never shows one account the lists of another', () => {
    saveWantList(WANTS, T0);
    saveSetList('set-a', { name: 'Mine', gaps: GAPS }, T0);

    signIn('user-2');

    expect(readWantList()).toBeNull();
    expect(readSetList('set-a')).toBeNull();
    expect(listSavedLists()).toEqual([]);
  });

  it('saves and reads nothing without an account id', () => {
    clearStoredToken();

    expect(saveWantList(WANTS, T0)).toEqual({ saved: false, evicted: [] });
    expect(saveSetList('set-a', { name: 'x', gaps: GAPS }, T0)).toEqual({ saved: false, evicted: [] });
    expect(readWantList()).toBeNull();
    expect(listSavedLists()).toEqual([]);
    expect(localStorage.length).toBe(0);
  });

  it('clears only the given account, not one whose id merely starts the same, and not the token', () => {
    saveWantList(WANTS, T0);
    saveSetList('set-a', { name: 'Mine', gaps: GAPS }, T0);
    signIn('user-10');
    saveWantList(WANTS, T0);

    clearSavedLists('user-1');

    expect(localStorage.getItem(key('user-1', 'all'))).toBeNull();
    expect(localStorage.getItem(key('user-1', 'set-a'))).toBeNull();
    expect(localStorage.getItem(key('user-10', 'all'))).not.toBeNull();
    expect(getStoredToken()).not.toBeNull();
  });

  it('clears nothing for a null account', () => {
    saveWantList(WANTS, T0);
    clearSavedLists(null);
    expect(readWantList()).not.toBeNull();
  });

  it('removes one set of the current account only', () => {
    saveSetList('set-a', { name: 'A', gaps: GAPS }, T0);
    saveSetList('set-b', { name: 'B', gaps: GAPS }, T0);
    signIn('user-2');
    saveSetList('set-a', { name: 'Other', gaps: GAPS }, T0);
    signIn('user-1');

    removeSetList('set-a');

    expect(readSetList('set-a')).toBeNull();
    expect(readSetList('set-b')?.data.name).toBe('B');
    signIn('user-2');
    expect(readSetList('set-a')?.data.name).toBe('Other');
  });
});

describe('the 20 most recently opened sets', () => {
  function saveMany(count: number) {
    for (let i = 0; i < count; i += 1) {
      vi.setSystemTime(NOW + i * 1000);
      saveSetList(`s${i}`, { name: `Set ${i}`, gaps: GAPS }, T0);
    }
  }

  it('does not count the combined list', () => {
    saveWantList(WANTS, T0);
    saveMany(20);

    expect(readSetList('s0')).not.toBeNull();
    expect(readWantList()).not.toBeNull();
    expect(listSavedLists()).toHaveLength(21);
  });

  it('removes the least recently opened set when a 21st is saved', () => {
    saveWantList(WANTS, T0);
    saveMany(20);
    vi.setSystemTime(NOW + 60_000);

    const result = saveSetList('s20', { name: 'Set 20', gaps: GAPS }, T0);

    expect(result).toEqual({ saved: true, evicted: ['s0'] });
    expect(readSetList('s0')).toBeNull();
    expect(readSetList('s1')).not.toBeNull();
    expect(readSetList('s20')).not.toBeNull();
    expect(readWantList()).not.toBeNull();
  });

  it('counts opening, not only saving', () => {
    saveMany(20);
    vi.setSystemTime(NOW + 60_000);
    markListOpened('s0');
    vi.setSystemTime(NOW + 61_000);

    expect(saveSetList('s20', { name: 'Set 20', gaps: GAPS }, T0).evicted).toEqual(['s1']);
    expect(readSetList('s0')).not.toBeNull();
  });

  it('never removes the set just written, even if the clock went back', () => {
    saveMany(20);
    vi.setSystemTime(NOW - 60_000);

    const result = saveSetList('late', { name: 'Late', gaps: GAPS }, T0);

    expect(result.evicted).toEqual(['s0']);
    expect(readSetList('late')).not.toBeNull();
  });

  it('markListOpened changes only openedAt, and creates nothing for a list that is not saved', () => {
    saveWantList(WANTS, T0);
    const before = rawEntry('user-1', 'all');
    vi.setSystemTime(NOW + 5000);

    markListOpened(null);
    markListOpened('never-saved');

    const after = rawEntry('user-1', 'all');
    expect(after.openedAt).toBe(NOW + 5000);
    expect(after.savedAt).toBe(T0);
    expect(after.data).toEqual(before.data);
    expect(localStorage.getItem(key('user-1', 'never-saved'))).toBeNull();
  });
});

describe('listing', () => {
  it('puts the combined list first, then sets by last opened, with names and saved times', () => {
    saveWantList(WANTS, T0);
    vi.setSystemTime(NOW + 1000);
    saveSetList('set-a', { name: 'Older', gaps: GAPS }, T0 + 1);
    vi.setSystemTime(NOW + 2000);
    saveSetList('set-b', { name: 'Newer', gaps: GAPS }, T0 + 2);

    expect(listSavedLists()).toEqual([
      { path: '/want-list', setId: null, name: null, savedAt: T0 },
      { path: '/sets/set-b/missing', setId: 'set-b', name: 'Newer', savedAt: T0 + 2 },
      { path: '/sets/set-a/missing', setId: 'set-a', name: 'Older', savedAt: T0 + 1 },
    ]);
  });

  it('savedListPaths covers every account without duplicates, and skips damaged copies', () => {
    saveWantList(WANTS, T0);
    saveSetList('set-a', { name: 'A', gaps: GAPS }, T0);
    signIn('user-2');
    saveWantList(WANTS, T0);
    saveSetList('set-b', { name: 'B', gaps: GAPS }, T0);
    localStorage.setItem(key('user-2', 'broken'), '{oops');

    expect([...savedListPaths()].sort()).toEqual(['/sets/set-a/missing', '/sets/set-b/missing', '/want-list']);
  });
});

describe('damaged, old and unavailable storage', () => {
  function corrupt(change: (entry: Record<string, unknown>) => void) {
    saveWantList(WANTS, T0);
    const entry = rawEntry('user-1', 'all');
    change(entry);
    localStorage.setItem(key('user-1', 'all'), JSON.stringify(entry));
  }

  it('ignores a different format version', () => {
    corrupt((entry) => {
      entry.v = 3;
    });
    expect(readWantList()).toBeNull();
    expect(listSavedLists()).toEqual([]);
  });

  it('ignores a copy saved in the older format', () => {
    corrupt((entry) => {
      entry.v = 1;
    });
    expect(readWantList()).toBeNull();
    expect(listSavedLists()).toEqual([]);
  });

  it('ignores a wrong shape', () => {
    corrupt((entry) => {
      entry.data = { setCount: 2, missing: 'nope', upgrades: [] };
    });
    expect(readWantList()).toBeNull();
  });

  it('ignores an unknown grade', () => {
    saveWantList(WANTS, T0);
    const raw = localStorage.getItem(key('user-1', 'all')) ?? '';
    localStorage.setItem(key('user-1', 'all'), raw.replace('"F"', '"SUPERB"'));
    expect(readWantList()).toBeNull();
  });

  it('ignores bad JSON without affecting the other copies', () => {
    saveWantList(WANTS, T0);
    saveSetList('set-a', { name: 'Good', gaps: GAPS }, T0);
    localStorage.setItem(key('user-1', 'all'), '{oops');

    expect(readWantList()).toBeNull();
    expect(readSetList('set-a')?.data.name).toBe('Good');
    expect(listSavedLists().map((l) => l.path)).toEqual(['/sets/set-a/missing']);
  });

  it('keeps the previous copy and does not throw when storage is full', () => {
    saveWantList(WANTS, T0);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });

    const result = saveWantList({ setCount: 9, missing: [], upgrades: [] }, T0 + 1);

    expect(result.saved).toBe(false);
    expect(() => markListOpened(null)).not.toThrow();
    expect(readWantList()?.data.setCount).toBe(2);
    expect(readWantList()?.savedAt).toBe(T0);
  });

  it('does not throw when access to localStorage itself throws', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    expect(saveWantList(WANTS, T0).saved).toBe(false);
    expect(readWantList()).toBeNull();
    expect(readSetList('set-a')).toBeNull();
    expect(listSavedLists()).toEqual([]);
    expect(savedListPaths()).toEqual([]);
    expect(() => markListOpened(null)).not.toThrow();
    expect(() => removeSetList('set-a')).not.toThrow();
    expect(() => clearSavedLists('user-1')).not.toThrow();
  });
});
