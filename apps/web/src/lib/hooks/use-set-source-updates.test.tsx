/**
 * Tests for: use-set-source-updates hooks (setSourceUpdatesKey, useSetSourceUpdates, useApplySetSourceUpdates)
 * Contract source: runs/run_20261207_224401/plan.md § Interface Contract → Web hooks: use-set-source-updates.ts
 * Covers criteria: #18 (query key, enabled only with an id), #20 (success: cache set to the returned list,
 *                  invalidates ['user-sets'] and ['public-sets', id]), #21 (error: refetch the list),
 *                  #22 (the key sits under ['user-sets'], so the existing invalidation reaches it)
 *                  (from runs/run_20261207_224401/prd.md)
 *
 * CONTRACT_GAPs: none
 *
 * The API module is mocked (vi.mock) so no network call is made; the hooks run against a real QueryClient.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, SetSourceUpdates } from '@coin-collector/shared';
import { ApiError } from '@/lib/api-client';
import {
  setSourceUpdatesKey,
  useApplySetSourceUpdates,
  useSetSourceUpdates,
} from '@/lib/hooks/use-set-source-updates';
import { applySetSourceUpdates, getSetSourceUpdates } from '@/lib/user-sets-api';

vi.mock('@/lib/user-sets-api', () => ({
  getSetSourceUpdates: vi.fn(),
  applySetSourceUpdates: vi.fn(),
}));

const getSetSourceUpdatesMock = vi.mocked(getSetSourceUpdates);
const applySetSourceUpdatesMock = vi.mocked(applySetSourceUpdates);

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  function wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, wrapper };
}

function makeCoin(id: string, variety: string): CatalogCoin {
  return {
    id,
    country: 'Ukraine',
    denomination: '10 Hryvnias',
    year: 2025,
    mintMark: '',
    variety,
    name: 'Ukraine Commemorative 10 Hryvnias',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

const LVIV = makeCoin('coin-lviv', 'We Are Strong. We Are Together: Lviv Oblast');
const TERNOPIL = makeCoin('coin-ternopil', 'We Are Strong. We Are Together: Ternopil Oblast');
const SOURCE = { type: 'canonical' as const, id: 'canon-1', name: 'We Are Strong. We Are Together' };

const TWO_NEW: SetSourceUpdates = { source: SOURCE, coins: [LVIV, TERNOPIL] };
const ONE_NEW: SetSourceUpdates = { source: SOURCE, coins: [TERNOPIL] };

describe('setSourceUpdatesKey', () => {
  it('is [user-sets, id, source-updates] for the given id', () => {
    expect(setSourceUpdatesKey('set-1')).toEqual(['user-sets', 'set-1', 'source-updates']);
    expect(setSourceUpdatesKey('set-2')).toEqual(['user-sets', 'set-2', 'source-updates']);
  });

  it('sits under the user-sets prefix so ["user-sets"] invalidations reach it, and is not a gaps key', () => {
    const key = setSourceUpdatesKey('set-1');
    expect(key[0]).toBe('user-sets');
    expect(key[2]).not.toBe('gaps');
  });
});

describe('useSetSourceUpdates', () => {
  beforeEach(() => {
    getSetSourceUpdatesMock.mockReset();
    applySetSourceUpdatesMock.mockReset();
  });

  it('fetches the list for the set id and caches it under the key', async () => {
    getSetSourceUpdatesMock.mockResolvedValue(TWO_NEW);
    const { queryClient, wrapper } = makeWrapper();

    const { result } = renderHook(() => useSetSourceUpdates('set-1'), { wrapper });

    await waitFor(() => {
      expect(result.current.data).toEqual(TWO_NEW);
    });
    expect(getSetSourceUpdatesMock).toHaveBeenCalledWith('set-1');
    expect(queryClient.getQueryData(setSourceUpdatesKey('set-1'))).toEqual(TWO_NEW);
  });

  it('does not fetch while the id is empty', async () => {
    getSetSourceUpdatesMock.mockResolvedValue(TWO_NEW);
    const { wrapper } = makeWrapper();

    const { result } = renderHook(() => useSetSourceUpdates(''), { wrapper });

    await act(async () => {
      await Promise.resolve();
    });
    expect(getSetSourceUpdatesMock).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();
  });

  it('reports an error when the request fails', async () => {
    getSetSourceUpdatesMock.mockRejectedValue(new ApiError(500, 'boom'));
    const { wrapper } = makeWrapper();

    const { result } = renderHook(() => useSetSourceUpdates('set-1'), { wrapper });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(result.current.data).toBeUndefined();
  });

  it('refetches when ["user-sets"] is invalidated (what usePatchSetCoins does on settle)', async () => {
    getSetSourceUpdatesMock.mockResolvedValueOnce(TWO_NEW).mockResolvedValueOnce(ONE_NEW);
    const { queryClient, wrapper } = makeWrapper();

    const { result } = renderHook(() => useSetSourceUpdates('set-1'), { wrapper });
    await waitFor(() => {
      expect(result.current.data).toEqual(TWO_NEW);
    });

    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['user-sets'] });
    });

    await waitFor(() => {
      expect(result.current.data).toEqual(ONE_NEW);
    });
    expect(getSetSourceUpdatesMock).toHaveBeenCalledTimes(2);
  });
});

describe('useApplySetSourceUpdates', () => {
  beforeEach(() => {
    getSetSourceUpdatesMock.mockReset();
    applySetSourceUpdatesMock.mockReset();
  });

  it('sends the body for the set id', async () => {
    applySetSourceUpdatesMock.mockResolvedValue(ONE_NEW);
    const { wrapper } = makeWrapper();

    const { result } = renderHook(() => useApplySetSourceUpdates('set-1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ dismiss: ['coin-lviv'] });
    });

    expect(applySetSourceUpdatesMock).toHaveBeenCalledTimes(1);
    expect(applySetSourceUpdatesMock.mock.calls[0][0]).toBe('set-1');
    expect(applySetSourceUpdatesMock.mock.calls[0][1]).toEqual({ dismiss: ['coin-lviv'] });
  });

  it('on success writes the returned list into the cache and invalidates the same caches as usePatchSetCoins', async () => {
    applySetSourceUpdatesMock.mockResolvedValue(ONE_NEW);
    const { queryClient, wrapper } = makeWrapper();
    queryClient.setQueryData(setSourceUpdatesKey('set-1'), TWO_NEW);
    const setDataSpy = vi.spyOn(queryClient, 'setQueryData');
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useApplySetSourceUpdates('set-1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ add: ['coin-lviv'] });
    });

    expect(setDataSpy).toHaveBeenCalledWith(['user-sets', 'set-1', 'source-updates'], ONE_NEW);
    expect(queryClient.getQueryData(setSourceUpdatesKey('set-1'))).toEqual(ONE_NEW);
    const invalidatedKeys = invalidateSpy.mock.calls.map((call) => call[0]?.queryKey);
    expect(invalidatedKeys).toContainEqual(['user-sets']);
    expect(invalidatedKeys).toContainEqual(['public-sets', 'set-1']);
  });

  it('writes whatever list the server returned (empty list differs from one coin)', async () => {
    const empty: SetSourceUpdates = { source: SOURCE, coins: [] };
    applySetSourceUpdatesMock.mockResolvedValue(empty);
    const { queryClient, wrapper } = makeWrapper();
    queryClient.setQueryData(setSourceUpdatesKey('set-9'), TWO_NEW);

    const { result } = renderHook(() => useApplySetSourceUpdates('set-9'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ add: ['coin-lviv', 'coin-ternopil'] });
    });

    expect(queryClient.getQueryData(setSourceUpdatesKey('set-9'))).toEqual(empty);
    expect(queryClient.getQueryData(setSourceUpdatesKey('set-1'))).toBeUndefined();
  });

  it('on error does not write the cache and invalidates only the source-updates key (refetch the list)', async () => {
    applySetSourceUpdatesMock.mockRejectedValue(new ApiError(400, 'Only coins newly added to this set’s source'));
    const { queryClient, wrapper } = makeWrapper();
    queryClient.setQueryData(setSourceUpdatesKey('set-1'), TWO_NEW);
    const setDataSpy = vi.spyOn(queryClient, 'setQueryData');
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useApplySetSourceUpdates('set-1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ add: ['coin-lviv'] }).catch(() => undefined);
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(setDataSpy).not.toHaveBeenCalled();
    const invalidatedKeys = invalidateSpy.mock.calls.map((call) => call[0]?.queryKey);
    expect(invalidatedKeys).toContainEqual(['user-sets', 'set-1', 'source-updates']);
    expect(invalidatedKeys).not.toContainEqual(['user-sets']);
    expect(invalidatedKeys).not.toContainEqual(['public-sets', 'set-1']);
  });

  it('on error an observed list is fetched again', async () => {
    getSetSourceUpdatesMock.mockResolvedValueOnce(TWO_NEW).mockResolvedValueOnce(ONE_NEW);
    applySetSourceUpdatesMock.mockRejectedValue(new ApiError(400, 'stale'));
    const { wrapper } = makeWrapper();

    const { result } = renderHook(
      () => ({ query: useSetSourceUpdates('set-1'), apply: useApplySetSourceUpdates('set-1') }),
      { wrapper },
    );
    await waitFor(() => {
      expect(result.current.query.data).toEqual(TWO_NEW);
    });

    await act(async () => {
      await result.current.apply.mutateAsync({ add: ['coin-lviv'] }).catch(() => undefined);
    });

    await waitFor(() => {
      expect(result.current.query.data).toEqual(ONE_NEW);
    });
    expect(getSetSourceUpdatesMock).toHaveBeenCalledTimes(2);
  });
});
