/**
 * Tests for: data-reports-api
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Web: shared pieces (data-reports-api.ts) and
 *                  § Interface Contract → Web lib: data-reports-api
 * Covers criteria: #2, #4, #5, #6 (from prd.md), at the client boundary
 *
 * CONTRACT_GAP: none.
 *
 * fetch is stubbed with vi.stubGlobal (not vi.mock), like admin-api.test.ts, so the real apiFetch runs and the
 * URL, method and JSON body of each wrapper are what is asserted.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createDataReport,
  getAdminDataReports,
  getAdminDataReportsOpenCount,
  getMyDataReports,
  resolveDataReport,
} from '@/lib/data-reports-api';

function stubFetchResolving(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const COIN_ID = '7e57c011-0000-4000-8000-000000000001';
const OTHER_COIN_ID = '7e57c011-0000-4000-8000-000000000002';
const REPORT_ID = '7e57ca70-0000-4000-8000-000000000001';

describe('data-reports-api', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('createDataReport', () => {
    it('POSTs the body as JSON to /catalog/:id/reports and returns the report', async () => {
      const created = { id: REPORT_ID, status: 'open' };
      const fetchMock = stubFetchResolving(201, created);
      const body = { category: 'mintage' as const, suggestedValue: '484000', note: 'Check' };

      await expect(createDataReport(COIN_ID, body)).resolves.toEqual(created);

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url.endsWith(`/catalog/${COIN_ID}/reports`)).toBe(true);
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body as string)).toEqual(body);
    });

    it('uses the given coin id and body (a second combination differs)', async () => {
      const fetchMock = stubFetchResolving(201, {});

      await createDataReport(OTHER_COIN_ID, { category: 'photo' });

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url.endsWith(`/catalog/${OTHER_COIN_ID}/reports`)).toBe(true);
      expect(url).not.toContain(COIN_ID);
      expect(JSON.parse(init.body as string)).toEqual({ category: 'photo' });
    });

    it.each([400, 404, 409, 429, 500])('rejects with an ApiError carrying status %i', async (status) => {
      stubFetchResolving(status, { message: 'nope' });

      await expect(createDataReport(COIN_ID, { category: 'photo' })).rejects.toMatchObject({ status });
    });

    it('keeps the per-field messages of a 400 in details', async () => {
      stubFetchResolving(400, { message: ['suggestedValue must be digits', 'note is required for this category'] });

      await expect(createDataReport(COIN_ID, { category: 'other' })).rejects.toMatchObject({
        status: 400,
        details: ['suggestedValue must be digits', 'note is required for this category'],
      });
    });
  });

  describe('getMyDataReports', () => {
    it('GETs /reports/mine with no query when no coin is given', async () => {
      const fetchMock = stubFetchResolving(200, []);

      await getMyDataReports();

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit | undefined];
      expect(url.endsWith('/reports/mine')).toBe(true);
      expect(url).not.toContain('?');
      expect(init?.method ?? 'GET').toBe('GET');
    });

    it('adds the encoded coinId when one is given', async () => {
      const fetchMock = stubFetchResolving(200, []);

      await getMyDataReports(COIN_ID);
      await getMyDataReports('a b&c');

      const urls = fetchMock.mock.calls.map(([url]) => url as string);
      expect(urls[0].endsWith(`/reports/mine?coinId=${COIN_ID}`)).toBe(true);
      expect(urls[1].endsWith('/reports/mine?coinId=a%20b%26c')).toBe(true);
    });

    it('returns the array as-is', async () => {
      const rows = [{ id: 'a' }, { id: 'b' }];
      stubFetchResolving(200, rows);

      await expect(getMyDataReports()).resolves.toEqual(rows);
    });
  });

  describe('getAdminDataReports', () => {
    it('sends both filters, always', async () => {
      const fetchMock = stubFetchResolving(200, { openCount: 0, total: 0, truncated: false, groups: [] });

      await getAdminDataReports('open', 'all');
      await getAdminDataReports('fixed', 'mintage');

      const urls = fetchMock.mock.calls.map(([url]) => url as string);
      expect(urls[0].endsWith('/admin/reports?status=open&category=all')).toBe(true);
      expect(urls[1].endsWith('/admin/reports?status=fixed&category=mintage')).toBe(true);
    });

    it('rejects with an ApiError carrying status 403 for a non-admin', async () => {
      stubFetchResolving(403, { message: 'Forbidden resource' });

      await expect(getAdminDataReports('open', 'all')).rejects.toMatchObject({ status: 403 });
    });
  });

  describe('getAdminDataReportsOpenCount', () => {
    it('GETs /admin/reports/open-count and returns the body', async () => {
      const fetchMock = stubFetchResolving(200, { open: 3 });

      await expect(getAdminDataReportsOpenCount()).resolves.toEqual({ open: 3 });

      const [url] = fetchMock.mock.calls[0] as [string];
      expect(url.endsWith('/admin/reports/open-count')).toBe(true);
    });
  });

  describe('resolveDataReport', () => {
    it('PATCHes /admin/reports/:id with the body as JSON', async () => {
      const fetchMock = stubFetchResolving(200, { id: REPORT_ID, status: 'fixed' });

      await resolveDataReport(REPORT_ID, { status: 'fixed', reply: 'Done' });

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url.endsWith(`/admin/reports/${REPORT_ID}`)).toBe(true);
      expect(init.method).toBe('PATCH');
      expect(JSON.parse(init.body as string)).toEqual({ status: 'fixed', reply: 'Done' });
    });

    it('sends a reopen body without a reply key, and another id in the path', async () => {
      const fetchMock = stubFetchResolving(200, { id: 'other', status: 'open' });

      await resolveDataReport('other', { status: 'open' });

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url.endsWith('/admin/reports/other')).toBe(true);
      expect(JSON.parse(init.body as string)).toEqual({ status: 'open' });
      expect(JSON.parse(init.body as string)).not.toHaveProperty('reply');
    });

    it.each([400, 404, 409])('rejects with an ApiError carrying status %i', async (status) => {
      stubFetchResolving(status, { message: 'nope' });

      await expect(resolveDataReport(REPORT_ID, { status: 'fixed' })).rejects.toMatchObject({ status });
    });
  });
});
