/**
 * Tests for: waiting marks across the ways a session ends, and account switching
 * Contract source: runs/run_20261226_165951/plan.md § Approach 6; Interface Contract → Module changes (session.ts)
 * Covers criteria: #28, #29, #30, #31 (from prd.md)
 *
 * The real session, auth-api, apiFetch and DeleteAccountSection run; only fetch and the router are
 * faked (vi.stubGlobal and vi.mock('next/navigation')), so nothing reaches the network.
 *
 * CONTRACT_GAPs: none
 */

import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DeleteAccountSection } from '@/components/settings/delete-account-section';
import { apiFetch } from '@/lib/api-client';
import { logout, resetPassword } from '@/lib/auth-api';
import { clearStoredToken, getStoredToken, setStoredToken } from '@/lib/auth-token';
import { dropMark, markOwned, releaseMark, waitingMarks } from '@/lib/pending-owned';
import { sendPendingOwned } from '@/lib/pending-owned-send';
import { endSession, startSession } from '@/lib/session';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
}));

function tokenFor(accountId: string) {
  const payload = btoa(JSON.stringify({ sub: accountId })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

function response(status: number) {
  return { ok: status < 400, status, statusText: 'x', json: async () => ({}) } as Response;
}

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

const markKeys = () =>
  Object.keys(localStorage)
    .filter((key) => /^ccc-(pending|dropped)-owned:/.test(key))
    .sort();

const BOTH_ACCOUNTS = [
  'ccc-dropped-owned:user-1:gone',
  'ccc-dropped-owned:user-2:gone',
  'ccc-pending-owned:user-1:old-format',
  'ccc-pending-owned:user-1:waiting',
  'ccc-pending-owned:user-2:waiting',
];
const OTHER_ONLY = ['ccc-dropped-owned:user-2:gone', 'ccc-pending-owned:user-2:waiting'];

function seed(accountId: string) {
  setStoredToken(tokenFor(accountId));
  markOwned(accountId, 'waiting', 'Waiting coin');
  releaseMark(accountId, 'waiting');
  markOwned(accountId, 'gone', 'Gone coin');
  dropMark(accountId, 'gone');
}

const originalLocation = window.location;

beforeEach(() => {
  localStorage.clear();
  replaceMock.mockClear();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(response(204));
  vi.stubGlobal('fetch', fetchMock);
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...originalLocation, href: 'http://localhost/want-list' },
  });
  seed('user-2');
  seed('user-1');
  localStorage.setItem('ccc-pending-owned:user-1:old-format', JSON.stringify({ v: 99 }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

describe('deliberate sign-out', () => {
  it('endSession(deliberate) deletes this account’s marks and dropped coins only', async () => {
    expect(markKeys()).toEqual(BOTH_ACCOUNTS);

    const done = endSession('deliberate');

    expect(markKeys()).toEqual(OTHER_ONLY);
    await done;
  });

  it('logout() deletes them', async () => {
    await logout();

    expect(getStoredToken()).toBeNull();
    expect(markKeys()).toEqual(OTHER_ONLY);
  });

  it('keeps them when the server ended the session while logout() was waiting', async () => {
    fetchMock.mockImplementation(async () => {
      clearStoredToken();
      return response(204);
    });

    await logout();

    expect(markKeys()).toEqual(BOTH_ACCOUNTS);
  });
});

describe('account deletion', () => {
  it('deletes the marks without sending them first', async () => {
    const queryClient = new QueryClient();
    render(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(DeleteAccountSection),
      ),
    );

    fireEvent.click(screen.getByTestId('settings-delete-account-open'));
    fireEvent.change(screen.getByTestId('settings-delete-account-password'), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByTestId('settings-delete-account-acknowledge'));
    fireEvent.click(screen.getByTestId('settings-delete-account-submit'));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/'));
    expect(markKeys()).toEqual(OTHER_ONLY);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([expect.stringContaining('/auth/account')]);
  });
});

describe('the server ends the session', () => {
  it('endSession(server) keeps the marks', async () => {
    await endSession('server');

    expect(getStoredToken()).toBeNull();
    expect(markKeys()).toEqual(BOTH_ACCOUNTS);
  });

  it('keeps them after a rejected refresh', async () => {
    fetchMock.mockResolvedValue(response(401));

    await expect(apiFetch('/collection')).rejects.toThrow();

    expect(getStoredToken()).toBeNull();
    expect(window.location.href).toBe('/login');
    expect(markKeys()).toEqual(BOTH_ACCOUNTS);
  });

  it('keeps them after a completed password reset', async () => {
    await resetPassword('reset-token', 'new-password-123');

    expect(getStoredToken()).toBeNull();
    expect(markKeys()).toEqual(BOTH_ACCOUNTS);
  });

  it('sends them after the same account signs in again', async () => {
    await endSession('server');
    await expect(sendPendingOwned()).resolves.toBe('signed-out');
    expect(fetchMock).not.toHaveBeenCalled();

    startSession(tokenFor('user-1'));
    fetchMock.mockResolvedValue({ ...response(200), json: async () => ({}) } as Response);
    await sendPendingOwned();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      coinIds: ['waiting'],
      owned: true,
    });
  });
});

describe('another account signs in without a sign-out', () => {
  it('keeps the first account’s marks and neither counts nor sends them for the second', async () => {
    startSession(tokenFor('user-2'));
    fetchMock.mockResolvedValue(response(204));

    expect(markKeys()).toEqual(BOTH_ACCOUNTS);
    expect(waitingMarks('user-2').map((mark) => mark.coinId)).toEqual(['waiting']);

    await sendPendingOwned();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(waitingMarks('user-1').map((mark) => mark.coinId)).toEqual(['waiting']);
    expect(waitingMarks('user-2')).toEqual([]);
  });
});
