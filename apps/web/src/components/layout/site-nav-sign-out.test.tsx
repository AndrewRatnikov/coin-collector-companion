/**
 * Tests for: signing out from SiteNav with marks waiting (SiteNav, SignOutPrompt)
 * Contract source: runs/run_20261226_165951/plan.md § Approach 6; Interface Contract → Component: SignOutPrompt, Copy
 * Covers criteria: #26, #27, #28, #29 (from prd.md)
 *
 * The queue, sender and logout are real; the PATCH call, /auth/me, the router and fetch are faked
 * (vi.mock and vi.stubGlobal), so nothing reaches the network.
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SiteNav } from '@/components/layout/site-nav';
import { ApiError } from '@/lib/api-client';
import { getCurrentUser } from '@/lib/auth-api';
import { getStoredToken, setStoredToken } from '@/lib/auth-token';
import { setOwnershipBulk } from '@/lib/collection-api';
import { markOwned, onCloseMarks, readDropped, waitingMarks } from '@/lib/pending-owned';
import { endSession } from '@/lib/session';
import { installFakeLocks } from '@/lib/testing/fake-locks';

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  usePathname: () => '/want-list',
}));
vi.mock('@/lib/auth-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth-api')>()),
  getCurrentUser: vi.fn(),
}));
vi.mock('@/lib/collection-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/collection-api')>()),
  setOwnershipBulk: vi.fn(),
}));

const bulkMock = vi.mocked(setOwnershipBulk);
const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const ONE = '1 marked coin hasn’t been saved yet. If you log out now, it will be lost.';
const TWO = '2 marked coins haven’t been saved yet. If you log out now, they will be lost.';

function writeMark(coinId: string, fields: Record<string, unknown> = {}) {
  localStorage.setItem(
    `ccc-pending-owned:user-1:${coinId}`,
    JSON.stringify({ v: 1, coinId, label: `Coin ${coinId}`, markedAt: 1, heldBy: null, sentAt: null, ...fields }),
  );
}

const markKeys = () => Object.keys(localStorage).filter((key) => /^ccc-(pending|dropped)-owned:/.test(key));
const logoutCalls = () => fetchMock.mock.calls.filter(([url]) => url.includes('/auth/logout'));

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function chooseLogOut() {
  render(<SiteNav />);
  fireEvent.click(await screen.findByTestId('site-nav-account-trigger'));
  fireEvent.click(screen.getByTestId('site-nav-logout'));
  await flush();
}

beforeEach(() => {
  localStorage.clear();
  const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
  pushMock.mockClear();
  replaceMock.mockClear();
  vi.mocked(getCurrentUser).mockResolvedValue({
    id: 'user-1',
    email: 'collector@example.com',
    createdAt: '2026-01-01T00:00:00.000Z',
    role: 'user',
    hasPassword: true,
    providers: [],
  });
  bulkMock.mockReset();
  bulkMock.mockResolvedValue({} as never);
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, status: 204, json: async () => undefined } as Response);
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(async () => {
  cleanup();
  // Before flush(): it waits on a setTimeout, which never fires while the clock is faked.
  vi.useRealTimers();
  await flush();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function expectSignedOut() {
  expect(getStoredToken()).toBeNull();
  expect(markKeys()).toEqual([]);
  expect(pushMock).toHaveBeenCalledWith('/login');
}

describe('signing out without asking', () => {
  it('goes ahead at once with no waiting marks', async () => {
    await chooseLogOut();

    expect(bulkMock).not.toHaveBeenCalled();
    expect(logoutCalls()).toHaveLength(1);
    expectSignedOut();
    expect(screen.queryByTestId('sign-out-dialog')).not.toBeInTheDocument();
  });

  it('does not ask about coins dropped earlier', async () => {
    localStorage.setItem('ccc-dropped-owned:user-1:z', JSON.stringify({ v: 1, coinId: 'z', label: 'Old' }));

    await chooseLogOut();

    expect(screen.queryByTestId('sign-out-dialog')).not.toBeInTheDocument();
    expectSignedOut();
  });

  it('sends the waiting marks first, then signs out', async () => {
    writeMark('a');
    bulkMock.mockImplementation(async () => {
      expect(logoutCalls()).toHaveLength(0);
      expect(getStoredToken()).not.toBeNull();
      return {} as never;
    });

    await chooseLogOut();

    expect(bulkMock.mock.calls).toEqual([[['a'], true]]);
    expect(screen.queryByTestId('sign-out-dialog')).not.toBeInTheDocument();
    expectSignedOut();
  });

  it('closes an open undo toast and sends its mark too', async () => {
    markOwned('user-1', 'held', 'Held coin');
    const closed = vi.fn();
    const unsubscribe = onCloseMarks(closed);

    await chooseLogOut();
    unsubscribe();

    expect(closed).toHaveBeenCalled();
    expect(bulkMock.mock.calls).toEqual([[['held'], true]]);
    expectSignedOut();
  });
});

describe('the dialog', () => {
  beforeEach(() => {
    bulkMock.mockRejectedValue(new TypeError('Failed to fetch'));
  });

  it.each([
    [1, ONE],
    [2, TWO],
  ])('states that %i marks will be lost', async (count, text) => {
    for (let index = 0; index < count; index += 1) writeMark(`c${index}`);

    await chooseLogOut();

    expect(screen.getByTestId('sign-out-dialog-panel')).toHaveAttribute('data-variant', 'danger');
    expect(screen.getByTestId('sign-out-dialog-panel')).toHaveAccessibleName('Log out?');
    expect(screen.getByTestId('sign-out-remaining').textContent).toBe(text);
    expect(screen.queryByTestId('sign-out-dropped')).not.toBeInTheDocument();
    expect(screen.getByTestId('sign-out-dialog-cancel')).toHaveTextContent('Cancel');
    expect(screen.getByTestId('sign-out-dialog-confirm')).toHaveTextContent('Log out');
    expect(screen.queryByTestId('sign-out-working')).not.toBeInTheDocument();
    expect(logoutCalls()).toHaveLength(0);
  });

  it('keeps the user signed in with the marks on Cancel', async () => {
    writeMark('a');
    await chooseLogOut();

    fireEvent.click(screen.getByTestId('sign-out-dialog-cancel'));
    await flush();

    expect(screen.queryByTestId('sign-out-dialog')).not.toBeInTheDocument();
    expect(getStoredToken()).not.toBeNull();
    expect(waitingMarks('user-1')).toHaveLength(1);
    expect(logoutCalls()).toHaveLength(0);
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('signs out and deletes the marks on confirm', async () => {
    writeMark('a');
    await chooseLogOut();

    fireEvent.click(screen.getByTestId('sign-out-dialog-confirm'));
    await flush();

    expect(logoutCalls()).toHaveLength(1);
    expectSignedOut();
  });

  it('counts a mark held in another tab without sending it', async () => {
    const locks = installFakeLocks();
    void navigator.locks.request('ccc-pending-owned-tab:other', () => new Promise(() => {}));
    writeMark('a', { heldBy: 'other' });
    bulkMock.mockResolvedValue({} as never);

    await chooseLogOut();

    expect(bulkMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('sign-out-remaining').textContent).toBe(ONE);
    locks.uninstall();
  });

  it('drops the sentence once a later send saves the marks', async () => {
    writeMark('a');
    await chooseLogOut();

    act(() => {
      writeMark('a', { sentAt: Date.now() });
      window.dispatchEvent(new StorageEvent('storage', { key: 'ccc-pending-owned:user-1:a' }));
    });

    expect(screen.queryByTestId('sign-out-remaining')).not.toBeInTheDocument();
    expect(screen.getByTestId('sign-out-dialog')).toBeInTheDocument();
  });

  it('names the coins dropped while sign-out was waiting, not counted as remaining', async () => {
    localStorage.setItem('ccc-dropped-owned:user-1:z', JSON.stringify({ v: 1, coinId: 'z', label: 'Earlier coin' }));
    writeMark('a');
    bulkMock.mockRejectedValue(new ApiError(404, 'Coin not found'));

    await chooseLogOut();

    const dropped = screen.getByTestId('sign-out-dropped');
    expect(dropped).toHaveTextContent('These coins couldn’t be saved because they’re no longer in the catalog:');
    expect(dropped).toHaveTextContent('Coin a');
    expect(dropped).not.toHaveTextContent('Earlier coin');
    expect(screen.queryByTestId('sign-out-remaining')).not.toBeInTheDocument();
    expect(logoutCalls()).toHaveLength(0);

    fireEvent.click(screen.getByTestId('sign-out-dialog-cancel'));
    await flush();
    expect(readDropped('user-1').map((coin) => coin.coinId).sort()).toEqual(['a', 'z']);
  });
});

describe('while sending', () => {
  it('shows "Logging out…" for at most 5 seconds, then asks', async () => {
    writeMark('a');
    // Answered at the end of the test, so the send run doesn't stay open for the tests after it.
    let answer: () => void = () => {};
    bulkMock.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = () => resolve({} as never);
      }),
    );
    render(<SiteNav />);
    fireEvent.click(await screen.findByTestId('site-nav-account-trigger'));
    vi.useFakeTimers();

    fireEvent.click(screen.getByTestId('site-nav-logout'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4900);
    });

    const working = screen.getByTestId('sign-out-working');
    expect(working).toHaveAttribute('role', 'status');
    expect(working).toHaveTextContent('Logging out…');
    expect(screen.queryByTestId('sign-out-dialog')).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    expect(screen.queryByTestId('sign-out-working')).not.toBeInTheDocument();
    expect(screen.getByTestId('sign-out-remaining').textContent).toBe(ONE);

    await act(async () => {
      answer();
      await vi.advanceTimersByTimeAsync(0);
    });
  });
});

describe('the server ends the session during a sign-out', () => {
  it('during the send: no dialog, nothing deleted', async () => {
    writeMark('a');
    bulkMock.mockImplementation(async () => {
      await endSession('server');
      throw new ApiError(401, 'Unauthorized');
    });

    await chooseLogOut();

    expect(screen.queryByTestId('sign-out-dialog')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sign-out-working')).not.toBeInTheDocument();
    expect(waitingMarks('user-1')).toHaveLength(1);
    expect(logoutCalls()).toHaveLength(0);
  });

  it('while the dialog is open: it closes and the marks stay', async () => {
    writeMark('a');
    bulkMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await chooseLogOut();
    expect(screen.getByTestId('sign-out-dialog')).toBeInTheDocument();

    await act(async () => {
      await endSession('server');
    });

    expect(screen.queryByTestId('sign-out-dialog')).not.toBeInTheDocument();
    expect(waitingMarks('user-1')).toHaveLength(1);
    expect(logoutCalls()).toHaveLength(0);
  });
});
