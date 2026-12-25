import 'server-only';

import { createHash, timingSafeEqual } from 'node:crypto';
import { CACHE_TAGS, type CacheTag } from '@/lib/server-api';

/**
 * POST /api/revalidate: expires the cached API responses (tags `catalog` and `sets`) right after a
 * catalog import or seed, so coin pages show new photos at once instead of after up to 24 hours
 * (ADR 2026-12-25-public-reads-served-from-api-memory). The import calls the API's
 * POST /cache/clear first, so the pages refill from fresh API data.
 *
 * Off (404) unless CACHE_REFRESH_SECRET is set; the caller sends it as `Authorization: Bearer <secret>`,
 * compared in constant time. At most REVALIDATE_LIMIT calls per REVALIDATE_WINDOW_MS per server
 * instance, whatever the outcome, so the secret can't be guessed quickly.
 */
export const REVALIDATE_LIMIT = 5;
export const REVALIDATE_WINDOW_MS = 60_000;

export function secretsMatch(given: string, expected: string): boolean {
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/** A fixed-window counter: true while fewer than `limit` calls were made in the current window. */
export function createRateLimiter(limit: number, windowMs: number, now: () => number = Date.now) {
  let windowStart = -Infinity;
  let count = 0;
  return (): boolean => {
    const time = now();
    if (time - windowStart >= windowMs) {
      windowStart = time;
      count = 0;
    }
    count += 1;
    return count <= limit;
  };
}

export type RevalidateOutcome =
  | { status: 404 }
  | { status: 429 }
  | { status: 401 }
  | { status: 200; revalidated: CacheTag[] };

export function handleRevalidate(
  authorization: string | null,
  deps: {
    secret: string | undefined;
    allow: () => boolean;
    expire: (tag: CacheTag) => void;
  },
): RevalidateOutcome {
  const secret = deps.secret?.trim();
  if (!secret) return { status: 404 };
  if (!deps.allow()) return { status: 429 };
  const match = /^Bearer (.+)$/.exec(authorization ?? '');
  if (!match || !secretsMatch(match[1].trim(), secret)) return { status: 401 };
  for (const tag of CACHE_TAGS) deps.expire(tag);
  return { status: 200, revalidated: [...CACHE_TAGS] };
}
