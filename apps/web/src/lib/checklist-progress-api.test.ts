/**
 * Tests for: getChecklistProgress (lib/user-sets-api) and useChecklistProgress (lib/hooks/use-user-sets)
 * Contract source: runs/run_20261225_123215/plan.md § Approach §4 and § Interface Contract (Web data)
 * Covers criteria: #12
 *
 * CONTRACT_GAP: none.
 *
 * fetch is stubbed with vi.stubGlobal; no network.
 */

import { createElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ChecklistProgressItem } from '@coin-collector/shared';
import { CHECKLIST_PROGRESS_KEY, useChecklistProgress } from '@/lib/hooks/use-user-sets';
import { getChecklistProgress } from '@/lib/user-sets-api';

const ITEMS: ChecklistProgressItem[] = [{ id: 'c1', name: 'Wheat', ownedCount: 2, coinCount: 142, yourSetId: null }];

function stubFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: status < 300, status, json: async () => body });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('checklist progress data', () => {
  it('GETs /sets/checklist-progress', async () => {
    const fetchMock = stubFetch(ITEMS);

    await expect(getChecklistProgress()).resolves.toEqual(ITEMS);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit | undefined];
    expect(url.endsWith('/sets/checklist-progress')).toBe(true);
    expect(init?.method ?? 'GET').toBe('GET');
  });

  it('queries under the user-sets prefix, so a confirmed import refetches it', async () => {
    expect([...CHECKLIST_PROGRESS_KEY]).toEqual(['user-sets', 'checklist-progress']);
    const fetchMock = stubFetch(ITEMS);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(() => useChecklistProgress(), { wrapper });
    await waitFor(() => {
      expect(result.current.data).toEqual(ITEMS);
    });
    await client.invalidateQueries({ queryKey: ['user-sets'] });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
