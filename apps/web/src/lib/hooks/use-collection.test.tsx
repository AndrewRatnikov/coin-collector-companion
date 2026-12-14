/**
 * Tests for: use-collection hooks
 * Contract source: runs/run_20260721_171115/plan.md § Interface Contract → Module: use-collection.ts (CREATE)
 *                   runs/run_20261018_105617/plan.md § Interface Contract → Module: use-collection.ts (unchanged)
 *                   runs/run_20261120_215525/plan.md § Interface Contract → Optimistic patching (no code change)
 *                   runs/run_20261212_220243/plan.md § Interface Contract → Web lib: collection API and hooks
 * Covers criteria: #3, #6, #8 (from prd.md); #10 (from run_20261018_105617's prd.md);
 *                  #3 (run_20261120_215525: the wants cache is never patched, only invalidated)
 *                  #14 (run_20261212_220243: useSetGrade is gone; useSaveCoinDetails never patches the wants cache)
 * Fixture-only change (run_20261203_215929): COIN spreads NO_COIN_PHOTOS.
 *
 * run_20261212_220243: `useSetGrade` is removed, so its import and the "grade save is pending" test go; the
 * wants-cache test is rewritten for `useSaveCoinDetails` (not optimistic: the wants and gap data stay the same
 * references while the save runs; the wants query is invalidated afterwards). The onSettled option now gets a
 * third argument (the response), so the two onSettled tests read the first two arguments from mock.calls.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import * as useCollectionModule from '@/lib/hooks/use-collection';
import {
  useBulkSetOwnership,
  useCollection,
  useSaveCoinDetails,
  useSetOwnership,
} from '@/lib/hooks/use-collection';
import { getCollection, setOwnership, setOwnershipBulk } from '@/lib/collection-api';
import { ApiError } from '@/lib/api-client';

vi.mock('@/lib/collection-api', () => ({
  getCollection: vi.fn(),
  setOwnership: vi.fn(),
  setOwnershipBulk: vi.fn(),
}));

const getCollectionMock = vi.mocked(getCollection);
const setOwnershipMock = vi.mocked(setOwnership);
const setOwnershipBulkMock = vi.mocked(setOwnershipBulk);

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, wrapper };
}

const COIN = {
  id: 'coin-1',
  country: 'USA',
  denomination: '1 Cent',
  year: 1909,
  mintMark: 'S',
  variety: '',
  name: 'Lincoln Wheat Cent',
  ...NO_COIN_PHOTOS,
  diameterMm: null,
  weightG: null,
  thicknessMm: null,
  material: null,
  mintage: null,
  isKeyDate: false,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const OWNERSHIP_ITEM = { coinId: 'coin-1', coin: COIN, ownedAt: new Date('2026-01-02T00:00:00.000Z') };

describe('use-collection hooks', () => {
  beforeEach(() => {
    getCollectionMock.mockReset();
    setOwnershipMock.mockReset();
    setOwnershipBulkMock.mockReset();
  });

  describe('run_20261212_220243 criterion 24: useSetGrade is gone', () => {
    it('does not export useSetGrade, and exports useSaveCoinDetails', () => {
      expect((useCollectionModule as Record<string, unknown>).useSetGrade).toBeUndefined();
      expect(typeof useCollectionModule.useSaveCoinDetails).toBe('function');
    });
  });

  describe('criterion 6: useCollection wraps getCollection', () => {
    it('calls getCollection with the given filters and exposes the resolved data', async () => {
      getCollectionMock.mockResolvedValue([OWNERSHIP_ITEM] as never);
      const { wrapper } = makeWrapper();

      const { result } = renderHook(() => useCollection({ country: 'USA' }), { wrapper });

      await waitFor(() => {
        expect(result.current.data).toEqual([OWNERSHIP_ITEM]);
      });
      expect(getCollectionMock).toHaveBeenCalledWith({ country: 'USA' });
    });

    it('calls getCollection with no filters when none are given', async () => {
      getCollectionMock.mockResolvedValue([] as never);
      const { wrapper } = makeWrapper();

      renderHook(() => useCollection(), { wrapper });

      await waitFor(() => {
        expect(getCollectionMock).toHaveBeenCalledWith({});
      });
    });

    it('does not call getCollection when enabled is false', async () => {
      const { wrapper } = makeWrapper();
      const { result } = renderHook(() => useCollection({}, { enabled: false }), { wrapper });

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(getCollectionMock).not.toHaveBeenCalled();
      expect(result.current.fetchStatus).toBe('idle');
    });
  });

  describe('criterion 3/8: useSetOwnership calls setOwnership with an explicit owned value and invalidates both the user-sets and collection query prefixes', () => {
    it('calls setOwnership with { coinId, owned } exactly as given', async () => {
      setOwnershipMock.mockResolvedValue({ coinId: 'coin-1', owned: true, ownedAt: new Date() } as never);
      const { wrapper } = makeWrapper();

      const { result } = renderHook(() => useSetOwnership(), { wrapper });
      result.current.mutate({ coinId: 'coin-1', owned: true });

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });
      expect(setOwnershipMock).toHaveBeenCalledWith('coin-1', true);
    });

    it('invalidates the ["user-sets"] prefix on success (so every mounted set gap-view refetches, not just one)', async () => {
      setOwnershipMock.mockResolvedValue({ coinId: 'coin-1', owned: false, ownedAt: null } as never);
      const { queryClient, wrapper } = makeWrapper();
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

      const { result } = renderHook(() => useSetOwnership(), { wrapper });
      result.current.mutate({ coinId: 'coin-1', owned: false });

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['user-sets'] });
    });

    it('invalidates the ["collection"] prefix on success', async () => {
      setOwnershipMock.mockResolvedValue({ coinId: 'coin-1', owned: true, ownedAt: new Date() } as never);
      const { queryClient, wrapper } = makeWrapper();
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

      const { result } = renderHook(() => useSetOwnership(), { wrapper });
      result.current.mutate({ coinId: 'coin-1', owned: true });

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['collection'] });
    });
  });

  describe('run_20261018_105617 criterion 10: ownership changes refresh the My sets queries', () => {
    const LIST = [{ id: 'set-1', ownedCount: 1, totalCount: 3, firstMissing: 'Odesa Oblast' }];
    const SUMMARY = { uniqueMissingCount: 2, collectionCount: 1, suggestedSet: null };

    it('marks both the ["user-sets"] list and the ["user-sets", "summary"] query invalidated after a toggle', async () => {
      setOwnershipMock.mockResolvedValue({ coinId: 'coin-1', owned: true, ownedAt: new Date() } as never);
      const { queryClient, wrapper } = makeWrapper();
      queryClient.setQueryData(['user-sets'], LIST);
      queryClient.setQueryData(['user-sets', 'summary'], SUMMARY);
      expect(queryClient.getQueryState(['user-sets'])?.isInvalidated).toBe(false);
      expect(queryClient.getQueryState(['user-sets', 'summary'])?.isInvalidated).toBe(false);

      const { result } = renderHook(() => useSetOwnership(), { wrapper });
      result.current.mutate({ coinId: 'coin-1', owned: true });

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });
      expect(queryClient.getQueryState(['user-sets'])?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(['user-sets', 'summary'])?.isInvalidated).toBe(true);
    });

    it('refetches active list and summary queries after a toggle', async () => {
      setOwnershipMock.mockResolvedValue({ coinId: 'coin-1', owned: true, ownedAt: new Date() } as never);
      const { wrapper } = makeWrapper();
      const listFn = vi.fn().mockResolvedValue(LIST);
      const summaryFn = vi.fn().mockResolvedValue(SUMMARY);

      // Both queries are mounted, as on the dashboard.
      const { result } = renderHook(
        () => ({
          list: useQuery({ queryKey: ['user-sets'], queryFn: listFn }),
          summary: useQuery({ queryKey: ['user-sets', 'summary'], queryFn: summaryFn }),
          ownership: useSetOwnership(),
        }),
        { wrapper },
      );
      await waitFor(() => {
        expect(result.current.list.isSuccess).toBe(true);
        expect(result.current.summary.isSuccess).toBe(true);
      });
      expect(listFn).toHaveBeenCalledTimes(1);
      expect(summaryFn).toHaveBeenCalledTimes(1);

      result.current.ownership.mutate({ coinId: 'coin-1', owned: true });

      await waitFor(() => {
        expect(result.current.ownership.isSuccess).toBe(true);
      });
      expect(listFn).toHaveBeenCalledTimes(2);
      expect(summaryFn).toHaveBeenCalledTimes(2);
    });

    it('does not patch the summary as a gap view during the optimistic step', async () => {
      let finish!: () => void;
      setOwnershipMock.mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = () => resolve({ coinId: 'coin-1', owned: true, ownedAt: new Date() } as never);
          }),
      );
      const { queryClient, wrapper } = makeWrapper();
      queryClient.setQueryData(['user-sets', 'summary'], SUMMARY);

      const { result } = renderHook(() => useSetOwnership(), { wrapper });
      result.current.mutate({ coinId: 'coin-1', owned: true });

      await waitFor(() => {
        expect(setOwnershipMock).toHaveBeenCalled();
      });
      expect(queryClient.getQueryData(['user-sets', 'summary'])).toEqual(SUMMARY);

      finish();
      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });
    });

    it('also invalidates both queries after a bulk change', async () => {
      setOwnershipBulkMock.mockResolvedValue({ updated: 2 } as never);
      const { queryClient, wrapper } = makeWrapper();
      queryClient.setQueryData(['user-sets'], LIST);
      queryClient.setQueryData(['user-sets', 'summary'], SUMMARY);

      const { result } = renderHook(() => useBulkSetOwnership(), { wrapper });
      result.current.mutate({ coinIds: ['coin-1', 'coin-2'], owned: true });

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true);
      });
      expect(setOwnershipBulkMock).toHaveBeenCalledWith(['coin-1', 'coin-2'], true);
      expect(queryClient.getQueryState(['user-sets'])?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(['user-sets', 'summary'])?.isInvalidated).toBe(true);
    });
  });

  describe('run_20261120_215525 criterion 3: the combined want list cache is never patched, only invalidated', () => {
    const WANTS = {
      setCount: 1,
      missing: [{ coin: COIN, sets: [{ id: 'set-1', name: 'My Set' }] }],
      upgrades: [],
    };
    const GAPS = {
      setId: 'set-1',
      ownedCount: 0,
      totalCount: 1,
      completionPercent: 0,
      minGrade: null,
      slots: [{ id: 'usc-1', position: 0, coin: COIN, owned: false, grade: null }],
    };

    function pendingOwnership() {
      let finish!: () => void;
      setOwnershipMock.mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = () => resolve({ coinId: 'coin-1', owned: true, ownedAt: new Date() } as never);
          }),
      );
      return () => finish();
    }

    it('leaves the wants data as the same reference while a toggle is pending, but patches a real gap view', async () => {
      const finish = pendingOwnership();
      const { queryClient, wrapper } = makeWrapper();
      queryClient.setQueryData(['user-sets', 'wants'], WANTS);
      queryClient.setQueryData(['user-sets', 'set-1', 'gaps'], GAPS);

      const { result } = renderHook(() => useSetOwnership(), { wrapper });
      result.current.mutate({ coinId: 'coin-1', owned: true });
      await waitFor(() => expect(setOwnershipMock).toHaveBeenCalled());

      // control: the 3-part gaps key is patched optimistically ...
      await waitFor(() => {
        const gaps = queryClient.getQueryData<typeof GAPS>(['user-sets', 'set-1', 'gaps']);
        expect(gaps?.slots[0].owned).toBe(true);
      });
      // ... the 2-part wants key is not
      expect(queryClient.getQueryData(['user-sets', 'wants'])).toBe(WANTS);
      expect(queryClient.getQueryData(['user-sets', 'wants'])).toEqual(WANTS);

      finish();
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
    });

    it('marks the wants query invalidated after a toggle settles', async () => {
      setOwnershipMock.mockResolvedValue({ coinId: 'coin-1', owned: true, ownedAt: new Date() } as never);
      const { queryClient, wrapper } = makeWrapper();
      queryClient.setQueryData(['user-sets', 'wants'], WANTS);
      expect(queryClient.getQueryState(['user-sets', 'wants'])?.isInvalidated).toBe(false);

      const { result } = renderHook(() => useSetOwnership(), { wrapper });
      result.current.mutate({ coinId: 'coin-1', owned: true });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(queryClient.getQueryState(['user-sets', 'wants'])?.isInvalidated).toBe(true);
    });

    it('refetches an active wants query after a toggle', async () => {
      setOwnershipMock.mockResolvedValue({ coinId: 'coin-1', owned: true, ownedAt: new Date() } as never);
      const { wrapper } = makeWrapper();
      const wantsFn = vi.fn().mockResolvedValue(WANTS);

      const { result } = renderHook(
        () => ({
          wants: useQuery({ queryKey: ['user-sets', 'wants'], queryFn: wantsFn }),
          ownership: useSetOwnership(),
        }),
        { wrapper },
      );
      await waitFor(() => expect(result.current.wants.isSuccess).toBe(true));
      expect(wantsFn).toHaveBeenCalledTimes(1);

      result.current.ownership.mutate({ coinId: 'coin-1', owned: true });

      await waitFor(() => expect(result.current.ownership.isSuccess).toBe(true));
      expect(wantsFn).toHaveBeenCalledTimes(2);
    });

    it('does not patch the wants data during a bulk change, and invalidates it after', async () => {
      let finish!: () => void;
      setOwnershipBulkMock.mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = () => resolve({ updated: 1 } as never);
          }),
      );
      const { queryClient, wrapper } = makeWrapper();
      queryClient.setQueryData(['user-sets', 'wants'], WANTS);
      queryClient.setQueryData(['user-sets', 'set-1', 'gaps'], GAPS);

      const { result } = renderHook(() => useBulkSetOwnership(), { wrapper });
      result.current.mutate({ coinIds: ['coin-1'], owned: true });
      await waitFor(() => expect(setOwnershipBulkMock).toHaveBeenCalled());

      await waitFor(() => {
        const gaps = queryClient.getQueryData<typeof GAPS>(['user-sets', 'set-1', 'gaps']);
        expect(gaps?.slots[0].owned).toBe(true);
      });
      expect(queryClient.getQueryData(['user-sets', 'wants'])).toBe(WANTS);

      finish();
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(queryClient.getQueryState(['user-sets', 'wants'])?.isInvalidated).toBe(true);
    });

    it('does not patch the wants data or the gap view while a details save is pending, and invalidates the wants after', async () => {
      let finish!: () => void;
      setOwnershipMock.mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = () =>
              resolve({
                coinId: 'coin-1',
                owned: true,
                ownedAt: new Date(),
                grade: 'VF',
                quantity: 1,
                pricePaid: null,
                currency: null,
                note: null,
              } as never);
          }),
      );
      const { queryClient, wrapper } = makeWrapper();
      const ownedGaps = { ...GAPS, slots: [{ ...GAPS.slots[0], owned: true }] };
      queryClient.setQueryData(['user-sets', 'wants'], WANTS);
      queryClient.setQueryData(['user-sets', 'set-1', 'gaps'], ownedGaps);

      const { result } = renderHook(() => useSaveCoinDetails(), { wrapper });
      result.current.mutate({ coinId: 'coin-1', patch: { grade: 'VF' } });
      await waitFor(() => expect(setOwnershipMock).toHaveBeenCalledWith('coin-1', true, { grade: 'VF' }));

      // not optimistic: nothing changes before the answer
      expect(queryClient.getQueryData(['user-sets', 'wants'])).toBe(WANTS);
      expect(queryClient.getQueryData(['user-sets', 'set-1', 'gaps'])).toBe(ownedGaps);

      finish();
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(queryClient.getQueryState(['user-sets', 'wants'])?.isInvalidated).toBe(true);
    });
  });

  describe('onSettled option', () => {
    it('fires for every concurrent mutation with its own variables, not just the latest', async () => {
      let rejectFirst!: (err: unknown) => void;
      setOwnershipMock
        .mockImplementationOnce(() => new Promise((_resolve, reject) => (rejectFirst = reject)))
        .mockResolvedValueOnce({ coinId: 'coin-2', owned: true, ownedAt: new Date() } as never);
      const onSettled = vi.fn();
      const { wrapper } = makeWrapper();

      const { result } = renderHook(() => useSetOwnership({ onSettled }), { wrapper });
      result.current.mutate({ coinId: 'coin-1', owned: true });
      result.current.mutate({ coinId: 'coin-2', owned: true });

      await waitFor(() => {
        expect(onSettled).toHaveBeenCalledTimes(1);
      });
      expect(onSettled.mock.calls[0][0]).toBeNull();
      expect(onSettled.mock.calls[0][1]).toEqual({ coinId: 'coin-2', owned: true });
      expect(onSettled.mock.calls[0][2]).toMatchObject({ coinId: 'coin-2', owned: true });

      const error = new ApiError(500, 'Internal server error');
      rejectFirst(error);
      await waitFor(() => {
        expect(onSettled).toHaveBeenCalledTimes(2);
      });
      expect(onSettled.mock.calls[1][0]).toBe(error);
      expect(onSettled.mock.calls[1][1]).toEqual({ coinId: 'coin-1', owned: true });
      expect(onSettled.mock.calls[1][2]).toBeUndefined();
    });

    it('fires only after the invalidated queries have refetched', async () => {
      setOwnershipMock.mockResolvedValue({ coinId: 'coin-1', owned: true, ownedAt: new Date() } as never);
      const { queryClient, wrapper } = makeWrapper();
      let finishRefetch!: () => void;
      vi.spyOn(queryClient, 'invalidateQueries').mockImplementation(
        (filters) =>
          new Promise<void>((resolve) => {
            if ((filters as { queryKey: string[] }).queryKey[0] === 'user-sets') finishRefetch = resolve;
            else resolve();
          }),
      );
      const onSettled = vi.fn();

      const { result } = renderHook(() => useSetOwnership({ onSettled }), { wrapper });
      result.current.mutate({ coinId: 'coin-1', owned: true });

      await waitFor(() => {
        expect(finishRefetch).toBeDefined();
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(onSettled).not.toHaveBeenCalled();

      finishRefetch();
      await waitFor(() => {
        expect(onSettled).toHaveBeenCalledTimes(1);
      });
      expect(onSettled.mock.calls[0][0]).toBeNull();
      expect(onSettled.mock.calls[0][1]).toEqual({ coinId: 'coin-1', owned: true });
    });
  });
});
