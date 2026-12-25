/**
 * Tests for: PublicCacheService (apps/api/src/public-cache/public-cache.service.ts).
 * Covers: PUBLIC_CACHE parsing, the off switch (every call reaches the loader), spot prices kept in memory with the
 * `stale` flag computed per request, the reload after the daily fetch (and a failed reload), and tag invalidation
 * across responses and pinned values.
 */

import { publicCacheEnabled } from './public-cache.service';
import { publicCacheForTests } from './testing';

const FETCHED_AT = new Date('2026-12-20T06:00:00.000Z');

function spotPriceDb() {
  const findFirst = jest.fn(async ({ where }: { where: { metal: string } }) =>
    where.metal === 'silver'
      ? { pricePerOztUsd: '30.5000', fetchedAt: FETCHED_AT }
      : { pricePerOztUsd: '2600.0000', fetchedAt: FETCHED_AT },
  );
  return { spotPrice: { findFirst } };
}

describe('publicCacheEnabled', () => {
  it.each([undefined, '', 'on', 'true', '1', 'yes'])('leaves the cache on for %p', (value) => {
    expect(publicCacheEnabled(value)).toBe(true);
  });

  it.each(['off', 'OFF', ' false ', '0'])('turns it off for %p', (value) => {
    expect(publicCacheEnabled(value)).toBe(false);
  });
});

describe('PublicCacheService', () => {
  it('calls the loader every time when the cache is off', async () => {
    const cache = publicCacheForTests({}, { enabled: false });
    const load = jest.fn(async () => 'x');
    await cache.remember('k', ['coins'], load);
    await cache.remember('k', ['coins'], load);
    await cache.rememberPinned('p', ['coins'], load);
    await cache.rememberPinned('p', ['coins'], load);
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('reads the spot prices once, then computes `stale` against the current time on every call', async () => {
    // 71 hours after the fetch: one hour short of the 72-hour staleness limit.
    let clock = FETCHED_AT.getTime() + 71 * 3_600_000;
    const db = spotPriceDb();
    const cache = publicCacheForTests(db, { enabled: true, now: () => clock });

    const fresh = await cache.latestSpotPrices();
    expect(fresh).toEqual({
      silver: { pricePerOztUsd: 30.5, fetchedAt: FETCHED_AT.toISOString(), stale: false },
      gold: { pricePerOztUsd: 2600, fetchedAt: FETCHED_AT.toISOString(), stale: false },
    });

    clock += 2 * 3_600_000; // past the limit, well inside the 24-hour TTL: no reload
    const later = await cache.latestSpotPrices();
    expect(later.silver?.stale).toBe(true);
    expect(later.gold?.stale).toBe(true);
    // Two metals, one query each, once.
    expect(db.spotPrice.findFirst).toHaveBeenCalledTimes(2);
  });

  it('reads the spot prices from the database on every call when the cache is off', async () => {
    const db = spotPriceDb();
    const cache = publicCacheForTests(db, { enabled: false });
    await cache.latestSpotPrices();
    await cache.latestSpotPrices();
    expect(db.spotPrice.findFirst).toHaveBeenCalledTimes(4);
  });

  it('reloadSpotPrices loads the new prices at once', async () => {
    const db = spotPriceDb();
    const cache = publicCacheForTests(db, { enabled: true });
    await cache.latestSpotPrices();
    db.spotPrice.findFirst.mockImplementation(async () => ({ pricePerOztUsd: '31.0000', fetchedAt: new Date() }));

    await cache.reloadSpotPrices();
    expect(db.spotPrice.findFirst).toHaveBeenCalledTimes(4);

    const prices = await cache.latestSpotPrices();
    expect(prices.silver?.pricePerOztUsd).toBe(31);
    expect(db.spotPrice.findFirst).toHaveBeenCalledTimes(4);
  });

  it('a failed reload is logged, not thrown, and the next request loads the prices', async () => {
    const db = spotPriceDb();
    const cache = publicCacheForTests(db, { enabled: true });
    const errorSpy = jest.spyOn((cache as unknown as { logger: { error: () => void } }).logger, 'error').mockImplementation(() => undefined);
    db.spotPrice.findFirst.mockRejectedValueOnce(new Error('no connection'));

    await expect(cache.reloadSpotPrices()).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('no connection'));

    const prices = await cache.latestSpotPrices();
    expect(prices.silver?.pricePerOztUsd).toBe(30.5);
  });

  it('invalidate drops the tagged responses and pinned values; clear drops everything', async () => {
    const cache = publicCacheForTests({}, { enabled: true });
    const load = jest.fn(async () => 'v');
    await cache.remember('list', ['coins'], load);
    await cache.remember('sets', ['user-sets'], load);
    await cache.rememberPinned('snapshot', ['coins'], load);
    expect(load).toHaveBeenCalledTimes(3);

    cache.invalidate('coins');
    await cache.remember('list', ['coins'], load);
    await cache.remember('sets', ['user-sets'], load);
    await cache.rememberPinned('snapshot', ['coins'], load);
    expect(load).toHaveBeenCalledTimes(5);

    cache.clear();
    expect(cache.stats()).toEqual({
      responses: { entries: 0, bytes: 0, loading: 0 },
      pinned: { entries: 0, bytes: 0, loading: 0 },
    });
  });

  it('measures stored responses by their JSON size', async () => {
    const cache = publicCacheForTests({}, { enabled: true });
    await cache.remember('k', ['coins'], async () => ({ a: 1 }));
    expect(cache.stats().responses.bytes).toBe(JSON.stringify({ a: 1 }).length);
  });
});
