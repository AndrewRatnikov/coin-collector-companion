/**
 * Tests for: lib/pending-owned (the device queue of coins marked as owned)
 * Contract source: runs/run_20261226_165951/plan.md § Approach 1; Interface Contract → Module: pending-owned
 * Covers criteria: #8, #9, #11, #31 (from prd.md)
 *
 * Each test loads a fresh module (a new "tab") on the same localStorage.
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setStoredToken } from '@/lib/auth-token';
import { saveWantList } from '@/lib/saved-lists';
import { installFakeLocks } from '@/lib/testing/fake-locks';

type Queue = typeof import('@/lib/pending-owned');

const NOW = new Date(2026, 11, 26, 12, 0, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;
const KEY = 'ccc-pending-owned:user-1:c1';

let queue: Queue;
let locks: ReturnType<typeof installFakeLocks>;

function tokenFor(accountId: string) {
  const payload = btoa(JSON.stringify({ sub: accountId })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

async function loadTab(): Promise<Queue> {
  vi.resetModules();
  return import('@/lib/pending-owned');
}

function entry(key = KEY): Record<string, unknown> | null {
  const raw = localStorage.getItem(key);
  return raw === null ? null : (JSON.parse(raw) as Record<string, unknown>);
}

function writeRaw(coinId: string, fields: Record<string, unknown> = {}, accountId = 'user-1') {
  localStorage.setItem(
    `ccc-pending-owned:${accountId}:${coinId}`,
    JSON.stringify({
      v: 1,
      coinId,
      label: `Coin ${coinId}`,
      markedAt: NOW,
      heldBy: null,
      sentAt: null,
      ...fields,
    }),
  );
}

function fullStorage() {
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
}

const ids = (marks: { coinId: string }[]) => marks.map((mark) => mark.coinId);

beforeEach(async () => {
  localStorage.clear();
  setStoredToken(tokenFor('user-1'));
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  locks = installFakeLocks();
  queue = await loadTab();
});

afterEach(() => {
  locks.uninstall();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('constants', () => {
  it('has the contract values', () => {
    expect(queue.PENDING_OWNED_FORMAT).toBe(1);
    expect(queue.PENDING_OWNED_KEY_PREFIX).toBe('ccc-pending-owned:');
    expect(queue.DROPPED_OWNED_KEY_PREFIX).toBe('ccc-dropped-owned:');
    expect(queue.TAB_LOCK_PREFIX).toBe('ccc-pending-owned-tab:');
    expect(queue.HOLD_LIMIT_WITHOUT_LOCKS_MS).toBe(60_000);
    expect(queue.SENT_MARK_KEEP_MS).toBe(7 * DAY);
  });
});

describe('markOwned', () => {
  it('writes one held entry per account and coin with the coin, label, time and format', () => {
    expect(queue.markOwned('user-1', 'c1', 'USA · 1 Cent · 1914-D')).toBe('marked');
    vi.setSystemTime(NOW + 5000);
    expect(queue.markOwned('user-1', 'c2', 'USA · 1 Cent · 1909')).toBe('marked');

    expect(entry()).toEqual({
      v: 1,
      coinId: 'c1',
      label: 'USA · 1 Cent · 1914-D',
      markedAt: NOW,
      heldBy: expect.any(String),
      sentAt: null,
    });
    expect(entry('ccc-pending-owned:user-1:c2')).toMatchObject({ coinId: 'c2', markedAt: NOW + 5000 });
  });

  it('leaves a waiting mark as it is and says so', () => {
    queue.markOwned('user-1', 'c1', 'First label');
    vi.setSystemTime(NOW + 1000);

    expect(queue.markOwned('user-1', 'c1', 'Second label')).toBe('already');
    expect(entry()).toMatchObject({ label: 'First label', markedAt: NOW });
  });

  it('overwrites a sent entry and a damaged one', () => {
    writeRaw('c1', { sentAt: NOW - 10 });
    localStorage.setItem('ccc-pending-owned:user-1:c2', 'not json');

    expect(queue.markOwned('user-1', 'c1', 'Again')).toBe('marked');
    expect(queue.markOwned('user-1', 'c2', 'Fixed')).toBe('marked');
    expect(entry()).toMatchObject({ sentAt: null, label: 'Again' });
    expect(entry('ccc-pending-owned:user-1:c2')).toMatchObject({ label: 'Fixed' });
  });

  it('fails without an account or for an account that is not signed in', () => {
    expect(queue.markOwned(null, 'c1', 'x')).toBe('failed');
    expect(queue.markOwned('user-2', 'c1', 'x')).toBe('failed');
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(localStorage.getItem('ccc-pending-owned:user-2:c1')).toBeNull();
  });

  it('fails, without throwing, when storage is full', () => {
    fullStorage();

    expect(queue.markOwned('user-1', 'c1', 'x')).toBe('failed');
    expect(queue.readMarks('user-1')).toEqual([]);
  });
});

describe('reading marks', () => {
  it('returns them oldest first, for that account only', () => {
    writeRaw('late', { markedAt: NOW + 30 });
    writeRaw('early', { markedAt: NOW + 10 });
    writeRaw('middle', { markedAt: NOW + 20, sentAt: NOW + 25 });
    writeRaw('other', {}, 'user-2');

    expect(ids(queue.readMarks('user-1'))).toEqual(['early', 'middle', 'late']);
    expect(ids(queue.waitingMarks('user-1'))).toEqual(['early', 'late']);
    expect(ids(queue.readMarks('user-2'))).toEqual(['other']);
    expect(queue.readMarks(null)).toEqual([]);
    expect(queue.waitingMarks(null)).toEqual([]);
  });

  it('reads a missing heldBy and sentAt as null', () => {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, coinId: 'c1', label: 'L', markedAt: NOW }));

    expect(queue.waitingMarks('user-1')).toEqual([
      { coinId: 'c1', label: 'L', markedAt: NOW, heldBy: null, sentAt: null },
    ]);
  });

  it('ignores damaged entries, other formats and a coin id that differs from the key', async () => {
    writeRaw('good');
    localStorage.setItem('ccc-pending-owned:user-1:broken', '{');
    writeRaw('future', { v: 2 });
    writeRaw('mismatch', { coinId: 'someone-else' });
    writeRaw('nolabel', { label: 5 });

    expect(ids(queue.readMarks('user-1'))).toEqual(['good']);
    expect(ids(queue.waitingMarks('user-1'))).toEqual(['good']);
    expect(ids(await queue.sendableMarks('user-1'))).toEqual(['good']);
  });

  it('never throws when storage cannot be read or changed', async () => {
    writeRaw('c1');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    fullStorage();

    expect(() => {
      queue.readMarks('user-1');
      queue.readDropped('user-1');
      queue.markOwned('user-1', 'c2', 'x');
      queue.undoMark('user-1', 'c1');
      queue.releaseMark('user-1', 'c1');
      queue.confirmMarks('user-1', ['c1'], NOW);
      queue.dropMark('user-1', 'c1');
      queue.dismissDropped('user-1', ['c1']);
      queue.clearMarks('user-1');
      queue.pruneSentMarks('user-1');
      queue.closeOpenMarks();
    }).not.toThrow();
    await expect(queue.sendableMarks('user-1')).resolves.toBeDefined();
  });
});

describe('held marks, undo and release', () => {
  it('counts a held mark as waiting but not as sendable until it is released', async () => {
    queue.markOwned('user-1', 'c1', 'x');

    expect(ids(queue.waitingMarks('user-1'))).toEqual(['c1']);
    expect(await queue.sendableMarks('user-1')).toEqual([]);

    queue.releaseMark('user-1', 'c1');

    expect(ids(await queue.sendableMarks('user-1'))).toEqual(['c1']);
    expect(entry()).toMatchObject({ heldBy: null, sentAt: null });
  });

  it('deletes a held mark on undo, but not a released one', () => {
    queue.markOwned('user-1', 'c1', 'x');
    queue.markOwned('user-1', 'c2', 'y');
    queue.releaseMark('user-1', 'c2');

    queue.undoMark('user-1', 'c1');
    queue.undoMark('user-1', 'c2');

    expect(localStorage.getItem(KEY)).toBeNull();
    expect(ids(queue.waitingMarks('user-1'))).toEqual(['c2']);
  });

  it('never recreates an entry that is gone', () => {
    queue.markOwned('user-1', 'c1', 'x');
    localStorage.clear();

    queue.releaseMark('user-1', 'c1');
    queue.undoMark('user-1', 'c1');
    queue.confirmMarks('user-1', ['c1'], NOW);

    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('keeps another open tab’s mark held, and frees it when that tab is gone', async () => {
    queue.markOwned('user-1', 'c1', 'x');
    const tabId = entry()?.heldBy as string;
    const other = await loadTab();

    expect(await other.sendableMarks('user-1')).toEqual([]);
    other.undoMark('user-1', 'c1');
    expect(entry()).toMatchObject({ heldBy: tabId });

    locks.closeTab(tabId);

    expect(ids(await other.sendableMarks('user-1'))).toEqual(['c1']);
  });

  it('keeps the marks of two tabs that mark different coins', async () => {
    const other = await loadTab();

    queue.markOwned('user-1', 'c1', 'x');
    vi.setSystemTime(NOW + 1);
    other.markOwned('user-1', 'c2', 'y');

    expect(ids(queue.waitingMarks('user-1'))).toEqual(['c1', 'c2']);
    expect(ids(other.waitingMarks('user-1'))).toEqual(['c1', 'c2']);
  });

  it('without Web Locks holds a foreign mark for 60 seconds', async () => {
    locks.uninstall();
    writeRaw('c1', { heldBy: 'some-other-tab', markedAt: NOW });

    vi.setSystemTime(NOW + 59_000);
    expect(await queue.sendableMarks('user-1')).toEqual([]);

    vi.setSystemTime(NOW + 61_000);
    expect(ids(await queue.sendableMarks('user-1'))).toEqual(['c1']);
  });
});

describe('confirmMarks', () => {
  it('records when the mark was sent, so it is no longer waiting', () => {
    writeRaw('c1');
    writeRaw('c2', { markedAt: NOW + 1 });

    queue.confirmMarks('user-1', ['c1'], NOW + 500);

    expect(entry()).toMatchObject({ sentAt: NOW + 500 });
    expect(ids(queue.waitingMarks('user-1'))).toEqual(['c2']);
    expect(ids(queue.readMarks('user-1'))).toEqual(['c1', 'c2']);
  });

  it('removes the entry and writes again when the first write fails', () => {
    writeRaw('c1');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    queue.confirmMarks('user-1', ['c1'], NOW + 500);

    expect(entry()).toMatchObject({ sentAt: NOW + 500 });
  });

  it('removes the entry when it cannot be written at all, so it is never sent again', () => {
    writeRaw('c1');
    fullStorage();

    queue.confirmMarks('user-1', ['c1'], NOW + 500);

    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

describe('dropped coins', () => {
  it('moves a dropped mark into its own entry, which marking again does not erase', () => {
    writeRaw('c1', { label: 'USA · 1 Cent · 1914-D' });

    queue.dropMark('user-1', 'c1');

    expect(localStorage.getItem(KEY)).toBeNull();
    expect(entry('ccc-dropped-owned:user-1:c1')).toEqual({
      v: 1,
      coinId: 'c1',
      label: 'USA · 1 Cent · 1914-D',
    });
    expect(queue.readDropped('user-1')).toEqual([{ coinId: 'c1', label: 'USA · 1 Cent · 1914-D' }]);
    queue.markOwned('user-1', 'c1', 'x');
    expect(queue.readDropped('user-1')).toHaveLength(1);
    expect(queue.readDropped('user-2')).toEqual([]);
  });

  it('dismisses only the coins given', () => {
    writeRaw('c1');
    writeRaw('c2');
    queue.dropMark('user-1', 'c1');
    queue.dropMark('user-1', 'c2');

    queue.dismissDropped('user-1', ['c1']);

    expect(queue.readDropped('user-1').map((coin) => coin.coinId)).toEqual(['c2']);
  });

  it('does not keep a mark that cannot be moved because storage is full', () => {
    writeRaw('c1');
    fullStorage();

    queue.dropMark('user-1', 'c1');

    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

describe('clearMarks', () => {
  it('removes every mark and dropped coin of that account only, in any format', () => {
    writeRaw('c1');
    writeRaw('old', { v: 99 });
    writeRaw('c3');
    queue.dropMark('user-1', 'c3');
    writeRaw('theirs', {}, 'user-2');
    localStorage.setItem('ccc-dropped-owned:user-2:z', JSON.stringify({ v: 1, coinId: 'z', label: 'Z' }));

    queue.clearMarks('user-1');
    queue.clearMarks(null);

    const keys = Object.keys(localStorage).filter((key) => /^ccc-(pending|dropped)-owned:/.test(key));
    expect(keys.sort()).toEqual(['ccc-dropped-owned:user-2:z', 'ccc-pending-owned:user-2:theirs']);
  });
});

describe('pruneSentMarks', () => {
  const listing = (coinId: string) =>
    ({
      setCount: 1,
      missing: [
        {
          coin: {
            id: coinId,
            country: 'USA',
            denomination: '1 Cent',
            year: 1909,
            mintMark: '',
            variety: '',
            name: 'Cent',
            mintage: null,
            isKeyDate: false,
          },
          sets: [],
        },
      ],
      upgrades: [],
    }) as never;

  it('removes a sent mark older than 7 days, and keeps newer and waiting ones', () => {
    writeRaw('old', { sentAt: NOW - 8 * DAY });
    writeRaw('recent', { sentAt: NOW - 6 * DAY });
    writeRaw('waiting', { markedAt: NOW - 30 * DAY });

    queue.pruneSentMarks('user-1');

    expect(ids(queue.readMarks('user-1')).sort()).toEqual(['recent', 'waiting']);
  });

  it('keeps an old sent mark while a copy requested before the send lists the coin', () => {
    writeRaw('old', { sentAt: NOW - 8 * DAY });
    saveWantList(listing('old'), NOW - 9 * DAY, NOW - 9 * DAY);

    queue.pruneSentMarks('user-1');

    expect(ids(queue.readMarks('user-1'))).toEqual(['old']);
  });

  it('removes it once the copy that lists the coin was requested after the send', () => {
    writeRaw('old', { sentAt: NOW - 8 * DAY });
    saveWantList(listing('old'), NOW - DAY, NOW - DAY);

    queue.pruneSentMarks('user-1');

    expect(queue.readMarks('user-1')).toEqual([]);
  });
});

describe('subscriptions', () => {
  it('notifies this tab’s changes and moves the version', () => {
    const listener = vi.fn();
    const unsubscribe = queue.subscribeMarks(listener);
    const before = queue.marksVersion();

    queue.markOwned('user-1', 'c1', 'x');

    expect(listener).toHaveBeenCalled();
    expect(queue.marksVersion()).not.toBe(before);

    unsubscribe();
    listener.mockClear();
    queue.undoMark('user-1', 'c1');
    expect(listener).not.toHaveBeenCalled();
  });

  it.each([KEY, 'ccc-auth-token', null])('notifies on a storage event from another tab (%s)', (key) => {
    const listener = vi.fn();
    const unsubscribe = queue.subscribeMarks(listener);
    const before = queue.marksVersion();

    window.dispatchEvent(new StorageEvent('storage', { key }));

    expect(listener).toHaveBeenCalled();
    expect(queue.marksVersion()).not.toBe(before);
    unsubscribe();
  });

  it('runs the close listeners before releasing what this tab still holds', async () => {
    queue.markOwned('user-1', 'c1', 'x');
    queue.markOwned('user-1', 'c2', 'y');
    const listener = vi.fn(() => queue.undoMark('user-1', 'c1'));
    const unsubscribe = queue.onCloseMarks(listener);

    queue.closeOpenMarks();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(ids(await queue.sendableMarks('user-1'))).toEqual(['c2']);

    unsubscribe();
    queue.closeOpenMarks();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
