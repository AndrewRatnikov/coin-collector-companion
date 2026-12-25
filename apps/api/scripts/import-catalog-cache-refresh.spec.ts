/**
 * Tests for: scripts/import-catalog/lib/cache-refresh.ts (refreshPublicCaches) and refreshAfterImport in
 * scripts/import-catalog/import-coins.ts.
 * Covers: the API route is called first, then the web route, both with the secret as a Bearer header; a missing
 * setting, an HTTP error, a network error or a timeout only warns (and the web is skipped when the API failed);
 * the secret is never printed; --check and a run that changed nothing call nothing.
 */

import {
  defaultCacheRefreshDeps,
  refreshPublicCaches,
  type CacheRefreshDeps,
} from '../../../scripts/import-catalog/lib/cache-refresh';
import { refreshAfterImport, type FileImportResult } from '../../../scripts/import-catalog/import-coins';

const SECRET = 'super-secret-value-123';
const ENV = {
  CACHE_REFRESH_SECRET: ` ${SECRET} `,
  CACHE_REFRESH_API_URL: 'https://api.example.test/api/v1/',
  CACHE_REFRESH_WEB_URL: 'https://example.test',
};

function deps(env: Record<string, string | undefined>, fetchImpl: jest.Mock): CacheRefreshDeps & { output: () => string } {
  const lines: string[] = [];
  return {
    env,
    fetch: fetchImpl as unknown as typeof fetch,
    log: (m) => lines.push(`log: ${m}`),
    warn: (m) => lines.push(`warn: ${m}`),
    output: () => lines.join('\n'),
  };
}

const ok = () => jest.fn().mockResolvedValue({ ok: true, status: 204 });

describe('refreshPublicCaches', () => {
  it('clears the API first, then the web app, sending the secret as a Bearer header', async () => {
    const fetchMock = ok();
    const d = deps(ENV, fetchMock);
    await expect(refreshPublicCaches(d)).resolves.toEqual({ api: 'refreshed', web: 'refreshed' });

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://api.example.test/api/v1/cache/clear',
      'https://example.test/api/revalidate',
    ]);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init).toEqual(
        expect.objectContaining({ method: 'POST', headers: { Authorization: `Bearer ${SECRET}` }, signal: expect.any(AbortSignal) }),
      );
    }
    expect(d.output()).toContain('API cache cleared');
    expect(d.output()).toContain('Web cache refreshed');
    expect(d.output()).not.toContain(SECRET);
  });

  it.each([
    ['nothing set', {}],
    ['no secret', { ...ENV, CACHE_REFRESH_SECRET: '  ' }],
    ['no URLs', { CACHE_REFRESH_SECRET: SECRET }],
  ])('warns and calls nothing when %s', async (_name, env) => {
    const fetchMock = ok();
    const d = deps(env, fetchMock);
    await expect(refreshPublicCaches(d)).resolves.toEqual({ api: 'skipped', web: 'skipped' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(d.output()).toMatch(/^warn: Warning: caches not refreshed \(.*not set\)\. Public pages may show the old data/);
  });

  it('refreshes only the API when the web URL is missing, and says so', async () => {
    const fetchMock = ok();
    const d = deps({ ...ENV, CACHE_REFRESH_WEB_URL: undefined }, fetchMock);
    await expect(refreshPublicCaches(d)).resolves.toEqual({ api: 'refreshed', web: 'skipped' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(d.output()).toContain('CACHE_REFRESH_WEB_URL not set');
  });

  it('warns on an HTTP error from the API and skips the web app', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: false, status: 401 });
    const d = deps(ENV, fetchMock);
    await expect(refreshPublicCaches(d)).resolves.toEqual({ api: 'failed', web: 'skipped' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(d.output()).toContain('the API cache was not cleared (POST https://api.example.test/api/v1/cache/clear: HTTP 401)');
    expect(d.output()).toContain('the web cache was not refreshed either');
    expect(d.output()).not.toContain(SECRET);
  });

  it('warns on a network error or a timeout without throwing', async () => {
    const network = deps(ENV, jest.fn().mockRejectedValue(new Error('getaddrinfo ENOTFOUND api.example.test')));
    await expect(refreshPublicCaches(network)).resolves.toEqual({ api: 'failed', web: 'skipped' });
    expect(network.output()).toContain('ENOTFOUND');

    const timeout = Object.assign(new Error('aborted'), { name: 'TimeoutError' });
    const slow = deps(ENV, jest.fn().mockRejectedValue(timeout));
    await refreshPublicCaches(slow);
    expect(slow.output()).toContain('no answer within 30 s');
  });

  it('warns when the web route fails after the API was cleared', async () => {
    const fetchMock = jest.fn().mockResolvedValueOnce({ ok: true, status: 204 }).mockResolvedValueOnce({ ok: false, status: 500 });
    const d = deps(ENV, fetchMock);
    await expect(refreshPublicCaches(d)).resolves.toEqual({ api: 'refreshed', web: 'failed' });
    expect(d.output()).toContain('the web cache was not refreshed (POST https://example.test/api/revalidate: HTTP 500)');
  });

  it('defaults to process.env, global fetch and the console', () => {
    const d = defaultCacheRefreshDeps();
    expect(d.env).toBe(process.env);
    expect(d.fetch).toBe(globalThis.fetch);
  });
});

describe('refreshAfterImport', () => {
  const result = (created: number, updated: number): FileImportResult => ({
    name: 'Series',
    filePath: '/x.json',
    created,
    updated,
    unchanged: 3,
    conflicts: [],
    total: created + updated + 3,
  });

  it('calls nothing for --check', async () => {
    const fetchMock = ok();
    await expect(refreshAfterImport([result(5, 1)], true, deps(ENV, fetchMock))).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('calls nothing when no coin was created or updated', async () => {
    const fetchMock = ok();
    await expect(refreshAfterImport([result(0, 0), result(0, 0)], false, deps(ENV, fetchMock))).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refreshes both caches after a run that wrote', async () => {
    const fetchMock = ok();
    await expect(refreshAfterImport([result(0, 0), result(0, 2)], false, deps(ENV, fetchMock))).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('still resolves when the refresh fails', async () => {
    const fetchMock = jest.fn().mockRejectedValue(new Error('offline'));
    await expect(refreshAfterImport([result(1, 0)], false, deps(ENV, fetchMock))).resolves.toBe(true);
  });
});
