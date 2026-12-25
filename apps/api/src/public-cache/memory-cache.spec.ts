/**
 * Tests for: MemoryCache (apps/api/src/public-cache/memory-cache.ts), the store behind the public cache.
 * Covers: hits, expiry after the TTL, one load for simultaneous requests, failed loads not kept, clearing by tag
 * and in full (including loads still running), and eviction by entry count and by size.
 */

import { MemoryCache } from './memory-cache';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('MemoryCache', () => {
  let clock: number;
  const now = () => clock;

  beforeEach(() => {
    clock = 1_000_000;
  });

  it('loads once, then answers from memory with the same value', async () => {
    const cache = new MemoryCache({ ttlMs: DAY, maxEntries: 10, now });
    const load = jest.fn(async () => ({ total: 3 }));

    const first = await cache.get('k', ['coins'], load);
    const second = await cache.get('k', ['coins'], load);

    expect(load).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
  });

  it('keeps an entry until the TTL has passed, then loads again', async () => {
    const cache = new MemoryCache({ ttlMs: DAY, maxEntries: 10, now });
    const load = jest.fn(async () => clock);

    await cache.get('k', [], load);
    clock += DAY - 1;
    await cache.get('k', [], load);
    expect(load).toHaveBeenCalledTimes(1);

    clock += 1;
    expect(cache.has('k')).toBe(false);
    await cache.get('k', [], load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('gives simultaneous requests for a missing key one shared load', async () => {
    const cache = new MemoryCache({ ttlMs: DAY, maxEntries: 10, now });
    const gate = deferred<string>();
    const load = jest.fn(() => gate.promise);

    const requests = Array.from({ length: 25 }, () => cache.get('k', [], load));
    expect(cache.stats().loading).toBe(1);
    gate.resolve('value');

    await expect(Promise.all(requests)).resolves.toEqual(Array(25).fill('value'));
    expect(load).toHaveBeenCalledTimes(1);
    expect(cache.stats()).toEqual({ entries: 1, bytes: 0, loading: 0 });
  });

  it('does not keep a failed load: every waiter gets the error, and the next request loads again', async () => {
    const cache = new MemoryCache({ ttlMs: DAY, maxEntries: 10, now });
    const gate = deferred<string>();
    const failing = jest.fn(() => gate.promise);

    const a = cache.get('k', [], failing);
    const b = cache.get('k', [], failing);
    gate.reject(new Error('database asleep'));

    await expect(a).rejects.toThrow('database asleep');
    await expect(b).rejects.toThrow('database asleep');
    expect(failing).toHaveBeenCalledTimes(1);
    expect(cache.has('k')).toBe(false);
    expect(cache.stats().loading).toBe(0);

    const ok = jest.fn(async () => 'fresh');
    await expect(cache.get('k', [], ok)).resolves.toBe('fresh');
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it('invalidate(tag) drops only the entries with that tag', async () => {
    const cache = new MemoryCache({ ttlMs: DAY, maxEntries: 10, now });
    await cache.get('catalog', ['coins'], async () => 1);
    await cache.get('set-detail', ['user-sets', 'coins'], async () => 2);
    await cache.get('set-list', ['user-sets'], async () => 3);

    cache.invalidate('coins');

    expect(cache.has('catalog')).toBe(false);
    expect(cache.has('set-detail')).toBe(false);
    expect(cache.has('set-list')).toBe(true);
  });

  it('does not store a load that was running when its tag was invalidated, and starts a fresh one for new requests', async () => {
    const cache = new MemoryCache({ ttlMs: DAY, maxEntries: 10, now });
    const before = deferred<string>();
    const waiting = cache.get('k', ['coins'], () => before.promise);

    cache.invalidate('coins');
    const after = jest.fn(async () => 'after the change');
    const fresh = cache.get('k', ['coins'], after);

    before.resolve('before the change');
    // The request that was already waiting still gets its answer…
    await expect(waiting).resolves.toBe('before the change');
    // …but a request made after the change never sees it.
    await expect(fresh).resolves.toBe('after the change');
    await expect(cache.get('k', ['coins'], async () => 'unused')).resolves.toBe('after the change');
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('clear() drops every entry and keeps no running load', async () => {
    const cache = new MemoryCache({ ttlMs: DAY, maxEntries: 10, sizeOf: () => 5, now });
    await cache.get('a', ['coins'], async () => 1);
    const gate = deferred<number>();
    const running = cache.get('b', ['checklists'], () => gate.promise);

    cache.clear();
    gate.resolve(2);
    await running;

    expect(cache.stats()).toEqual({ entries: 0, bytes: 0, loading: 0 });
  });

  it('evicts the least recently used entry past maxEntries', async () => {
    const cache = new MemoryCache({ ttlMs: DAY, maxEntries: 2, now });
    await cache.get('a', [], async () => 'a');
    await cache.get('b', [], async () => 'b');
    await cache.get('a', [], async () => 'unused'); // a is now the most recently used
    await cache.get('c', [], async () => 'c');

    expect(cache.has('a')).toBe(true);
    expect(cache.has('b')).toBe(false);
    expect(cache.has('c')).toBe(true);
    expect(cache.stats().entries).toBe(2);
  });

  it('evicts past maxBytes and never keeps a value larger than the whole budget', async () => {
    const sizeOf = (value: unknown) => JSON.stringify(value).length;
    const cache = new MemoryCache({ ttlMs: DAY, maxEntries: 100, maxBytes: 20, sizeOf, now });

    await cache.get('a', [], async () => '12345678'); // 10 characters as JSON
    await cache.get('b', [], async () => '12345678');
    expect(cache.stats()).toEqual({ entries: 2, bytes: 20, loading: 0 });

    await cache.get('c', [], async () => '12345678');
    expect(cache.has('a')).toBe(false);
    expect(cache.stats().bytes).toBe(20);

    const huge = 'x'.repeat(50);
    await expect(cache.get('huge', [], async () => huge)).resolves.toBe(huge);
    expect(cache.has('huge')).toBe(false);
    expect(cache.stats().bytes).toBe(20);
  });

  it('counts the size of a replaced entry only once', async () => {
    const cache = new MemoryCache({ ttlMs: HOUR, maxEntries: 10, sizeOf: () => 7, now });
    await cache.get('a', [], async () => 1);
    clock += HOUR; // expired
    await cache.get('a', [], async () => 2);
    expect(cache.stats()).toEqual({ entries: 1, bytes: 7, loading: 0 });
  });
});
