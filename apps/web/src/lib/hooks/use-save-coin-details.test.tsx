/**
 * Tests for: useSaveCoinDetails (non-optimistic details save)
 * Contract source: plan.md § Interface Contract → Web lib: collection API and hooks
 * Covers criteria: #14, #2 (from prd.md)
 *
 * A real QueryClient is seeded with setQueryData, and only the network wrapper
 * (@/lib/collection-api) is mocked. Each request is a deferred promise so the tests can look at
 * the caches while the request is still in flight.
 *
 * CONTRACT_GAPS: none
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, GapViewResponse, OwnershipItem, SetOwnershipResponse } from '@coin-collector/shared';
import { useSaveCoinDetails } from '@/lib/hooks/use-collection';
import { getCollection, setOwnership } from '@/lib/collection-api';
import { ApiError } from '@/lib/api-client';
import { LAST_CURRENCY_STORAGE_KEY } from '@/lib/last-currency';

vi.mock('@/lib/collection-api', () => ({
  getCollection: vi.fn(),
  setOwnership: vi.fn(),
}));

const getCollectionMock = vi.mocked(getCollection);
const setOwnershipMock = vi.mocked(setOwnership);

function makeCoin(id: string, over: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year: 1909,
    mintMark: '',
    variety: '',
    name: 'Lincoln Wheat Cent',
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
    ...over,
  };
}

const COIN_1 = makeCoin('coin-1');
const COIN_2 = makeCoin('coin-2', { year: 1910 });

function makeGaps(): GapViewResponse {
  return {
    setId: 'set-1',
    ownedCount: 1,
    totalCount: 2,
    completionPercent: 50,
    minGrade: null,
    slots: [
      { id: 's1', position: 0, coin: COIN_1, owned: true, grade: 'F' },
      { id: 's2', position: 1, coin: COIN_2, owned: false, grade: null },
    ],
  };
}

function makeCollection(): OwnershipItem[] {
  return [
    { coinId: 'coin-1', coin: COIN_1, ownedAt: new Date('2026-01-02'), grade: 'F' },
    { coinId: 'coin-2', coin: COIN_2, ownedAt: new Date('2026-01-03'), grade: 'G' },
  ];
}

function answer(over: Partial<SetOwnershipResponse> = {}): SetOwnershipResponse {
  return {
    coinId: 'coin-1',
    owned: true,
    ownedAt: new Date('2026-01-02'),
    grade: 'F',
    quantity: 1,
    pricePaid: null,
    currency: null,
    note: null,
    ...over,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  function wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, wrapper };
}

beforeEach(() => {
  getCollectionMock.mockReset();
  setOwnershipMock.mockReset();
  localStorage.clear();
});

describe('useSaveCoinDetails: request', () => {
  it('calls setOwnership(coinId, true, patch)', async () => {
    setOwnershipMock.mockResolvedValue(answer({ quantity: 3 }));
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useSaveCoinDetails(), { wrapper });

    act(() => {
      result.current.mutate({ coinId: 'coin-1', patch: { quantity: 3, note: null } });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(setOwnershipMock).toHaveBeenCalledWith('coin-1', true, { quantity: 3, note: null });
  });
});

describe('useSaveCoinDetails: not optimistic', () => {
  it('leaves the caches alone while the request is running', async () => {
    const request = deferred<SetOwnershipResponse>();
    setOwnershipMock.mockReturnValue(request.promise);
    const { queryClient, wrapper } = makeWrapper();
    const collection = makeCollection();
    const gaps = makeGaps();
    queryClient.setQueryData(['collection', {}], collection);
    queryClient.setQueryData(['user-sets', 'set-1', 'gaps'], gaps);

    const { result } = renderHook(() => useSaveCoinDetails(), { wrapper });
    act(() => {
      result.current.mutate({ coinId: 'coin-1', patch: { grade: 'XF', quantity: 5 } });
    });
    await waitFor(() => expect(setOwnershipMock).toHaveBeenCalledTimes(1));

    expect(result.current.isPending).toBe(true);
    expect(queryClient.getQueryData(['collection', {}])).toBe(collection);
    expect(queryClient.getQueryData(['user-sets', 'set-1', 'gaps'])).toBe(gaps);

    request.resolve(answer({ grade: 'XF', quantity: 5 }));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it('leaves the caches alone on failure and reports the error', async () => {
    const request = deferred<SetOwnershipResponse>();
    setOwnershipMock.mockReturnValue(request.promise);
    const onSettled = vi.fn();
    const { queryClient, wrapper } = makeWrapper();
    const collection = makeCollection();
    queryClient.setQueryData(['collection', {}], collection);

    const { result } = renderHook(() => useSaveCoinDetails({ onSettled }), { wrapper });
    act(() => {
      result.current.mutate({ coinId: 'coin-1', patch: { quantity: 5 } });
    });
    await waitFor(() => expect(setOwnershipMock).toHaveBeenCalledTimes(1));

    const error = new ApiError(500, 'Internal server error');
    request.reject(error);
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(queryClient.getQueryData(['collection', {}])).toEqual(makeCollection());
    await waitFor(() =>
      expect(onSettled).toHaveBeenCalledWith(error, { coinId: 'coin-1', patch: { quantity: 5 } }),
    );
  });
});

describe('useSaveCoinDetails: success', () => {
  it('writes the server answer into the collection and gap caches', async () => {
    setOwnershipMock.mockResolvedValue(
      answer({ grade: 'VF', quantity: 4, pricePaid: '1450.00', currency: 'EUR', note: 'fair' }),
    );
    const { queryClient, wrapper } = makeWrapper();
    queryClient.setQueryData(['collection', {}], makeCollection());
    queryClient.setQueryData(['user-sets', 'set-1', 'gaps'], makeGaps());

    const { result } = renderHook(() => useSaveCoinDetails(), { wrapper });
    act(() => {
      result.current.mutate({ coinId: 'coin-1', patch: { grade: 'VF' } });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const items = queryClient.getQueryData<OwnershipItem[]>(['collection', {}]);
    expect(items?.[0]).toMatchObject({
      grade: 'VF',
      quantity: 4,
      pricePaid: '1450.00',
      currency: 'EUR',
      note: 'fair',
    });
    expect(items?.[1].grade).toBe('G');
    const gaps = queryClient.getQueryData<GapViewResponse>(['user-sets', 'set-1', 'gaps']);
    expect(gaps?.slots[0]).toMatchObject({ grade: 'VF', quantity: 4, hasDetails: true });
    expect(gaps?.slots[1].owned).toBe(false);
  });

  it('writes different values for a different answer', async () => {
    setOwnershipMock.mockResolvedValue(answer({ grade: null, quantity: 1 }));
    const { queryClient, wrapper } = makeWrapper();
    queryClient.setQueryData(['user-sets', 'set-1', 'gaps'], makeGaps());

    const { result } = renderHook(() => useSaveCoinDetails(), { wrapper });
    act(() => {
      result.current.mutate({ coinId: 'coin-1', patch: { grade: null } });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const gaps = queryClient.getQueryData<GapViewResponse>(['user-sets', 'set-1', 'gaps']);
    expect(gaps?.slots[0]).toMatchObject({ grade: null, hasDetails: false });
  });

  it('invalidates user-sets and collection, then calls onSettled(null, variables)', async () => {
    setOwnershipMock.mockResolvedValue(answer());
    const onSettled = vi.fn();
    const { queryClient, wrapper } = makeWrapper();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useSaveCoinDetails({ onSettled }), { wrapper });
    act(() => {
      result.current.mutate({ coinId: 'coin-1', patch: { quantity: 2 } });
    });

    await waitFor(() => {
      expect(onSettled).toHaveBeenCalledWith(null, { coinId: 'coin-1', patch: { quantity: 2 } });
    });
    expect(onSettled).toHaveBeenCalledTimes(1);
    const calls = invalidateSpy.mock.calls.map(([filters]) => filters as { queryKey: unknown[] });
    expect(calls.some((f) => f.queryKey[0] === 'user-sets')).toBe(true);
    expect(calls.some((f) => f.queryKey[0] === 'collection')).toBe(true);
  });

  it('does not patch catalog lists', async () => {
    setOwnershipMock.mockResolvedValue(answer({ quantity: 2 }));
    const { queryClient, wrapper } = makeWrapper();
    const page = { items: [COIN_1, COIN_2], page: 1, limit: 20, total: 2 };
    queryClient.setQueryData(['catalog', { hideOwned: true }], page);

    const { result } = renderHook(() => useSaveCoinDetails(), { wrapper });
    act(() => {
      result.current.mutate({ coinId: 'coin-1', patch: { quantity: 2 } });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(queryClient.getQueryData(['catalog', { hideOwned: true }])).toBe(page);
  });
});

describe('useSaveCoinDetails: last currency', () => {
  it('remembers the currency when a price was saved', async () => {
    setOwnershipMock.mockResolvedValue(answer({ pricePaid: '5.00', currency: 'PLN' }));
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useSaveCoinDetails(), { wrapper });

    act(() => {
      result.current.mutate({ coinId: 'coin-1', patch: { pricePaid: '5.00', currency: 'PLN' } });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(localStorage.getItem(LAST_CURRENCY_STORAGE_KEY)).toBe('PLN');
  });

  it('remembers a currency-only change when the coin has a price', async () => {
    setOwnershipMock.mockResolvedValue(answer({ pricePaid: '5.00', currency: 'SEK' }));
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useSaveCoinDetails(), { wrapper });

    act(() => {
      result.current.mutate({ coinId: 'coin-1', patch: { currency: 'SEK' } });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(localStorage.getItem(LAST_CURRENCY_STORAGE_KEY)).toBe('SEK');
  });

  it('does not write it when the patch has no price or currency', async () => {
    setOwnershipMock.mockResolvedValue(answer({ pricePaid: '5.00', currency: 'SEK', quantity: 2 }));
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useSaveCoinDetails(), { wrapper });

    act(() => {
      result.current.mutate({ coinId: 'coin-1', patch: { quantity: 2 } });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(localStorage.getItem(LAST_CURRENCY_STORAGE_KEY)).toBeNull();
  });

  it('does not write it when the price was cleared', async () => {
    setOwnershipMock.mockResolvedValue(answer({ pricePaid: null, currency: null }));
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useSaveCoinDetails(), { wrapper });

    act(() => {
      result.current.mutate({ coinId: 'coin-1', patch: { pricePaid: null } });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(localStorage.getItem(LAST_CURRENCY_STORAGE_KEY)).toBeNull();
  });
});
