/**
 * Tests for: useWantListView / useSetListView with marks applied
 * Contract source: runs/run_20261226_165951/plan.md § Approach 2 and 3; Interface Contract → Module changes
 *                   (use-saved-list.ts, use-user-sets.ts)
 * Covers criteria: #11, #20, #21, #22, #23, #24, #31 (from prd.md)
 *
 * The real query hooks and queue run; only the APIs and the service-worker page calls are mocked.
 *
 * CONTRACT_GAPs: none
 */

import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { QueryClientProvider, onlineManager, type QueryClient } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, GapViewResponse, UserSetDetail, WantListResponse } from '@coin-collector/shared';
import { setStoredToken } from '@/lib/auth-token';
import { useSetListView, useWantListView } from '@/lib/hooks/use-saved-list';
import { confirmMarks, markOwned, releaseMark, undoMark } from '@/lib/pending-owned';
import { getPublicSet } from '@/lib/public-sets-api';
import { createQueryClient } from '@/lib/query-client';
import { readSetList, readWantList, saveSetList, saveWantList } from '@/lib/saved-lists';
import { getSetGaps, getWantList } from '@/lib/user-sets-api';

vi.mock('@/lib/user-sets-api', () => ({ getSetGaps: vi.fn(), getWantList: vi.fn() }));
vi.mock('@/lib/public-sets-api', () => ({ getPublicSet: vi.fn(), getPublicSets: vi.fn() }));
vi.mock('@/lib/pwa/service-worker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pwa/service-worker')>()),
  saveShell: vi.fn(() => Promise.resolve()),
  keepShells: vi.fn(() => Promise.resolve()),
}));

const getWantListMock = vi.mocked(getWantList);
const getSetGapsMock = vi.mocked(getSetGaps);
const getPublicSetMock = vi.mocked(getPublicSet);

const NOW = new Date(2026, 11, 26, 12, 0, 0).getTime();
const T0 = NOW - 3_600_000;

function coin(id: string): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year: 1909,
    mintMark: '',
    variety: '',
    name: `Coin ${id}`,
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

function wants(setCount = 1): WantListResponse {
  return {
    setCount,
    missing: [
      { coin: coin('a'), sets: [] },
      { coin: coin('b'), sets: [] },
    ],
    upgrades: [],
  };
}

const GAPS: GapViewResponse = {
  setId: 'set-a',
  ownedCount: 25,
  totalCount: 40,
  completionPercent: 63,
  minGrade: 'VF',
  upgradeCount: 1,
  slots: [
    { id: 's1', position: 0, coin: coin('a'), owned: false, grade: null, needsUpgrade: false },
    { id: 's2', position: 1, coin: coin('b'), owned: false, grade: null, needsUpgrade: false },
    { id: 's3', position: 2, coin: coin('u'), owned: true, grade: 'F', needsUpgrade: true },
  ],
};

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

async function advance(ms = 10) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function goOffline() {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  onlineManager.setOnline(false);
  getWantListMock.mockRejectedValue(new TypeError('Failed to fetch'));
  getSetGapsMock.mockRejectedValue(new TypeError('Failed to fetch'));
  getPublicSetMock.mockRejectedValue(new TypeError('Failed to fetch'));
}

function mark(coinId: string) {
  act(() => {
    markOwned('user-1', coinId, coinId);
  });
}

function send(coinId: string, sentAt: number) {
  act(() => {
    markOwned('user-1', coinId, coinId);
    releaseMark('user-1', coinId);
    confirmMarks('user-1', [coinId], sentAt);
  });
}

async function renderWants() {
  const view = renderHook(() => useWantListView(), { wrapper });
  await advance();
  return view;
}

async function renderSet() {
  const view = renderHook(() => useSetListView('set-a'), { wrapper });
  await advance();
  return view;
}

const missingIds = (data: WantListResponse | undefined) => data?.missing.map((want) => want.coin.id);

