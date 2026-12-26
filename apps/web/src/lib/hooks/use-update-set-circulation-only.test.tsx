/**
 * Tests for: useUpdateSetCirculationOnly
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract (updateSetCirculationOnly,
 *                  useUpdateSetCirculationOnly)
 * Covers criteria: #15
 *
 * CONTRACT_GAPS: none
 */

import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { UserSetSummary } from '@coin-collector/shared';
import { useUpdateSetCirculationOnly } from '@/lib/hooks/use-user-sets';
import { updateSetCirculationOnly } from '@/lib/user-sets-api';

vi.mock('@/lib/user-sets-api', () => ({ updateSetCirculationOnly: vi.fn() }));

const apiMock = vi.mocked(updateSetCirculationOnly);

const SUMMARY: UserSetSummary = {
  id: 'set-1',
  userId: 'user-1',
  name: 'Dollars',
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  minGrade: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

function deferred() {
  let resolve!: (value: UserSetSummary) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<UserSetSummary>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup(id = 'set-1') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const onSaved = vi.fn();
  const onFailed = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useUpdateSetCirculationOnly(id, { onSaved, onFailed }), { wrapper });
  return { client, invalidate, onSaved, onFailed, wrapper, ...hook };
}

beforeEach(() => {
  apiMock.mockReset();
});

describe('useUpdateSetCirculationOnly', () => {
  it.each([true, false])('is pending with %j until saved, then invalidates and reports it', async (value) => {
    const request = deferred();
    apiMock.mockReturnValue(request.promise);
    const { result, invalidate, onSaved, onFailed } = setup();
    expect(result.current.pendingValue).toBeNull();

    act(() => result.current.save(value));
    await waitFor(() => expect(result.current.pendingValue).toBe(value));
    expect(apiMock).toHaveBeenCalledWith('set-1', value);
    expect(onSaved).not.toHaveBeenCalled();

    act(() => request.resolve(SUMMARY));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(value));
    await waitFor(() => expect(result.current.pendingValue).toBeNull());

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['user-sets'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['public-sets', 'set-1'] });
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('reports a failure and drops the pending value', async () => {
    const request = deferred();
    apiMock.mockReturnValue(request.promise);
    const { result, onSaved, onFailed } = setup();

    act(() => result.current.save(true));
    await waitFor(() => expect(result.current.pendingValue).toBe(true));
    act(() => request.reject(new Error('boom')));

    await waitFor(() => expect(onFailed).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.pendingValue).toBeNull());
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('keeps the pending value and still reports after the caller unmounts and mounts again', async () => {
    const request = deferred();
    apiMock.mockReturnValue(request.promise);
    const { result, unmount, wrapper, onSaved } = setup();

    act(() => result.current.save(true));
    await waitFor(() => expect(result.current.pendingValue).toBe(true));
    unmount();

    const again = renderHook(() => useUpdateSetCirculationOnly('set-1'), { wrapper });
    const other = renderHook(() => useUpdateSetCirculationOnly('set-2'), { wrapper });
    expect(again.result.current.pendingValue).toBe(true);
    expect(other.result.current.pendingValue).toBeNull();

    act(() => request.resolve(SUMMARY));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(true));
    await waitFor(() => expect(again.result.current.pendingValue).toBeNull());
  });
});
