/**
 * Tests for: useWantListView, useSetListView
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → src/lib/hooks/use-saved-list.ts, Approach 3
 * Covers criteria: #3, #10, #11, #13, #14, #15, #18, #19, #20, #32 (from prd.md)
 *
 * The real query hooks run; only the API functions and the service-worker page calls are mocked.
 * Timers and the clock are faked for every test.
 *
 * CONTRACT_GAPs: none
 */

import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { QueryClientProvider, onlineManager } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, GapViewResponse, UserSetDetail, WantListResponse } from '@coin-collector/shared';
import { ApiError } from '@/lib/api-client';
import { clearStoredToken, setStoredToken } from '@/lib/auth-token';
import {
  RETRY_INTERVAL_MS,
  SLOW_REQUEST_MS,
  useSetListView,
  useWantListView,
} from '@/lib/hooks/use-saved-list';
import { getPublicSet } from '@/lib/public-sets-api';
import { keepShells, saveShell } from '@/lib/pwa/service-worker';
import { createQueryClient } from '@/lib/query-client';
import { readSetList, readWantList, saveSetList, saveWantList } from '@/lib/saved-lists';
import { getSetGaps, getWantList } from '@/lib/user-sets-api';

vi.mock('@/lib/user-sets-api', () => ({ getWantList: vi.fn(), getSetGaps: vi.fn() }));
vi.mock('@/lib/public-sets-api', () => ({ getPublicSet: vi.fn(), getPublicSets: vi.fn() }));
vi.mock('@/lib/pwa/service-worker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pwa/service-worker')>()),
  saveShell: vi.fn(),
  keepShells: vi.fn(),
}));

const getWantListMock = vi.mocked(getWantList);
const getSetGapsMock = vi.mocked(getSetGaps);
const getPublicSetMock = vi.mocked(getPublicSet);
const saveShellMock = vi.mocked(saveShell);
const keepShellsMock = vi.mocked(keepShells);

const NOW = new Date(2026, 9, 1, 12, 0, 0).getTime();
const T0 = new Date(2026, 8, 20, 9, 5, 0).getTime();

function signIn(accountId: string) {
  const payload = btoa(JSON.stringify({ sub: accountId })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
}

function makeCoin(id: string, year: number): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year,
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

function wants(setCount: number): WantListResponse {
  return { setCount, missing: [{ coin: makeCoin('c1', 1914), sets: [{ id: 'a', name: 'A' }] }], upgrades: [] };
}

function gaps(setId: string, totalCount: number): GapViewResponse {
  return {
    setId,
    ownedCount: 0,
    totalCount,
    completionPercent: 0,
    minGrade: null,
    slots: [{ id: 's1', position: 0, coin: makeCoin('c1', 1914), owned: false, grade: null }],
  };
}

function setDetail(id: string, name: string): UserSetDetail {
  return {
    id,
    userId: 'user-1',
    name,
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    coins: [],
  };
}

const offlineError = () => new TypeError('Failed to fetch');
const never = () => new Promise<never>(() => {});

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
}

async function renderWantView() {
  const view = renderHook(() => useWantListView(), { wrapper });
  await advance();
  return view;
}

async function renderSetView(id = 'set-a') {
  const view = renderHook(() => useSetListView(id), { wrapper });
  await advance();
  return view;
}

beforeEach(() => {
  localStorage.clear();
  signIn('user-1');
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  queryClient = createQueryClient();
  getWantListMock.mockReset();
  getSetGapsMock.mockReset();
  getPublicSetMock.mockReset();
  saveShellMock.mockReset();
  saveShellMock.mockResolvedValue(undefined);
  keepShellsMock.mockReset();
  keepShellsMock.mockResolvedValue(undefined);
});

afterEach(() => {
  queryClient.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
});

it('uses a 5 second slow limit and a 30 second retry', () => {
  expect(SLOW_REQUEST_MS).toBe(5000);
  expect(RETRY_INTERVAL_MS).toBe(30000);
});

describe('useWantListView: online', () => {
  it('is ready with no notice, saves the copy and then the page shell', async () => {
    getWantListMock.mockResolvedValue(wants(3));

    const { result } = await renderWantView();

    expect(result.current.status).toBe('ready');
    expect(result.current.data).toEqual(wants(3));
    expect(result.current.notice).toBeNull();
    expect(readWantList()?.data.setCount).toBe(3);
    expect(readWantList()?.savedAt).toBeGreaterThanOrEqual(NOW);
    expect(readWantList()?.savedAt).toBeLessThan(NOW + 100);
    expect(saveShellMock).toHaveBeenCalledWith('/want-list', '1|en|system');
  });

  it('does not save for another account when the answer arrives after sign-out', async () => {
    let resolve!: (value: WantListResponse) => void;
    getWantListMock.mockReturnValue(new Promise<WantListResponse>((r) => (resolve = r)));
    await renderWantView();

    clearStoredToken();
    signIn('user-2');
    await act(async () => resolve(wants(3)));
    await advance();

    expect(readWantList()).toBeNull();
    signIn('user-1');
    expect(readWantList()).toBeNull();
    expect(saveShellMock).not.toHaveBeenCalled();
  });

  it('still shows the list, and saves no shell, when the copy cannot be written', async () => {
    getWantListMock.mockResolvedValue(wants(3));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });

    const { result } = await renderWantView();

    expect(result.current.status).toBe('ready');
    expect(result.current.data?.setCount).toBe(3);
    expect(saveShellMock).not.toHaveBeenCalled();
  });
});

