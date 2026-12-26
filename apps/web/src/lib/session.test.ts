/**
 * Tests for: lib/session
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → src/lib/session.ts, Approach 1
 * Covers criteria: #30, #31, #32 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getStoredToken, setStoredToken } from '@/lib/auth-token';
import { keepShells } from '@/lib/pwa/service-worker';
import { readWantList, saveWantList } from '@/lib/saved-lists';
import {
  LOGOUT_PENDING_KEY,
  clearLogoutPending,
  endSession,
  isLogoutPending,
  markLogoutPending,
  onSessionEnd,
  startSession,
} from '@/lib/session';

vi.mock('@/lib/pwa/service-worker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pwa/service-worker')>()),
  keepShells: vi.fn(),
}));

const keepShellsMock = vi.mocked(keepShells);
const WANTS = { setCount: 1, missing: [], upgrades: [] };

function tokenFor(accountId: string, nonce = 'a') {
  const payload = btoa(JSON.stringify({ sub: accountId })).replace(/=+$/, '');
  return `h.${payload}.${nonce}`;
}

beforeEach(() => {
  localStorage.clear();
  keepShellsMock.mockReset();
  keepShellsMock.mockResolvedValue(undefined);
});

describe('logout pending flag', () => {
  it('is set and cleared under its storage key', () => {
    expect(LOGOUT_PENDING_KEY).toBe('ccc-logout-pending');
    expect(isLogoutPending()).toBe(false);

    markLogoutPending();
    expect(isLogoutPending()).toBe(true);
    expect(localStorage.getItem(LOGOUT_PENDING_KEY)).not.toBeNull();

    clearLogoutPending();
    expect(isLogoutPending()).toBe(false);
  });
});

describe('startSession', () => {
  it('stores the token and drops a pending logout', () => {
    markLogoutPending();

    startSession(tokenFor('user-1'));

    expect(getStoredToken()).toBe(tokenFor('user-1'));
    expect(isLogoutPending()).toBe(false);
  });

  it('calls the listeners only when a different account was stored', () => {
    const listener = vi.fn();
    const unsubscribe = onSessionEnd(listener);

    startSession(tokenFor('user-1', 'a'));
    startSession(tokenFor('user-1', 'b'));
    expect(listener).not.toHaveBeenCalled();

    startSession(tokenFor('user-2'));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getStoredToken()).toBe(tokenFor('user-2'));

    unsubscribe();
    startSession(tokenFor('user-3'));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('endSession', () => {
  it('clears the token and that account’s lists at once, then keeps only the other accounts’ shells', async () => {
    setStoredToken(tokenFor('user-2'));
    saveWantList(WANTS, 1);
    setStoredToken(tokenFor('user-1'));
    saveWantList(WANTS, 2);
    const listener = vi.fn(() => expect(getStoredToken()).toBeNull());
    const unsubscribe = onSessionEnd(listener);

    const done = endSession('deliberate');

    // Synchronous part: nothing has been awaited yet.
    expect(getStoredToken()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('ccc-saved-list:user-1:all')).toBeNull();
    await done;
    unsubscribe();

    expect(keepShellsMock).toHaveBeenLastCalledWith(['/want-list']);
    setStoredToken(tokenFor('user-2'));
    expect(readWantList()?.savedAt).toBe(1);
  });

  it('keeps no list shell when no account has a copy left', async () => {
    setStoredToken(tokenFor('user-1'));
    saveWantList(WANTS, 2);

    await endSession('server');

    expect(keepShellsMock).toHaveBeenLastCalledWith([]);
  });

  it.each(['deliberate', 'server'] as const)('clears the saved lists for a %s end', async (reason) => {
    setStoredToken(tokenFor('user-1'));
    saveWantList(WANTS, 2);

    await endSession(reason);

    expect(getStoredToken()).toBeNull();
    expect(localStorage.getItem('ccc-saved-list:user-1:all')).toBeNull();
  });

  it('deletes waiting marks only for a deliberate end', async () => {
    const key = 'ccc-pending-owned:user-1:c1';
    localStorage.setItem(key, JSON.stringify({ v: 1, coinId: 'c1', label: 'x', markedAt: 1 }));

    setStoredToken(tokenFor('user-1'));
    await endSession('server');
    expect(localStorage.getItem(key)).not.toBeNull();

    setStoredToken(tokenFor('user-1'));
    await endSession('deliberate');
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('resolves when nobody is signed in', async () => {
    await expect(endSession('deliberate')).resolves.toBeUndefined();
  });
});
