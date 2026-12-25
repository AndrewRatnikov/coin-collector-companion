/**
 * A small in-process cache for public API data (ADR 2026-12-25-public-reads-served-from-api-memory).
 *
 * - Entries expire `ttlMs` after they were stored.
 * - Every entry carries tags; `invalidate(tag)` drops every entry with that tag at once.
 * - Least recently used entries are evicted past `maxEntries` or past `maxBytes` (the estimated
 *   size the `sizeOf` callback reports; without one, only the entry count is limited).
 * - Concurrent requests for a missing key share one load. A load that fails is not stored, and
 *   the next request starts a new one.
 * - A load still running when its tag is invalidated (or the cache is cleared) still answers the
 *   requests that are waiting on it, but its result is not stored: it may predate the change.
 *
 * Stored values are returned as they are, to every caller: treat them as read-only.
 */

export interface MemoryCacheOptions {
  ttlMs: number;
  maxEntries: number;
  maxBytes?: number;
  sizeOf?: (value: unknown) => number;
  now?: () => number;
}

interface Entry {
  value: unknown;
  tags: readonly string[];
  expiresAt: number;
  size: number;
}

interface Load {
  promise: Promise<unknown>;
  tags: readonly string[];
  cancelled: boolean;
}

export interface MemoryCacheStats {
  entries: number;
  bytes: number;
  loading: number;
}

export class MemoryCache {
  private readonly entries = new Map<string, Entry>();
  private readonly loads = new Map<string, Load>();
  private bytes = 0;
  private readonly now: () => number;

  constructor(private readonly options: MemoryCacheOptions) {
    this.now = options.now ?? Date.now;
  }

  /** The stored value for `key`, or the result of `load` (stored when it succeeds). */
  async get<T>(key: string, tags: readonly string[], load: () => Promise<T>): Promise<T> {
    const entry = this.entries.get(key);
    if (entry) {
      if (entry.expiresAt > this.now()) {
        // Move to the most recently used end.
        this.entries.delete(key);
        this.entries.set(key, entry);
        return entry.value as T;
      }
      this.remove(key, entry);
    }

    const running = this.loads.get(key);
    if (running) return running.promise as Promise<T>;

    const record: Load = { promise: Promise.resolve(), tags, cancelled: false };
    record.promise = (async () => {
      try {
        const value = await load();
        if (!record.cancelled) this.store(key, tags, value);
        return value;
      } finally {
        if (this.loads.get(key) === record) this.loads.delete(key);
      }
    })();
    this.loads.set(key, record);
    return record.promise as Promise<T>;
  }

  /** Drops every entry and running load tagged `tag`. */
  invalidate(tag: string): void {
    for (const [key, entry] of this.entries) {
      if (entry.tags.includes(tag)) this.remove(key, entry);
    }
    for (const [key, load] of this.loads) {
      if (load.tags.includes(tag)) {
        load.cancelled = true;
        this.loads.delete(key);
      }
    }
  }

  clear(): void {
    this.entries.clear();
    this.bytes = 0;
    for (const load of this.loads.values()) load.cancelled = true;
    this.loads.clear();
  }

  has(key: string): boolean {
    const entry = this.entries.get(key);
    return entry !== undefined && entry.expiresAt > this.now();
  }

  stats(): MemoryCacheStats {
    return { entries: this.entries.size, bytes: this.bytes, loading: this.loads.size };
  }

  private store(key: string, tags: readonly string[], value: unknown): void {
    const previous = this.entries.get(key);
    if (previous) this.remove(key, previous);

    const size = this.options.sizeOf ? this.options.sizeOf(value) : 0;
    // A value larger than the whole budget is served but never kept.
    if (this.options.maxBytes !== undefined && size > this.options.maxBytes) return;

    this.entries.set(key, { value, tags, expiresAt: this.now() + this.options.ttlMs, size });
    this.bytes += size;
    this.evict();
  }

  private evict(): void {
    const { maxEntries, maxBytes } = this.options;
    while (
      this.entries.size > maxEntries ||
      (maxBytes !== undefined && this.bytes > maxBytes && this.entries.size > 0)
    ) {
      const oldest = this.entries.keys().next();
      if (oldest.done) return;
      const entry = this.entries.get(oldest.value);
      if (entry) this.remove(oldest.value, entry);
    }
  }

  private remove(key: string, entry: Entry): void {
    this.entries.delete(key);
    this.bytes -= entry.size;
  }
}
