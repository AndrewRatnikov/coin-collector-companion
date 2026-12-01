/**
 * Tests for: public-sets-api
 * Contract source: runs/run_20260721_161448/plan.md § Interface Contract → Module: public-sets-api
 *                   runs/run_20261130_224602/plan.md § Interface Contract → Module: public-sets-api.ts
 * Covers criteria: #2 (from run_20260721_161448's prd.md), #1, #18 (from run_20261130_224602's prd.md)
 *
 * run_20261130_224602: new tests at the end pin q, origin and sort in the query string and that undefined
 * keys are skipped. The existing tests are unchanged.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// fetch is mocked via vi.stubGlobal, not vi.mock(), see vitest.setup.ts
import { getPublicSet, getPublicSets } from '@/lib/public-sets-api';

function stubFetchResolving(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const SUMMARY = {
  id: 'u1',
  userId: 'user-1',
  name: 'Public Set',
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('public-sets-api', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('criterion 2: getPublicSets calls GET /sets/public and returns a PaginatedResponse', () => {
    it('requests /sets/public with no query string when no filters are given', async () => {
      const fetchMock = stubFetchResolving(200, { items: [], page: 1, limit: 20, total: 0 });
      await getPublicSets();
      const [url] = fetchMock.mock.calls[0] as [string];
      expect(url.endsWith('/sets/public')).toBe(true);
    });

    it('includes page/limit in the query string when provided', async () => {
      const fetchMock = stubFetchResolving(200, { items: [], page: 2, limit: 10, total: 15 });
      await getPublicSets({ page: 2, limit: 10 });
      const [url] = fetchMock.mock.calls[0] as [string];
      expect(url).toContain('page=2');
      expect(url).toContain('limit=10');
    });

    it('returns the PaginatedResponse<UserSetSummary> body', async () => {
      const body = { items: [SUMMARY], page: 1, limit: 20, total: 1 };
      stubFetchResolving(200, body);
      await expect(getPublicSets()).resolves.toEqual(body);
    });
  });

  describe('criterion 2: getPublicSet calls GET /sets/public/:id', () => {
    it('requests /sets/public/:id with the given id', async () => {
      const detail = { ...SUMMARY, coins: [] };
      const fetchMock = stubFetchResolving(200, detail);
      await getPublicSet('u1');
      const [url] = fetchMock.mock.calls[0] as [string];
      expect(url.endsWith('/sets/public/u1')).toBe(true);
    });

    it('returns the UserSetDetail body including its coins array', async () => {
      const detail = {
        ...SUMMARY,
        coins: [{ id: 'usc-1', position: 0, coin: { id: 'coin-1' } }],
      };
      stubFetchResolving(200, detail);
      await expect(getPublicSet('u1')).resolves.toEqual(detail);
    });

    it('propagates a rejection when the public set is not found', async () => {
      stubFetchResolving(404, { message: 'Not found' });
      await expect(getPublicSet('missing')).rejects.toThrow();
    });
  });

  describe('run_20261130_224602 criteria 1, 18: q, origin and sort go into the query string', () => {
    function searchParamsOf(fetchMock: ReturnType<typeof stubFetchResolving>) {
      const [url] = fetchMock.mock.calls[0] as [string];
      return new URL(url, 'http://localhost').searchParams;
    }

    it('sends q, origin and sort next to page and limit', async () => {
      const fetchMock = stubFetchResolving(200, { items: [], page: 2, limit: 20, total: 0 });
      await getPublicSets({ page: 2, limit: 20, q: 'wheat', origin: 'collector', sort: 'coins_desc' });
      const params = searchParamsOf(fetchMock);

      expect(params.get('page')).toBe('2');
      expect(params.get('limit')).toBe('20');
      expect(params.get('q')).toBe('wheat');
      expect(params.get('origin')).toBe('collector');
      expect(params.get('sort')).toBe('coins_desc');
    });

    it('sends whichever values it is given (a second combination differs)', async () => {
      const fetchMock = stubFetchResolving(200, { items: [], page: 1, limit: 20, total: 0 });
      await getPublicSets({ q: 'morgan dollars', origin: 'blank', sort: 'name_asc' });
      const params = searchParamsOf(fetchMock);

      expect(params.get('q')).toBe('morgan dollars');
      expect(params.get('origin')).toBe('blank');
      expect(params.get('sort')).toBe('name_asc');
    });

    it('skips keys whose value is undefined', async () => {
      const fetchMock = stubFetchResolving(200, { items: [], page: 1, limit: 20, total: 0 });
      await getPublicSets({ page: 1, limit: 20, q: undefined, origin: undefined, sort: 'newest' });
      const params = searchParamsOf(fetchMock);

      expect(params.has('q')).toBe(false);
      expect(params.has('origin')).toBe(false);
      expect(params.get('sort')).toBe('newest');
    });

    it('encodes special characters in q so they survive the round trip', async () => {
      const fetchMock = stubFetchResolving(200, { items: [], page: 1, limit: 20, total: 0 });
      await getPublicSets({ q: 'a&b=c #1' });

      expect(searchParamsOf(fetchMock).get('q')).toBe('a&b=c #1');
    });

    it('returns the counts field of the response body', async () => {
      const body = {
        items: [],
        page: 1,
        limit: 20,
        total: 0,
        counts: { all: 5, checklist: 1, collector: 2, blank: 2 },
      };
      stubFetchResolving(200, body);

      await expect(getPublicSets({ q: 'none' })).resolves.toEqual(body);
    });
  });
});
