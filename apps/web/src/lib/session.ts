import { clearStoredToken, setStoredToken } from './auth-token';
import { keepShells } from './pwa/service-worker';
import { clearMarks } from './pending-owned';
import { currentAccountId } from './quick-add-recent-sets';
import { clearSavedLists, savedListPaths } from './saved-lists';

/** Set when a sign-out couldn't reach the server; auth-api's sendPendingLogout() sends it later. */
export const LOGOUT_PENDING_KEY = 'ccc-logout-pending';

const listeners = new Set<() => void>();

function notifySessionEnd(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // One listener must not stop the rest of the cleanup.
    }
  }
}

/** Calls `listener` when the signed-in account's in-memory data must go. Returns unsubscribe. */
export function onSessionEnd(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function markLogoutPending(): void {
  try {
    window.localStorage.setItem(LOGOUT_PENDING_KEY, '1');
  } catch {
    // Storage full or blocked: the server session then lasts until it expires.
  }
}

export function isLogoutPending(): boolean {
  try {
    return window.localStorage.getItem(LOGOUT_PENDING_KEY) !== null;
  } catch {
    return false;
  }
}

export function clearLogoutPending(): void {
  try {
    window.localStorage.removeItem(LOGOUT_PENDING_KEY);
  } catch {
    // Storage blocked: nothing was stored either.
  }
}

export function startSession(token: string): void {
  const previous = currentAccountId();
  setStoredToken(token);
  // The new sign-in replaced the refresh cookie, so a late logout would end this session.
  clearLogoutPending();
  if (previous !== null && previous !== currentAccountId()) notifySessionEnd();
}

/**
 * 'deliberate': the user signed out or deleted the account. 'server': the server ended the session,
 * so coins marked on the want lists wait for the same account's next sign-in.
 */
export type SessionEnd = 'deliberate' | 'server';

/**
 * The one way a session ends on this device. Everything up to keepShells() is synchronous, so a
 * redirect right after the call can't leave the token or the saved lists behind. Never rejects.
 */
export async function endSession(reason: SessionEnd): Promise<void> {
  try {
    const accountId = currentAccountId();
    clearStoredToken();
    clearSavedLists(accountId);
    if (reason === 'deliberate') clearMarks(accountId);
  } catch {
    // Storage blocked: there is nothing stored to remove.
  }
  notifySessionEnd();
  await keepShells(savedListPaths());
}
