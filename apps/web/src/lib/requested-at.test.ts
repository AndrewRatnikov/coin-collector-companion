/**
 * Tests for: lib/requested-at
 * Contract source: runs/run_20261226_165951/plan.md § Approach 2; Interface Contract → Module: requested-at
 * Covers criteria: #23 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestedAtOf, shareKeepingRequestedAt, withRequestedAt } from '@/lib/requested-at';

const NOW = new Date(2026, 11, 26, 12, 0, 0).getTime();

async function answerAt(start: number, value: { n: number; list: number[] }) {
  vi.setSystemTime(start);
  return withRequestedAt(async () => {
    vi.setSystemTime(start + 3000);
    return value;
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('withRequestedAt', () => {
  it('stamps the answer with the time the request started, not when it arrived', async () => {
    const first = await answerAt(NOW, { n: 1, list: [1] });
    const second = await answerAt(NOW + 10_000, { n: 2, list: [2] });

    expect(first).toEqual({ n: 1, list: [1] });
    expect(requestedAtOf(first)).toBe(NOW);
    expect(requestedAtOf(second)).toBe(NOW + 10_000);
  });

  it('passes a failure on', async () => {
    await expect(withRequestedAt(() => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
  });

  it('reads unstamped and missing data as 0', () => {
    expect(requestedAtOf({ n: 1 })).toBe(0);
    expect(requestedAtOf(undefined)).toBe(0);
  });
});

describe('shareKeepingRequestedAt', () => {
  it('keeps the old object for an equal answer and gives it the newer stamp', async () => {
    const before = await answerAt(NOW, { n: 1, list: [1] });
    const after = await answerAt(NOW + 10_000, { n: 1, list: [1] });

    const shared = shareKeepingRequestedAt(before, after) as { n: number };

    expect(shared).toBe(before);
    expect(requestedAtOf(shared)).toBe(NOW + 10_000);
  });

  it('gives a changed answer its own stamp', async () => {
    const before = await answerAt(NOW, { n: 1, list: [1] });
    const after = await answerAt(NOW + 10_000, { n: 2, list: [1] });

    const shared = shareKeepingRequestedAt(before, after) as { n: number };

    expect(shared.n).toBe(2);
    expect(requestedAtOf(shared)).toBe(NOW + 10_000);
  });

  it('keeps the old stamp for an unstamped (optimistic) value', async () => {
    const before = await answerAt(NOW, { n: 1, list: [1] });

    const shared = shareKeepingRequestedAt(before, { n: 5, list: [1] }) as { n: number };

    expect(shared.n).toBe(5);
    expect(requestedAtOf(shared)).toBe(NOW);
  });
});
