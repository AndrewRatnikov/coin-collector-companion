/**
 * Tests for: lib/quick-add-api
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract → Web lib: quick-add-api
 * Covers criteria: #6, #10, #12
 *
 * CONTRACT_GAP: none.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { addCopies, getQuickAddTypeCoins, getQuickAddTypes, searchQuickAdd, undoAddition } from '@/lib/quick-add-api';

vi.mock('@/lib/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-client')>()),
  apiFetch: vi.fn(),
}));

const apiFetchMock = vi.mocked(apiFetch);

function lastCall() {
  const [path, init] = apiFetchMock.mock.calls[apiFetchMock.mock.calls.length - 1];
  return { url: new URL(path, 'http://test.local'), init: init ?? {} };
}

beforeEach(() => {
  apiFetchMock.mockReset();
  apiFetchMock.mockResolvedValue({ ok: true });
});

describe('quick-add-api', () => {
  it('searches with the encoded text', async () => {
    await expect(searchQuickAdd('1921 D & co')).resolves.toEqual({ ok: true });
    const { url } = lastCall();
    expect(url.pathname).toBe('/quick-add/search');
    expect(url.searchParams.get('q')).toBe('1921 D & co');
    expect([...url.searchParams.keys()]).toEqual(['q']);
  });

  it('reads the coin types', async () => {
    await getQuickAddTypes();
    expect(lastCall().url.pathname).toBe('/quick-add/types');
  });

  it('reads the coins of one type with country, denomination and name', async () => {
    await getQuickAddTypeCoins({ country: 'USA', denomination: 'Cent', name: 'Lincoln & Wheat' });
    const { url } = lastCall();
    expect(url.pathname).toBe('/quick-add/types/coins');
    expect([...url.searchParams.entries()]).toEqual([
      ['country', 'USA'],
      ['denomination', 'Cent'],
      ['name', 'Lincoln & Wheat'],
    ]);
  });

  it('posts an addition as it is', async () => {
    const request = { id: 'add-1', items: [{ coinId: 'c1', copies: 3 }] };
    await addCopies(request);
    const { url, init } = lastCall();
    expect(url.pathname).toBe('/collection/additions');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify(request));
  });

  it.each([true, false])('posts Undo with removeDetails %s', async (removeDetails) => {
    await undoAddition('add-9', removeDetails);
    const { url, init } = lastCall();
    expect(url.pathname).toBe('/collection/additions/add-9/undo');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ removeDetails }));
  });
});
