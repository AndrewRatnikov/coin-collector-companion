/**
 * Tests for: useCollectionMelt and the invalidation of its query
 * Contract source: runs/run_20261221_212338/plan.md § Interface Contract → Web: hooks; Approach §5 (query key)
 * Covers criteria: #12 (totals from GET /collection/melt), #14 (totals follow ownership changes) (from prd.md)
 *
 * CONTRACT_GAPs: none
 *
 * The collection API modules are mocked with vi.mock, so no request is made. The real hooks run inside a
 * QueryClientProvider with retries off.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CollectionMelt, ImportConfirmResponse } from '@coin-collector/shared';
import { getCollection, getCollectionMelt, setOwnership, setOwnershipBulk } from '@/lib/collection-api';
import { confirmImport } from '@/lib/collection-import-api';
import { useConfirmImport } from '@/lib/hooks/use-collection-import';
import { COLLECTION_MELT_KEY, useCollectionMelt } from '@/lib/hooks/use-collection-melt';
import { useBulkSetOwnership, useSetOwnership } from '@/lib/hooks/use-collection';

vi.mock('@/lib/collection-api', () => ({
  getCollection: vi.fn(),
  getCollectionMelt: vi.fn(),
  setOwnership: vi.fn(),
  setOwnershipBulk: vi.fn(),
}));

vi.mock('@/lib/collection-import-api', () => ({
  previewImport: vi.fn(),
  confirmImport: vi.fn(),
}));

const getCollectionMock = vi.mocked(getCollection);
const getCollectionMeltMock = vi.mocked(getCollectionMelt);
const setOwnershipMock = vi.mocked(setOwnership);
const setOwnershipBulkMock = vi.mocked(setOwnershipBulk);
const confirmImportMock = vi.mocked(confirmImport);

const MELT: CollectionMelt = {
  silver: {
    totalUsd: 69.61,
    spot: { pricePerOztUsd: 30, fetchedAt: '2026-12-21T06:00:01.000Z', stale: false },
  },
  gold: { totalUsd: 0, spot: null },
  totalUsd: 69.61,
};

const OTHER_MELT: CollectionMelt = {
  silver: {
    totalUsd: 23.2,
    spot: { pricePerOztUsd: 30, fetchedAt: '2026-12-21T06:00:01.000Z', stale: false },
  },
  gold: { totalUsd: 0, spot: null },
  totalUsd: 23.2,
};

const CONFIRM_RESPONSE: ImportConfirmResponse = {
  requested: 1,
  created: 1,
  alreadyOwned: 0,
  submitted: 0,
  ownedExisting: 0,
  skipped: [],
};

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, wrapper };
}

beforeEach(() => {
  getCollectionMock.mockReset();
  getCollectionMeltMock.mockReset();
  setOwnershipMock.mockReset();
  setOwnershipBulkMock.mockReset();
  confirmImportMock.mockReset();
  getCollectionMock.mockResolvedValue([]);
});

describe('COLLECTION_MELT_KEY', () => {
  it('is ["collection-melt"], not under the ["collection"] prefix that the ownership hooks patch as an array', () => {
    expect([...COLLECTION_MELT_KEY]).toEqual(['collection-melt']);
    expect(COLLECTION_MELT_KEY[0]).not.toBe('collection');
  });
});

describe('useCollectionMelt', () => {
  it('loads the totals through getCollectionMelt', async () => {
    getCollectionMeltMock.mockResolvedValue(MELT);
    const { wrapper } = makeWrapper();

    const { result } = renderHook(() => useCollectionMelt(), { wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(getCollectionMeltMock).toHaveBeenCalledTimes(1);
    expect(result.current.data).toEqual(MELT);
  });

  it('returns what the API returned, whatever the totals are', async () => {
    getCollectionMeltMock.mockResolvedValue(OTHER_MELT);
    const { wrapper } = makeWrapper();

    const { result } = renderHook(() => useCollectionMelt(), { wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(result.current.data?.totalUsd).toBe(23.2);
    expect(result.current.data?.totalUsd).not.toBe(MELT.totalUsd);
  });

  it('reports an error when the request fails, with no data', async () => {
    getCollectionMeltMock.mockRejectedValue(new Error('boom'));
    const { wrapper } = makeWrapper();

    const { result } = renderHook(() => useCollectionMelt(), { wrapper });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(result.current.data).toBeUndefined();
  });

  it('stores its data under the exported key', async () => {
    getCollectionMeltMock.mockResolvedValue(MELT);
    const { queryClient, wrapper } = makeWrapper();

    const { result } = renderHook(() => useCollectionMelt(), { wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(queryClient.getQueryData([...COLLECTION_MELT_KEY])).toEqual(MELT);
  });
});

describe('invalidation of the totals', () => {
  it('useSetOwnership invalidates the totals query on success, and a mounted totals query refetches', async () => {
    getCollectionMeltMock.mockResolvedValueOnce(MELT).mockResolvedValueOnce(OTHER_MELT);
    setOwnershipMock.mockResolvedValue({ coinId: 'coin-1', owned: true, ownedAt: new Date() } as never);
    const { queryClient, wrapper } = makeWrapper();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const melt = renderHook(() => useCollectionMelt(), { wrapper });
    await waitFor(() => {
      expect(melt.result.current.data).toEqual(MELT);
    });
    const mutation = renderHook(() => useSetOwnership(), { wrapper });
    mutation.result.current.mutate({ coinId: 'coin-1', owned: true });

    await waitFor(() => {
      expect(mutation.result.current.isSuccess).toBe(true);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: [...COLLECTION_MELT_KEY] });
    await waitFor(() => {
      expect(melt.result.current.data).toEqual(OTHER_MELT);
    });
    expect(getCollectionMeltMock).toHaveBeenCalledTimes(2);
  });

  it('useBulkSetOwnership invalidates the totals query on success', async () => {
    setOwnershipBulkMock.mockResolvedValue({ coinIds: ['coin-1', 'coin-2'], owned: true } as never);
    const { queryClient, wrapper } = makeWrapper();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useBulkSetOwnership(), { wrapper });
    result.current.mutate({ coinIds: ['coin-1', 'coin-2'], owned: true });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: [...COLLECTION_MELT_KEY] });
  });

  it('useConfirmImport invalidates the totals query on success', async () => {
    confirmImportMock.mockResolvedValue(CONFIRM_RESPONSE);
    const { queryClient, wrapper } = makeWrapper();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useConfirmImport(), { wrapper });
    result.current.mutate({ coinIds: ['coin-1'] });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: [...COLLECTION_MELT_KEY] });
  });

  it('the optimistic patch of the collection never touches the totals object while a save is pending', async () => {
    setOwnershipMock.mockReturnValue(new Promise(() => undefined));
    const { queryClient, wrapper } = makeWrapper();
    queryClient.setQueryData([...COLLECTION_MELT_KEY], MELT);

    const { result } = renderHook(() => useSetOwnership(), { wrapper });
    result.current.mutate({ coinId: 'coin-1', owned: true });

    await waitFor(() => {
      expect(result.current.isPending).toBe(true);
    });
    expect(queryClient.getQueryData([...COLLECTION_MELT_KEY])).toBe(MELT);
  });
});