function tokenFor(accountId: string) {
  const payload = btoa(JSON.stringify({ sub: accountId })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

beforeEach(() => {
  localStorage.clear();
  setStoredToken(tokenFor('user-1'));
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  queryClient = createQueryClient();
  getWantListMock.mockReset();
  getSetGapsMock.mockReset();
  getPublicSetMock.mockReset();
  getWantListMock.mockImplementation(async () => wants());
  getSetGapsMock.mockImplementation(async () => structuredClone(GAPS));
  getPublicSetMock.mockResolvedValue({ id: 'set-a', name: 'Wheat' } as UserSetDetail);
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
});

describe('waiting marks on the live lists', () => {
  it('removes a marked coin and restores it after undo, without a reload', async () => {
    const view = await renderWants();
    expect(missingIds(view.result.current.data)).toEqual(['a', 'b']);

    mark('a');
    expect(missingIds(view.result.current.data)).toEqual(['b']);

    act(() => undoMark('user-1', 'a'));
    expect(missingIds(view.result.current.data)).toEqual(['a', 'b']);
  });

  it('follows a mark made in another tab', async () => {
    const view = await renderWants();

    act(() => {
      localStorage.setItem(
        'ccc-pending-owned:user-1:b',
        JSON.stringify({ v: 1, coinId: 'b', label: 'b', markedAt: NOW, heldBy: null, sentAt: null }),
      );
      window.dispatchEvent(new StorageEvent('storage', { key: 'ccc-pending-owned:user-1:b' }));
    });

    expect(missingIds(view.result.current.data)).toEqual(['a']);
  });

  it('raises the set’s owned count and percent', async () => {
    const view = await renderSet();

    mark('a');

    expect(view.result.current.data?.gaps).toMatchObject({ ownedCount: 26, completionPercent: 65, totalCount: 40 });
    expect(view.result.current.data?.gaps.slots.map((slot) => slot.coin.id)).toEqual(['b', 'u']);
  });

  it('does not apply another account’s marks', async () => {
    localStorage.setItem(
      'ccc-pending-owned:user-2:a',
      JSON.stringify({ v: 1, coinId: 'a', label: 'a', markedAt: NOW, heldBy: null, sentAt: null }),
    );

    const view = await renderWants();

    expect(missingIds(view.result.current.data)).toEqual(['a', 'b']);
  });

  it('saves what the server returned, not the list with marks applied', async () => {
    mark('a');

    await renderWants();
    await renderSet();

    expect(missingIds(readWantList()?.data)).toEqual(['a', 'b']);
    expect(readSetList('set-a')?.data.gaps).toMatchObject({ ownedCount: 25, completionPercent: 63 });
    expect(readSetList('set-a')?.data.gaps.slots).toHaveLength(3);
  });
});

describe('saved copies', () => {
  it('saves when the request started', async () => {
    getWantListMock.mockImplementation(async () => {
      vi.setSystemTime(NOW + 4000);
      return wants();
    });

    await renderWants();

    expect(readWantList()?.requestedAt).toBe(NOW);
  });

  it('applies a waiting mark to the saved set: 26 of 40, 65%', async () => {
    saveSetList('set-a', { name: 'Wheat', gaps: GAPS }, T0, T0);
    goOffline();
    const view = await renderSet();

    mark('a');

    expect(view.result.current.data?.gaps).toMatchObject({ ownedCount: 26, completionPercent: 65 });
  });

  it('hides a sent coin on every copy requested before the send, after a restart', async () => {
    saveWantList(wants(), T0, T0);
    saveSetList('set-a', { name: 'Wheat', gaps: GAPS }, T0, T0);
    send('a', T0 + 1000);
    goOffline();

    const list = await renderWants();
    const set = await renderSet();

    expect(missingIds(list.result.current.data)).toEqual(['b']);
    expect(set.result.current.data?.gaps.ownedCount).toBe(26);
  });

  it('hides it on a copy that arrived after the send but was requested before it', async () => {
    saveWantList(wants(), T0 + 5000, T0);
    send('a', T0 + 1000);
    goOffline();

    const view = await renderWants();

    expect(missingIds(view.result.current.data)).toEqual(['b']);
  });

  it('hides it on a copy saved without a request time', async () => {
    saveWantList(wants(), T0 + 5000);
    send('a', T0 + 1000);
    goOffline();

    const view = await renderWants();

    expect(missingIds(view.result.current.data)).toEqual(['b']);
  });

  it('lets a copy requested after the send decide', async () => {
    saveWantList(wants(), T0 + 5000, T0 + 2000);
    send('a', T0 + 1000);
    goOffline();

    const view = await renderWants();

    expect(missingIds(view.result.current.data)).toEqual(['a', 'b']);
  });
});

describe('a sent coin while the list refreshes', () => {
  it('stays hidden until an answer requested after the send arrives', async () => {
    const view = await renderWants();
    await advance(1000);
    let answer!: (data: WantListResponse) => void;
    getWantListMock.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    act(() => view.result.current.retry());
    await advance(1000);

    send('a', Date.now());
    expect(missingIds(view.result.current.data)).toEqual(['b']);

    await advance(1000);
    await act(async () => answer(wants(2)));
    await advance();
    expect(view.result.current.data?.setCount).toBe(2);
    expect(missingIds(view.result.current.data)).toEqual(['b']);

    await advance(1000);
    act(() => view.result.current.retry());
    await advance();
    expect(missingIds(view.result.current.data)).toEqual(['a', 'b']);
  });

  it('shows the coin again when a newer answer is identical to the old one', async () => {
    const view = await renderWants();
    await advance(1000);
    send('a', Date.now());
    expect(missingIds(view.result.current.data)).toEqual(['b']);

    await advance(1000);
    act(() => view.result.current.retry());
    await advance();

    expect(missingIds(view.result.current.data)).toEqual(['a', 'b']);
  });

  it('stays hidden when the connection drops right after sending', async () => {
    const view = await renderSet();
    await advance(1000);
    send('a', Date.now());

    goOffline();
    act(() => view.result.current.retry());
    await advance(1000);

    expect(view.result.current.data?.gaps.ownedCount).toBe(26);
    expect(view.result.current.data?.gaps.slots.map((slot) => slot.coin.id)).toEqual(['b', 'u']);
  });
});
