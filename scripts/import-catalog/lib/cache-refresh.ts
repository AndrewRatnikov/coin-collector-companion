/**
 * After the catalog import or seed:canonical has written to the database, ask the API to drop its
 * public cache, then the web app to expire its cached API responses, so new coins, photos and
 * checklists show at once instead of after up to 24 hours (ADR
 * 2026-12-25-public-reads-served-from-api-memory).
 *
 * Best effort: a missing setting or a failed call prints a warning and never changes the outcome of
 * the run. The secret is sent only as a request header and never printed.
 *
 * Settings (read from the environment, e.g. apps/api/.env):
 *   CACHE_REFRESH_SECRET   the same value as CACHE_REFRESH_SECRET on Render and Vercel
 *   CACHE_REFRESH_API_URL  the API base URL with its prefix, e.g. https://api.coincompanion.app/api/v1
 *   CACHE_REFRESH_WEB_URL  the site's origin, e.g. https://coincompanion.app
 */

export const CACHE_REFRESH_TIMEOUT_MS = 30_000;

export interface CacheRefreshDeps {
  env: Record<string, string | undefined>;
  fetch: typeof fetch;
  log: (message: string) => void;
  warn: (message: string) => void;
}

export interface CacheRefreshResult {
  api: 'refreshed' | 'failed' | 'skipped';
  web: 'refreshed' | 'failed' | 'skipped';
}

const STALE_NOTE = 'Public pages may show the old data for up to 24 hours.';

function trimmed(value: string | undefined): string {
  return (value ?? '').trim();
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.name === 'TimeoutError' || error.name === 'AbortError'
      ? `no answer within ${CACHE_REFRESH_TIMEOUT_MS / 1000} s`
      : error.message;
  }
  return String(error);
}

async function post(deps: CacheRefreshDeps, url: string, secret: string): Promise<string | null> {
  try {
    const response = await deps.fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(CACHE_REFRESH_TIMEOUT_MS),
    });
    return response.ok ? null : `HTTP ${response.status}`;
  } catch (error) {
    return describeError(error);
  }
}

export async function refreshPublicCaches(deps: CacheRefreshDeps): Promise<CacheRefreshResult> {
  const secret = trimmed(deps.env.CACHE_REFRESH_SECRET);
  const apiUrl = trimmed(deps.env.CACHE_REFRESH_API_URL).replace(/\/+$/, '');
  const webUrl = trimmed(deps.env.CACHE_REFRESH_WEB_URL).replace(/\/+$/, '');

  const missing = [
    !secret && 'CACHE_REFRESH_SECRET',
    !apiUrl && 'CACHE_REFRESH_API_URL',
    !webUrl && 'CACHE_REFRESH_WEB_URL',
  ].filter((name): name is string => Boolean(name));
  if (!secret || (!apiUrl && !webUrl)) {
    deps.warn(`Warning: caches not refreshed (${missing.join(', ')} not set). ${STALE_NOTE}`);
    return { api: 'skipped', web: 'skipped' };
  }

  // The API first: the web app refills its cache from the API.
  let api: CacheRefreshResult['api'] = 'skipped';
  if (apiUrl) {
    const target = `${apiUrl}/cache/clear`;
    const error = await post(deps, target, secret);
    api = error ? 'failed' : 'refreshed';
    if (error) deps.warn(`Warning: the API cache was not cleared (POST ${target}: ${error}). ${STALE_NOTE}`);
    else deps.log(`API cache cleared (POST ${target}).`);
  } else {
    deps.warn(`Warning: the API cache was not cleared (CACHE_REFRESH_API_URL not set). ${STALE_NOTE}`);
  }

  if (!webUrl) {
    deps.warn(`Warning: the web cache was not refreshed (CACHE_REFRESH_WEB_URL not set). ${STALE_NOTE}`);
    return { api, web: 'skipped' };
  }
  if (api !== 'refreshed') {
    // Refreshing the web app now would only refill it with the API's old answers.
    deps.warn('Warning: the web cache was not refreshed either, because the API still has the old data.');
    return { api, web: 'skipped' };
  }

  const target = `${webUrl}/api/revalidate`;
  const error = await post(deps, target, secret);
  if (error) {
    deps.warn(`Warning: the web cache was not refreshed (POST ${target}: ${error}). ${STALE_NOTE}`);
    return { api, web: 'failed' };
  }
  deps.log(`Web cache refreshed (POST ${target}).`);
  return { api, web: 'refreshed' };
}

/** The real environment, fetch and console. */
export function defaultCacheRefreshDeps(): CacheRefreshDeps {
  return {
    env: process.env,
    fetch: globalThis.fetch,
    log: (message) => console.log(message),
    warn: (message) => console.warn(message),
  };
}
