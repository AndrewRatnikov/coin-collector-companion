/**
 * Tests for: collection-api
 * Contract source: runs/run_20260721_171115/plan.md § Interface Contract → Module: collection-api.ts (CREATE)
 * Extended by: runs/run_20261017_210503/plan.md § Interface Contract → Web API client
 * Extended by: runs/run_20261102_220909/plan.md § Interface Contract → Function: setOwnership (MODIFY)
 * Extended by: runs/run_20261212_220243/plan.md § Interface Contract → Web lib: collection API and hooks
 * Covers criteria: #6 (run_20260721_171115); #10 (run_20261017_210503); #3 (run_20261102_220909); #3, #14 (run_20261212_220243)
 * Fixture-only change (run_20261203_215929): COIN spreads NO_COIN_PHOTOS.
 *
 * run_20261212_220243: setOwnership takes a patch object (OwnershipPatch) instead of a grade; the grade tests
 * pass `{ grade }` and a new block covers the other fields.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
// fetch is mocked via vi.stubGlobal, not vi.mock(), see vitest.setup.ts
import { getCollection, setOwnership, setOwnershipBulk } from '@/lib/collection-api';

function stubFetchResolving(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const COIN = {
  id: 'coin-1',
  country: 'USA',
  denomination: '1 Cent',
  year: 1909,
  mintMark: 'S',
  variety: '',
  name: 'Lincoln Wheat Cent',
  ...NO_COIN_PHOTOS,
  diameterMm: null,
  weightG: null,
  thicknessMm: null,
  material: null,
  mintage: null,
  isKeyDate: false,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const OWNERSHIP_ITEM = {
  coinId: 'coin-1',
  coin: COIN,
  ownedAt: new Date('2026-01-02T00:00:00.000Z'),
};

describe('collection-api', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('criterion 6: getCollection calls GET /collection and returns OwnershipItem[]', () => {
    it('requests /collection with no query string when no filters are given', async () => {
      const fetchMock = stubFetchResolving(200, []);
      await getCollection();
      const [url] = fetchMock.mock.calls[0] as [string];
      expect(url.endsWith('/collection')).toBe(true);
    });

    it('includes country and year in the query string when provided', async () => {
      const fetchMock = stubFetchResolving(200, [OWNERSHIP_ITEM]);
      await getCollection({ country: 'USA', year: 1909 });
      const [url] = fetchMock.mock.calls[0] as [string];
      expect(url).toContain('country=USA');
      expect(url).toContain('year=1909');
    });

    it('omits empty/undefined filter values from the query string', async () => {
      const fetchMock = stubFetchResolving(200, []);
      await getCollection({ country: '', year: undefined });
      const [url] = fetchMock.mock.calls[0] as [string];
      expect(url.endsWith('/collection')).toBe(true);
    });

    it('returns the raw OwnershipItem[] body', async () => {
      stubFetchResolving(200, [OWNERSHIP_ITEM]);
      await expect(getCollection()).resolves.toEqual([OWNERSHIP_ITEM]);
    });
  });

  describe('criterion 6: setOwnership calls PATCH /collection/:coinId with { owned }', () => {
    it('sends owned: true and returns the SetOwnershipResponse', async () => {
      const response = { coinId: 'coin-1', owned: true, ownedAt: '2026-01-02T00:00:00.000Z' };
      const fetchMock = stubFetchResolving(200, response);
      const result = await setOwnership('coin-1', true);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url.endsWith('/collection/coin-1')).toBe(true);
      expect(init.method).toBe('PATCH');
      expect(JSON.parse(init.body as string)).toEqual({ owned: true });
      expect(result).toEqual(response);
    });

    it('sends owned: false explicitly (never a client-side toggle)', async () => {
      const fetchMock = stubFetchResolving(200, { coinId: 'coin-1', owned: false, ownedAt: null });
      await setOwnership('coin-1', false);
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toEqual({ owned: false });
    });

    it('propagates a rejection when the request fails', async () => {
      stubFetchResolving(404, { message: 'Coin not found' });
      await expect(setOwnership('missing', true)).rejects.toThrow();
    });
  });

  describe('run_20261102_220909 criterion 3: setOwnership grade in the patch', () => {
    it('sends exactly { owned } with no grade key when there is no patch', async () => {
      const fetchMock = stubFetchResolving(200, { coinId: 'coin-1', owned: true, ownedAt: null });
      await setOwnership('coin-1', true);
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(init.body).toBe(JSON.stringify({ owned: true }));
      expect(init.body as string).not.toContain('grade');
    });

    it('sends { owned, grade } for a grade', async () => {
      const fetchMock = stubFetchResolving(200, { coinId: 'coin-1', owned: true, ownedAt: null });
      await setOwnership('coin-1', true, { grade: 'VF' });
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url.endsWith('/collection/coin-1')).toBe(true);
      expect(init.method).toBe('PATCH');
      expect(JSON.parse(init.body as string)).toEqual({ owned: true, grade: 'VF' });
    });

    it('sends a different grade code for a different argument', async () => {
      const fetchMock = stubFetchResolving(200, { coinId: 'coin-1', owned: true, ownedAt: null });
      await setOwnership('coin-1', true, { grade: 'UNC' });
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toEqual({ owned: true, grade: 'UNC' });
    });

    it('keeps an explicit null grade in the body', async () => {
      const fetchMock = stubFetchResolving(200, { coinId: 'coin-1', owned: true, ownedAt: null });
      await setOwnership('coin-1', true, { grade: null });
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(init.body as string) as Record<string, unknown>;
      expect(body).toEqual({ owned: true, grade: null });
      expect('grade' in body).toBe(true);
    });
  });

  describe('run_20261212_220243: setOwnership patch with the other fields', () => {
    it('sends every field of the patch next to owned', async () => {
      const fetchMock = stubFetchResolving(200, { coinId: 'coin-1', owned: true, ownedAt: null });
      await setOwnership('coin-1', true, {
        grade: 'F',
        quantity: 3,
        pricePaid: '1450.00',
        currency: 'EUR',
        note: 'fair',
      });
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toEqual({
        owned: true,
        grade: 'F',
        quantity: 3,
        pricePaid: '1450.00',
        currency: 'EUR',
        note: 'fair',
      });
    });

    it('sends only the keys in the patch', async () => {
      const fetchMock = stubFetchResolving(200, { coinId: 'coin-1', owned: true, ownedAt: null });
      await setOwnership('coin-1', true, { quantity: 2 });
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toEqual({ owned: true, quantity: 2 });
    });

    it('keeps nulls for price, currency and note', async () => {
      const fetchMock = stubFetchResolving(200, { coinId: 'coin-1', owned: true, ownedAt: null });
      await setOwnership('coin-1', true, { pricePaid: null, currency: null, note: null });
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(init.body as string) as Record<string, unknown>;
      expect(body).toEqual({ owned: true, pricePaid: null, currency: null, note: null });
    });

    it('returns the removed values from a removal response', async () => {
      const removed = { grade: 'F', quantity: 2, pricePaid: '3.00', currency: 'USD', note: null };
      stubFetchResolving(200, { coinId: 'coin-1', owned: false, ownedAt: null, grade: null, removed });
      await expect(setOwnership('coin-1', false)).resolves.toMatchObject({ removed });
    });
  });

  describe('criterion 10: setOwnershipBulk calls PATCH /collection with { coinIds, owned }', () => {
    it('sends one PATCH to /collection (no coin id in the path) with the ids and owned: true', async () => {
      const response = { coinIds: ['coin-1', 'coin-2'], owned: true };
      const fetchMock = stubFetchResolving(200, response);

      const result = await setOwnershipBulk(['coin-1', 'coin-2'], true);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url.endsWith('/collection')).toBe(true);
      expect(init.method).toBe('PATCH');
      expect(JSON.parse(init.body as string)).toEqual({ coinIds: ['coin-1', 'coin-2'], owned: true });
      expect(result).toEqual(response);
    });

    it('sends owned: false explicitly', async () => {
      const fetchMock = stubFetchResolving(200, { coinIds: ['coin-3'], owned: false });
      await setOwnershipBulk(['coin-3'], false);
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toEqual({ coinIds: ['coin-3'], owned: false });
    });

    it('propagates a rejection when the request fails', async () => {
      stubFetchResolving(404, { message: 'Coin not found' });
      await expect(setOwnershipBulk(['missing'], true)).rejects.toThrow();
    });
  });
});
