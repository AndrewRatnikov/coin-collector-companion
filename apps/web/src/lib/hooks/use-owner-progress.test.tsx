/**
 * Tests for: useOwnerProgress and getPublicSetProgress
 * Contract source: runs/run_20270101_222806/plan.md § Interface Contract → Web API functions, Hook use-owner-progress
 * Covers criteria: #23, #24
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { SharedSetProgress } from '@coin-collector/shared';
import { ApiError, apiFetch } from '@/lib/api-client';
import { useOwnerProgress } from '@/lib/hooks/use-owner-progress';

vi.mock('@/lib/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-client')>()),
  apiFetch: vi.fn(),
}));

const fetchMock = vi.mocked(apiFetch);

function progress(ownedCount: number): SharedSetProgress {
  return {
    ownedCount,
    totalCount: 3,
    notCountedCount: 0,
    coins: [{ coinId: 'coin-1', status: ownedCount > 0 ? 'owned' : 'missing' }],
  };
}

function deferred() {
  let resolve!: (value: SharedSetProgress) => void;
  const promise = new Promise<SharedSetProgress>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function pageShow(persisted: boolean) {
  const event = new Event('pageshow');
  Object.defineProperty(event, 'persisted', { value: persisted });
  act(() => {
    window.dispatchEvent(event);
  });
}

const flush = () => act(async () => {});

beforeEach(() => {
  fetchMock.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useOwnerProgress', () => {
  it('is null while loading, then the answer of the uncached progress route', async () => {
    const request = deferred();
    fetchMock.mockReturnValue(request.promise as never);

    const { result } = renderHook(() => useOwnerProgress('set-1'));

    expect(result.current).toBeNull();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/sets/public/set-1/progress', { cache: 'no-store' }));

    await act(async () => request.resolve(progress(2)));

    expect(result.current).toEqual(progress(2));
  });

  it.each([
    ['a 404', new ApiError(404, 'Progress not found')],
    ['a 500', new ApiError(500, 'boom')],
    ['a network failure', new TypeError('Failed to fetch')],
  ])('stays null and logs nothing after %s', async (_label, error) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fetchMock.mockRejectedValue(error);

    const { result } = renderHook(() => useOwnerProgress('set-1'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await flush();

    expect(result.current).toBeNull();
    expect(consoleError).not.toHaveBeenCalled();
    expect(consoleWarn).not.toHaveBeenCalled();
  });

  it('never shows the answer for another set, and ignores a late one', async () => {
    const first = deferred();
    const second = deferred();
    const third = deferred();
    fetchMock
      .mockReturnValueOnce(first.promise as never)
      .mockReturnValueOnce(second.promise as never)
      .mockReturnValueOnce(third.promise as never);
    const { result, rerender } = renderHook(({ id }) => useOwnerProgress(id), { initialProps: { id: 'set-1' } });
    await act(async () => first.resolve(progress(1)));
    expect(result.current).toEqual(progress(1));

    rerender({ id: 'set-2' });
    expect(result.current).toBeNull();

    rerender({ id: 'set-3' });
    await act(async () => third.resolve(progress(3)));
    await act(async () => second.resolve(progress(2)));

    expect(result.current).toEqual(progress(3));
  });

  it('asks again on each mount and shows nothing from the earlier visit meanwhile', async () => {
    fetchMock.mockResolvedValueOnce(progress(2) as never);
    const visit = renderHook(() => useOwnerProgress('set-1'));
    await waitFor(() => expect(visit.result.current).toEqual(progress(2)));
    visit.unmount();

    fetchMock.mockReturnValueOnce(deferred().promise as never);
    const again = renderHook(() => useOwnerProgress('set-1'));

    expect(again.result.current).toBeNull();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('drops the result and asks again when the page comes back from the back/forward cache', async () => {
    const request = deferred();
    fetchMock.mockResolvedValueOnce(progress(2) as never).mockReturnValueOnce(request.promise as never);
    const { result } = renderHook(() => useOwnerProgress('set-1'));
    await waitFor(() => expect(result.current).toEqual(progress(2)));

    pageShow(true);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(result.current).toBeNull();
    await act(async () => request.resolve(progress(0)));
    expect(result.current).toEqual(progress(0));
  });

  it('stays null after coming back when sharing has been turned off', async () => {
    fetchMock.mockResolvedValueOnce(progress(2) as never).mockRejectedValueOnce(new ApiError(404, 'Progress not found'));
    const { result } = renderHook(() => useOwnerProgress('set-1'));
    await waitFor(() => expect(result.current).toEqual(progress(2)));

    pageShow(true);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await flush();

    expect(result.current).toBeNull();
  });

  it('does nothing on an ordinary pageshow', async () => {
    fetchMock.mockResolvedValue(progress(2) as never);
    const { result } = renderHook(() => useOwnerProgress('set-1'));
    await waitFor(() => expect(result.current).toEqual(progress(2)));

    pageShow(false);
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual(progress(2));
  });
});
