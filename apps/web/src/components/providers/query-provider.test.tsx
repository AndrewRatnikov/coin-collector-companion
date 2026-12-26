/**
 * Tests for: QueryProvider clears in-memory data when a session ends
 * Contract source: runs/run_20261225_144813/plan.md § Approach 1; Interface Contract → Existing components
 * Covers criteria: #32 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { act, render } from '@testing-library/react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { QueryProvider } from '@/components/providers/query-provider';
import { setStoredToken } from '@/lib/auth-token';
import { endSession, startSession } from '@/lib/session';

function tokenFor(accountId: string) {
  const payload = btoa(JSON.stringify({ sub: accountId })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

function renderProvider() {
  const seen: QueryClient[] = [];
  function Probe() {
    seen.push(useQueryClient());
    return null;
  }
  render(
    <QueryProvider>
      <Probe />
    </QueryProvider>,
  );
  const client = seen[0];
  if (!client) throw new Error('no query client');
  client.setQueryData(['user-sets', 'wants'], { setCount: 1 });
  return client;
}

beforeEach(() => {
  localStorage.clear();
  setStoredToken(tokenFor('user-1'));
});

describe('QueryProvider', () => {
  it.each(['deliberate', 'server'] as const)('clears the cache when the session ends (%s)', async (reason) => {
    const client = renderProvider();

    await act(() => endSession(reason));

    expect(client.getQueryData(['user-sets', 'wants'])).toBeUndefined();
  });

  it('clears the cache when another account signs in without a reload, not for the same account', () => {
    const client = renderProvider();

    act(() => startSession(tokenFor('user-1')));
    expect(client.getQueryData(['user-sets', 'wants'])).toEqual({ setCount: 1 });

    act(() => startSession(tokenFor('user-2')));
    expect(client.getQueryData(['user-sets', 'wants'])).toBeUndefined();
  });
});