describe('useWantListView: no connection', () => {
  it('shows the saved copy at once when offline from the start', async () => {
    saveWantList(wants(2), T0);
    goOffline();
    getWantListMock.mockRejectedValue(offlineError());

    const { result } = await renderWantView();

    expect(getWantListMock).toHaveBeenCalled();
    expect(result.current.status).toBe('ready');
    expect(result.current.data?.setCount).toBe(2);
    expect(result.current.notice).toEqual({ offline: true, savedAt: T0 });
  });

  it('says not saved when offline with no copy', async () => {
    goOffline();
    getWantListMock.mockRejectedValue(offlineError());

    const { result } = await renderWantView();

    expect(result.current.status).toBe('not-saved');
    expect(result.current.data).toBeUndefined();
    expect(result.current.notice).toBeNull();
  });

  it.each([
    ['a failed fetch', offlineError()],
    ['a 500', new ApiError(500, 'x')],
  ])('shows the saved copy as not refreshed after %s while online', async (_label, error) => {
    saveWantList(wants(2), T0);
    getWantListMock.mockRejectedValue(error);

    const { result } = await renderWantView();

    expect(result.current.status).toBe('ready');
    expect(result.current.notice).toEqual({ offline: false, savedAt: T0 });
  });

  it('keeps the normal error for a 500 with no copy', async () => {
    getWantListMock.mockRejectedValue(new ApiError(500, 'x'));

    const { result } = await renderWantView();

    expect(result.current.status).toBe('error');
  });

  it('shows the error, not the saved copy, for a 4xx', async () => {
    saveWantList(wants(2), T0);
    getWantListMock.mockRejectedValue(new ApiError(403, 'x'));

    const { result } = await renderWantView();

    expect(result.current.status).toBe('error');
    expect(result.current.data).toBeUndefined();
    expect(readWantList()?.savedAt).toBe(T0);
  });

  it('keeps the list on screen when a refetch fails, and drops it on a 4xx refetch', async () => {
    getWantListMock.mockResolvedValueOnce(wants(3));
    const { result } = await renderWantView();
    const loadedAt = readWantList()?.savedAt;

    getWantListMock.mockRejectedValueOnce(offlineError());
    await act(async () => {
      void result.current.retry();
    });
    await advance(1000);

    expect(result.current.status).toBe('ready');
    expect(result.current.data?.setCount).toBe(3);
    expect(result.current.notice).toEqual({ offline: false, savedAt: loadedAt });

    getWantListMock.mockRejectedValueOnce(new ApiError(403, 'x'));
    await act(async () => {
      void result.current.retry();
    });
    await advance(1000);

    expect(result.current.status).toBe('error');
  });
});

describe('useWantListView: slow server', () => {
  it('shows the saved copy after 5 seconds, then swaps in the fresh data without cancelling', async () => {
    saveWantList(wants(2), T0);
    let resolve!: (value: WantListResponse) => void;
    getWantListMock.mockReturnValue(new Promise<WantListResponse>((r) => (resolve = r)));
    const { result } = await renderWantView();

    await advance(4900);
    expect(result.current.status).toBe('loading');
    await advance(200);
    expect(result.current.status).toBe('ready');
    expect(result.current.notice).toEqual({ offline: false, savedAt: T0 });

    await act(async () => resolve(wants(7)));
    await advance();

    expect(getWantListMock).toHaveBeenCalledTimes(1);
    expect(result.current.data?.setCount).toBe(7);
    expect(result.current.notice).toBeNull();
    expect(readWantList()?.data.setCount).toBe(7);
  });

  it('keeps loading past 5 seconds when there is no copy', async () => {
    getWantListMock.mockReturnValue(never());
    const { result } = await renderWantView();

    await advance(8000);

    expect(result.current.status).toBe('loading');
  });
});

