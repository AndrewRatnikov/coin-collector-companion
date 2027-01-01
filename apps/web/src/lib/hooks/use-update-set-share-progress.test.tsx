/**
 * Tests for: useUpdateSetShareProgress and updateSetShareProgress
 * Contract source: runs/run_20270101_222806/plan.md § Interface Contract → Web API functions,
 *                  Hook use-update-set-share-progress
 * Covers criteria: #14, #15
 *
 * CONTRACT_GAPs: none
 */

import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager, useQuery } from '@tanstack/react-query';
import { ApiError, apiFetch } from '@/lib/api-client';
import { useUpdateSetShareProgress } from '@/lib/hooks/use-update-set-share-progress';

vi.mock('@/lib/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-client')>()),
  apiFetch: vi.fn(),
}));

const fetchMock = vi.mocked(apiFetch);
const GAPS_KEY = ['user-sets', 'set-1', 'gaps'];

interface Gaps {
  setId: string;
  ownedCount: number;
  shareProgress: boolean;
}

const gapsValue = (shareProgress: boolean, ownedCount = 1): Gaps => ({ setId: 'set-1', ownedCount, shareProgress });

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const calls = (method: 'PATCH' | 'GET') =>
  fetchMock.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method);

/** PATCH and the gap view's GET answer separately. */
function routes(patch: () => Promise<unknown>, get: () => Promise<unknown> = () => Promise.resolve(gapsValue(false))) {
  fetchMock.mockImplementation(((_path: string, init?: RequestInit) => (init?.method === 'PATCH' ? patch() : get())) as never);
}

function makeClient(initial: Gaps = gapsValue(false)) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(GAPS_KEY, initial);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

function setup(initial?: Gaps) {
  const { client, wrapper } = makeClient(initial);
  const onFailed = vi.fn<(value: boolean) => void>();
  const hook = renderHook(() => useUpdateSetShareProgress('set-1', { onFailed }), { wrapper });
  return { client, wrapper, onFailed, ...hook };
}

const cached = (client: QueryClient) => client.getQueryData<Gaps>(GAPS_KEY);

beforeEach(() => {
  fetchMock.mockReset();
});

afterEach(() => {
  onlineManager.setOnline(true);
});

describe('useUpdateSetShareProgress', () => {
  it.each([true, false])('PATCHes %j, is pending until saved, then writes it into the gap view', async (value) => {
    const request = deferred<unknown>();
    routes(() => request.promise);
    const { result, client, onFailed } = setup(gapsValue(!value, 7));
    expect(result.current.pendingValue).toBeNull();

    act(() => result.current.save(value));
    await waitFor(() => expect(result.current.pendingValue).toBe(value));
    expect(fetchMock).toHaveBeenCalledWith('/sets/set-1', {
      method: 'PATCH',
      body: JSON.stringify({ shareProgress: value }),
    });
    expect(cached(client)?.shareProgress).toBe(!value);

    await act(async () => request.resolve({ id: 'set-1' }));

    await waitFor(() => expect(result.current.pendingValue).toBeNull());
    expect(cached(client)).toEqual(gapsValue(value, 7));
    expect(calls('GET')).toHaveLength(0);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('restarts a gap view read that was already running, which may carry the old value', async () => {
    const stale = deferred<unknown>();
    const reads = vi
      .fn<() => Promise<unknown>>()
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValue(gapsValue(true, 9));
    routes(() => Promise.resolve({ id: 'set-1' }));
    const { client, wrapper } = makeClient(gapsValue(false));
    const { result } = renderHook(
      () => ({
        share: useUpdateSetShareProgress('set-1'),
        gaps: useQuery({ queryKey: GAPS_KEY, queryFn: reads, staleTime: Infinity }),
      }),
      { wrapper },
    );
    act(() => {
      void client.refetchQueries({ queryKey: GAPS_KEY });
    });
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    act(() => result.current.share.save(true));

    await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
    await act(async () => stale.resolve(gapsValue(false, 9)));
    await waitFor(() => expect(cached(client)).toEqual(gapsValue(true, 9)));
  });

  it('sends the request at once while offline instead of pausing it', async () => {
    onlineManager.setOnline(false);
    routes(
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => Promise.reject(new TypeError('Failed to fetch')),
    );
    const { result, onFailed } = setup();

    act(() => result.current.save(true));

    await waitFor(() => expect(onFailed).toHaveBeenCalledWith(true));
    expect(calls('PATCH')).toHaveLength(1);
  });

  it.each([400, 403, 404])('reports a %i and does not read the value back', async (status) => {
    routes(() => Promise.reject(new ApiError(status, 'no')));
    const { result, client, onFailed } = setup();

    act(() => result.current.save(true));

    await waitFor(() => expect(onFailed).toHaveBeenCalledWith(true));
    await waitFor(() => expect(result.current.pendingValue).toBeNull());
    expect(calls('GET')).toHaveLength(0);
    expect(cached(client)?.shareProgress).toBe(false);
  });

  it.each([
    ['a 500', new ApiError(500, 'boom')],
    ['no answer', new TypeError('Failed to fetch')],
  ])('after %s reads the value back without waiting, and writes only shareProgress', async (_label, error) => {
    const read = deferred<unknown>();
    routes(
      () => Promise.reject(error),
      () => read.promise,
    );
    const { result, client, onFailed } = setup(gapsValue(false, 4));

    act(() => result.current.save(true));

    await waitFor(() => expect(onFailed).toHaveBeenCalledWith(true));
    await waitFor(() => expect(result.current.pendingValue).toBeNull());
    await waitFor(() => expect(calls('GET')).toHaveLength(1));
    expect(calls('GET')[0][0]).toBe('/sets/set-1/gaps');

    await act(async () => read.resolve(gapsValue(true, 99)));

    await waitFor(() => expect(cached(client)).toEqual(gapsValue(true, 4)));
  });

  it('ignores a failed read back', async () => {
    routes(
      () => Promise.reject(new ApiError(503, 'down')),
      () => Promise.reject(new ApiError(503, 'down')),
    );
    const { result, client, onFailed } = setup(gapsValue(false, 4));

    act(() => result.current.save(true));

    await waitFor(() => expect(calls('GET')).toHaveLength(1));
    await act(async () => {});
    expect(cached(client)).toEqual(gapsValue(false, 4));
    expect(onFailed).toHaveBeenCalledTimes(1);
  });

  it('stays pending across a remount, for its own set only, and still reports a failure', async () => {
    const request = deferred<unknown>();
    routes(() => request.promise);
    const { result, unmount, wrapper, onFailed } = setup();

    act(() => result.current.save(true));
    await waitFor(() => expect(result.current.pendingValue).toBe(true));
    unmount();

    const again = renderHook(() => useUpdateSetShareProgress('set-1'), { wrapper });
    const other = renderHook(() => useUpdateSetShareProgress('set-2'), { wrapper });
    expect(again.result.current.pendingValue).toBe(true);
    expect(other.result.current.pendingValue).toBeNull();

    await act(async () => request.reject(new ApiError(403, 'no')));

    await waitFor(() => expect(onFailed).toHaveBeenCalledWith(true));
    await waitFor(() => expect(again.result.current.pendingValue).toBeNull());
  });
});
