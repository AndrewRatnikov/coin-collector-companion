/**
 * Tests for: PendingOwnedRuntime (send triggers, refresh, dropped-coin notice)
 * Contract source: runs/run_20261226_165951/plan.md § Approach 4; Interface Contract → Component: PendingOwnedRuntime
 * Covers criteria: #13, #17, #19 (from prd.md)
 *
 * The queue and sender are real; the PATCH call and the query invalidation are mocked.
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PendingOwnedRuntime, SEND_INTERVAL_MS } from '@/components/pwa/pending-owned-runtime';
import { setStoredToken } from '@/lib/auth-token';
import { setOwnershipBulk } from '@/lib/collection-api';
import { invalidateOwnershipQueries } from '@/lib/hooks/use-collection';

const usePathnameMock = vi.fn(() => '/dashboard');

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => usePathnameMock(),
}));
vi.mock('@/lib/collection-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/collection-api')>()),
  setOwnershipBulk: vi.fn(),
}));
vi.mock('@/lib/hooks/use-collection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/hooks/use-collection')>()),
  invalidateOwnershipQueries: vi.fn(() => Promise.resolve([])),
}));

const bulkMock = vi.mocked(setOwnershipBulk);
const invalidateMock = vi.mocked(invalidateOwnershipQueries);

let queryClient: QueryClient;

function tree() {
  return (
    <QueryClientProvider client={queryClient}>
      <PendingOwnedRuntime />
    </QueryClientProvider>
  );
}

async function advance(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function mount() {
  const view = render(tree());
  await advance();
  return view;
}

async function emit(target: Window | Document, type: string) {
  act(() => {
    target.dispatchEvent(new Event(type));
  });
  await advance();
}

function writeMark(coinId: string, accountId = 'user-1') {
  localStorage.setItem(
    `ccc-pending-owned:${accountId}:${coinId}`,
    JSON.stringify({ v: 1, coinId, label: coinId, markedAt: 1, heldBy: null, sentAt: null }),
  );
}

function writeDropped(coinId: string, label: string) {
  localStorage.setItem(`ccc-dropped-owned:user-1:${coinId}`, JSON.stringify({ v: 1, coinId, label }));
}

const items = () => screen.queryAllByTestId('dropped-coins-item').map((item) => item.textContent);

beforeEach(() => {
  localStorage.clear();
  const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 26, 12, 0, 0));
  usePathnameMock.mockReturnValue('/dashboard');
  queryClient = new QueryClient();
  bulkMock.mockReset();
  bulkMock.mockRejectedValue(new TypeError('Failed to fetch'));
  invalidateMock.mockClear();
});

afterEach(async () => {
  cleanup();
  await act(async () => {});
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('send triggers', () => {
  it('sends on app load, on reconnect, on becoming visible and every 30 seconds', async () => {
    expect(SEND_INTERVAL_MS).toBe(30_000);
    writeMark('a');

    await mount();
    expect(bulkMock).toHaveBeenCalledTimes(1);

    await emit(window, 'online');
    expect(bulkMock).toHaveBeenCalledTimes(2);

    await emit(document, 'visibilitychange');
    expect(bulkMock).toHaveBeenCalledTimes(3);

    await advance(SEND_INTERVAL_MS);
    expect(bulkMock).toHaveBeenCalledTimes(4);
  });

  it('sends on a route change, such as after a sign-in', async () => {
    const view = await mount();
    writeMark('a');
    usePathnameMock.mockReturnValue('/want-list');

    view.rerender(tree());
    await advance();

    expect(bulkMock).toHaveBeenCalledTimes(1);
  });

  it('does not send while the app is hidden', async () => {
    writeMark('a');
    await mount();
    bulkMock.mockClear();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');

    await emit(document, 'visibilitychange');
    await advance(SEND_INTERVAL_MS * 2);

    expect(bulkMock).not.toHaveBeenCalled();
  });

  it.each(['/auth/callback', '/auth/anything'])('does nothing on %s', async (path) => {
    writeMark('a');
    writeDropped('z', 'Gone');
    usePathnameMock.mockReturnValue(path);

    await mount();
    await emit(window, 'online');
    await emit(document, 'visibilitychange');
    await advance(SEND_INTERVAL_MS);

    expect(bulkMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId('dropped-coins-notice')).not.toBeInTheDocument();
  });

  it('sends nothing while signed out', async () => {
    writeMark('a');
    localStorage.removeItem('ccc-auth-token');

    await mount();
    await emit(window, 'online');

    expect(bulkMock).not.toHaveBeenCalled();
  });
});

describe('after sending', () => {
  it('refreshes the ownership queries with all catalog lists, once per run', async () => {
    bulkMock.mockResolvedValue({} as never);
    writeMark('a');
    writeMark('b');

    await mount();

    expect(invalidateMock).toHaveBeenCalledTimes(1);
    expect(invalidateMock).toHaveBeenCalledWith(queryClient, { allCatalogLists: true });
  });

  it('refreshes nothing when the send failed', async () => {
    writeMark('a');

    await mount();

    expect(bulkMock).toHaveBeenCalledTimes(1);
    expect(invalidateMock).not.toHaveBeenCalled();
  });

  it('prunes old sent marks on load', async () => {
    localStorage.setItem(
      'ccc-pending-owned:user-1:old',
      JSON.stringify({ v: 1, coinId: 'old', label: 'x', markedAt: 1, heldBy: null, sentAt: 2 }),
    );

    await mount();

    expect(localStorage.getItem('ccc-pending-owned:user-1:old')).toBeNull();
  });
});

describe('dropped coins notice', () => {
  it('names each dropped coin, also after a reload, until dismissed', async () => {
    writeDropped('a', 'USA · 1 Cent · 1914-D');
    writeDropped('b', 'USA · 1 Cent · 1909');

    const view = await mount();
    const notice = screen.getByTestId('dropped-coins-notice');
    expect(notice).toHaveAttribute('role', 'alert');
    expect(notice).toHaveClass('print:hidden');
    expect(notice).toHaveTextContent('These coins couldn’t be saved because they’re no longer in the catalog:');
    expect(items().sort()).toEqual(['USA · 1 Cent · 1909', 'USA · 1 Cent · 1914-D']);

    view.unmount();
    await mount();
    expect(items()).toHaveLength(2);

    const dismiss = screen.getByTestId('dropped-coins-dismiss');
    expect(dismiss).toHaveTextContent('Dismiss');
    fireEvent.click(dismiss);

    expect(screen.queryByTestId('dropped-coins-notice')).not.toBeInTheDocument();
    expect(localStorage.getItem('ccc-dropped-owned:user-1:a')).toBeNull();
    expect(localStorage.getItem('ccc-dropped-owned:user-1:b')).toBeNull();
  });

  it('appears when a send drops a coin', async () => {
    const { ApiError } = await import('@/lib/api-client');
    bulkMock.mockRejectedValue(new ApiError(404, 'Coin not found'));
    writeMark('gone');

    await mount();

    expect(items()).toEqual(['gone']);
  });

  it('is not shown to another account', async () => {
    writeDropped('a', 'Secret');
    const payload = btoa(JSON.stringify({ sub: 'user-2' })).replace(/=+$/, '');
    setStoredToken(`h.${payload}.s`);

    await mount();

    expect(screen.queryByTestId('dropped-coins-notice')).not.toBeInTheDocument();
  });
});