describe('useWantListView: keeps trying', () => {
  it('retries every 30 seconds and replaces the message with the list', async () => {
    getWantListMock.mockRejectedValueOnce(offlineError()).mockResolvedValue(wants(4));
    const { result } = await renderWantView();
    expect(result.current.status).toBe('not-saved');

    await advance(29_000);
    expect(getWantListMock).toHaveBeenCalledTimes(1);
    await advance(2000);

    expect(getWantListMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('ready');
    expect(result.current.notice).toBeNull();
  });

  it('retries at once when the browser is back online', async () => {
    saveWantList(wants(2), T0);
    getWantListMock.mockRejectedValueOnce(offlineError()).mockResolvedValue(wants(4));
    const { result } = await renderWantView();
    expect(result.current.notice).not.toBeNull();

    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await advance();

    expect(result.current.data?.setCount).toBe(4);
    expect(result.current.notice).toBeNull();
  });

  it('keeps the error on screen while a retry is running', async () => {
    getWantListMock.mockRejectedValueOnce(new ApiError(500, 'x')).mockReturnValue(never());
    const { result } = await renderWantView();
    expect(result.current.status).toBe('error');

    await advance(RETRY_INTERVAL_MS + 1000);

    expect(getWantListMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('error');
  });

  it('keeps the not-saved message on screen while a retry is running', async () => {
    getWantListMock.mockRejectedValueOnce(offlineError()).mockReturnValue(never());
    const { result } = await renderWantView();

    await advance(RETRY_INTERVAL_MS + 1000);

    expect(getWantListMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('not-saved');
  });

  it('does not retry on the timer while the page is hidden', async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    getWantListMock.mockRejectedValue(offlineError());
    await renderWantView();

    await advance(95_000);

    expect(getWantListMock).toHaveBeenCalledTimes(1);
  });

  it('switches the notice when the online state changes', async () => {
    saveWantList(wants(2), T0);
    getWantListMock.mockRejectedValue(offlineError());
    const { result } = await renderWantView();
    expect(result.current.notice?.offline).toBe(false);

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await act(async () => {
      window.dispatchEvent(new Event('offline'));
    });
    await advance();

    expect(result.current.notice?.offline).toBe(true);
  });
});

describe('useSetListView', () => {
  beforeEach(() => {
    getPublicSetMock.mockResolvedValue(setDetail('set-a', 'Wheat Cents'));
    getSetGapsMock.mockResolvedValue(gaps('set-a', 4));
  });

  it('saves the gaps and the name together, then the page shell', async () => {
    const { result } = await renderSetView();

    expect(result.current.status).toBe('ready');
    expect(result.current.data?.name).toBe('Wheat Cents');
    expect(result.current.data?.gaps.totalCount).toBe(4);
    expect(readSetList('set-a')?.data.name).toBe('Wheat Cents');
    expect(readSetList('set-a')?.data.gaps.totalCount).toBe(4);
    expect(saveShellMock).toHaveBeenCalledWith('/sets/set-a/missing', '1|en|system');
  });

  it('leaves the previous copy when only one of the two requests succeeds', async () => {
    saveSetList('set-a', { name: 'Old name', gaps: gaps('set-a', 9) }, T0);
    getPublicSetMock.mockRejectedValue(offlineError());

    const { result } = await renderSetView();

    expect(readSetList('set-a')?.data.gaps.totalCount).toBe(9);
    expect(readSetList('set-a')?.savedAt).toBe(T0);
    expect(result.current.status).toBe('ready');
    expect(result.current.data?.name).toBe('Old name');
    expect(result.current.notice).toEqual({ offline: false, savedAt: T0 });
  });

  it('counts viewing a saved copy as opening it, without changing when it was saved', async () => {
    saveSetList('set-a', { name: 'Old name', gaps: gaps('set-a', 9) }, T0);
    goOffline();
    getPublicSetMock.mockRejectedValue(offlineError());
    getSetGapsMock.mockRejectedValue(offlineError());
    vi.setSystemTime(NOW + 100_000);

    const { result } = await renderSetView();

    expect(result.current.status).toBe('ready');
    expect(readSetList('set-a')?.openedAt).toBeGreaterThanOrEqual(NOW + 100_000);
    expect(readSetList('set-a')?.savedAt).toBe(T0);
  });

  it.each(['set', 'gaps'])('shows the error and deletes the copy on a 404 from the %s request', async (which) => {
    saveSetList('set-a', { name: 'Old', gaps: gaps('set-a', 9) }, T0);
    const failing = which === 'set' ? getPublicSetMock : getSetGapsMock;
    failing.mockRejectedValue(new ApiError(404, 'Not found'));

    const { result } = await renderSetView();

    expect(result.current.status).toBe('error');
    expect(readSetList('set-a')).toBeNull();
  });

  it('keeps the copy on a 403, and lets a client failure win over a lost connection', async () => {
    saveSetList('set-a', { name: 'Old', gaps: gaps('set-a', 9) }, T0);
    getPublicSetMock.mockRejectedValue(new ApiError(403, 'Forbidden'));
    getSetGapsMock.mockRejectedValue(offlineError());

    const { result } = await renderSetView();

    expect(result.current.status).toBe('error');
    expect(readSetList('set-a')?.savedAt).toBe(T0);
  });

  it('removes the shell of a set evicted by the 21st', async () => {
    for (let i = 0; i < 20; i += 1) {
      vi.setSystemTime(NOW - 100_000 + i);
      saveSetList(`s${i}`, { name: `S${i}`, gaps: gaps(`s${i}`, 1) }, T0);
    }
    vi.setSystemTime(NOW);

    await renderSetView();

    expect(readSetList('s0')).toBeNull();
    const kept = keepShellsMock.mock.calls.at(-1)?.[0] ?? [];
    expect(kept).toContain('/sets/s1/missing');
    expect(kept).toContain('/sets/set-a/missing');
    expect(kept).not.toContain('/sets/s0/missing');
  });
});
