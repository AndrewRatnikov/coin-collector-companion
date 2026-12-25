/**
 * Tests for: POST /api/revalidate (app/api/revalidate/route.ts) and lib/revalidate-request.ts.
 * Covers: off (404) without CACHE_REFRESH_SECRET, 401 for a missing or wrong secret, 200 expiring the `catalog` and
 * `sets` tags immediately ({ expire: 0 }) for the right one, the per-instance rate limit, and the constant-time
 * comparison.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const revalidateTagMock = vi.fn();
vi.mock('next/cache', () => ({ revalidateTag: (...args: unknown[]) => revalidateTagMock(...args) }));

import { createRateLimiter, handleRevalidate, secretsMatch } from '@/lib/revalidate-request';

const SECRET = 'web-refresh-secret-0123456789';

function post(authorization?: string): Request {
  return new Request('https://example.test/api/revalidate', {
    method: 'POST',
    headers: authorization ? { Authorization: authorization } : {},
  });
}

async function loadRoute() {
  vi.resetModules();
  return import('./route');
}

describe('POST /api/revalidate', () => {
  beforeEach(() => {
    revalidateTagMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is off (404) without CACHE_REFRESH_SECRET', async () => {
    vi.stubEnv('CACHE_REFRESH_SECRET', '');
    const { POST } = await loadRoute();
    expect(POST(post(`Bearer ${SECRET}`)).status).toBe(404);
    expect(revalidateTagMock).not.toHaveBeenCalled();
  });

  it.each([undefined, SECRET, 'Bearer wrong', `Basic ${SECRET}`])('answers 401 for Authorization %p', async (header) => {
    vi.stubEnv('CACHE_REFRESH_SECRET', SECRET);
    const { POST } = await loadRoute();
    expect(POST(post(header)).status).toBe(401);
    expect(revalidateTagMock).not.toHaveBeenCalled();
  });

  it('expires the catalog and sets tags at once for the right secret', async () => {
    vi.stubEnv('CACHE_REFRESH_SECRET', ` ${SECRET} `);
    const { POST } = await loadRoute();
    const res = POST(post(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ revalidated: ['catalog', 'sets'] });
    expect(revalidateTagMock.mock.calls).toEqual([
      ['catalog', { expire: 0 }],
      ['sets', { expire: 0 }],
    ]);
  });

  it('answers 429 after 5 calls in a minute, right secret or not', async () => {
    vi.stubEnv('CACHE_REFRESH_SECRET', SECRET);
    const { POST } = await loadRoute();
    for (let i = 0; i < 5; i++) expect(POST(post('Bearer wrong')).status).toBe(401);
    expect(POST(post(`Bearer ${SECRET}`)).status).toBe(429);
    expect(revalidateTagMock).not.toHaveBeenCalled();
  });

  it('is a dynamic Node route', async () => {
    const route = await loadRoute();
    expect(route.runtime).toBe('nodejs');
    expect(route.dynamic).toBe('force-dynamic');
  });
});

describe('revalidate-request helpers', () => {
  it('secretsMatch compares whole values', () => {
    expect(secretsMatch(SECRET, SECRET)).toBe(true);
    expect(secretsMatch(SECRET.slice(0, -1), SECRET)).toBe(false);
    expect(secretsMatch('', SECRET)).toBe(false);
  });

  it('the rate limiter opens a new window after windowMs', () => {
    let clock = 0;
    const allow = createRateLimiter(2, 1000, () => clock);
    expect([allow(), allow(), allow()]).toEqual([true, true, false]);
    clock = 999;
    expect(allow()).toBe(false);
    clock = 1000;
    expect([allow(), allow(), allow()]).toEqual([true, true, false]);
  });

  it('handleRevalidate checks the limit before the secret', () => {
    const expire = vi.fn();
    expect(handleRevalidate(`Bearer ${SECRET}`, { secret: SECRET, allow: () => false, expire })).toEqual({ status: 429 });
    expect(expire).not.toHaveBeenCalled();
  });
});
