/**
 * Tests for: lib/pending-owned-send
 * Contract source: runs/run_20261226_165951/plan.md § Approach 4 and 6; Interface Contract → Module: pending-owned-send
 * Covers criteria: #9, #12, #14, #15, #16, #18, #19, #26, #31 (from prd.md)
 *
 * The API call and analytics are mocked; the queue is the real one. Each test loads fresh modules.
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setStoredToken } from '@/lib/auth-token';
import { installFakeLocks } from '@/lib/testing/fake-locks';

const h = vi.hoisted(() => ({
  bulk: vi.fn<(coinIds: string[], owned: boolean) => Promise<unknown>>(),
  track: vi.fn<(event: string, properties: unknown) => void>(),
}));

vi.mock('@/lib/collection-api', () => ({ setOwnershipBulk: h.bulk }));
vi.mock('@/lib/analytics', () => ({ track: h.track }));

type Queue = typeof import('@/lib/pending-owned');
type Sender = typeof import('@/lib/pending-owned-send');
type ApiErrorClass = typeof import('@/lib/api-client').ApiError;

const NOW = new Date(2026, 11, 26, 12, 0, 0).getTime();

let queue: Queue;
let sender: Sender;
let ApiError: ApiErrorClass;
let locks: ReturnType<typeof installFakeLocks>;

function tokenFor(accountId: string) {
  const payload = btoa(JSON.stringify({ sub: accountId })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

async function loadTab() {
  vi.resetModules();
  return {
    queue: await import('@/lib/pending-owned'),
    sender: await import('@/lib/pending-owned-send'),
    ApiError: (await import('@/lib/api-client')).ApiError,
  };
}

function writeRaw(coinId: string, fields: Record<string, unknown> = {}, accountId = 'user-1') {
  localStorage.setItem(
    `ccc-pending-owned:${accountId}:${coinId}`,
    JSON.stringify({
      v: 1,
      coinId,
      label: `Coin ${coinId}`,
      markedAt: NOW,
      heldBy: null,
      sentAt: null,
      ...fields,
    }),
  );
}

function threeMarks() {
  writeRaw('c1', { markedAt: NOW + 1 });
  writeRaw('c2', { markedAt: NOW + 2 });
  writeRaw('c3', { markedAt: NOW + 3 });
}

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<unknown>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const waiting = (accountId = 'user-1') => queue.waitingMarks(accountId).map((mark) => mark.coinId);
const sentIds = () => h.bulk.mock.calls.map(([coinIds]) => coinIds);
const flush = () => vi.advanceTimersByTimeAsync(0);

async function run(ms = 20_000) {
  const result = sender.sendPendingOwned();
  await vi.advanceTimersByTimeAsync(ms);
  return result;
}

beforeEach(async () => {
  localStorage.clear();
  setStoredToken(tokenFor('user-1'));
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  locks = installFakeLocks();
  h.bulk.mockReset();
  h.bulk.mockResolvedValue({});
  h.track.mockReset();
  ({ queue, sender, ApiError } = await loadTab());
});

afterEach(() => {
  locks.uninstall();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('nothing to send', () => {
  it('has the contract constants', () => {
    expect(sender.SEND_LOCK).toBe('ccc-pending-owned-send');
    expect(sender.SEND_BATCH_SIZE).toBe(1000);
    expect(sender.SINGLE_SEND_INTERVAL_MS).toBe(1000);
    expect(sender.SIGN_OUT_SEND_LIMIT_MS).toBe(5000);
  });

  it('is signed-out without an account and sends nothing', async () => {
    writeRaw('c1');
    localStorage.removeItem('ccc-auth-token');

    await expect(run(0)).resolves.toBe('signed-out');
    expect(h.bulk).not.toHaveBeenCalled();
  });

  it('is done with no waiting marks and sends nothing', async () => {
    writeRaw('c1', { sentAt: NOW });
    const sent = vi.fn();
    sender.onMarksSent(sent);

    await expect(run(0)).resolves.toBe('done');
    expect(h.bulk).not.toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
  });
});

describe('a successful run', () => {
  it('sends the account’s waiting marks as owned, confirms them and tracks once', async () => {
    writeRaw('c1', { markedAt: NOW + 1 });
    writeRaw('c2', { markedAt: NOW + 2 });
    writeRaw('theirs', {}, 'user-2');
    const sent = vi.fn();
    sender.onMarksSent(sent);
    h.bulk.mockImplementation(async () => {
      vi.setSystemTime(NOW + 4000);
      return {};
    });

    await expect(run(0)).resolves.toBe('done');

    expect(h.bulk.mock.calls).toEqual([[['c1', 'c2'], true]]);
    expect(queue.readMarks('user-1').map((mark) => mark.sentAt)).toEqual([NOW + 4000, NOW + 4000]);
    expect(waiting()).toEqual([]);
    expect(waiting('user-2')).toEqual(['theirs']);
    expect(h.track.mock.calls).toEqual([['coins_marked_owned', { via: 'want_list', count: 2 }]]);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('stops calling an unsubscribed listener', async () => {
    writeRaw('c1');
    const sent = vi.fn();
    sender.onMarksSent(sent)();

    await run(0);

    expect(sent).not.toHaveBeenCalled();
  });

  it('does not check navigator.onLine before trying', async () => {
    writeRaw('c1');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    await run(0);

    expect(h.bulk).toHaveBeenCalledTimes(1);
  });

  it('sends at most 1000 ids per request, in successive requests', { timeout: 30_000 }, async () => {
    for (let index = 0; index <= 1000; index += 1) writeRaw(`c${index}`, { markedAt: NOW + index });
    const sent = vi.fn();
    sender.onMarksSent(sent);

    await expect(run(0)).resolves.toBe('done');

    expect(sentIds().map((coinIds) => coinIds.length)).toEqual([1000, 1]);
    expect(sentIds()[0]?.[0]).toBe('c0');
    expect(sentIds()[1]).toEqual(['c1000']);
    expect(h.track.mock.calls.map(([, properties]) => properties)).toEqual([
      { via: 'want_list', count: 1000 },
      { via: 'want_list', count: 1 },
    ]);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('announces the run once when a later request fails after one succeeded', { timeout: 30_000 }, async () => {
    for (let index = 0; index <= 1000; index += 1) writeRaw(`c${index}`, { markedAt: NOW + index });
    const sent = vi.fn();
    sender.onMarksSent(sent);
    h.bulk.mockResolvedValueOnce({}).mockRejectedValueOnce(new ApiError(503, 'x'));

    await expect(run(0)).resolves.toBe('failed');

    expect(waiting()).toEqual(['c1000']);
    expect(sent).toHaveBeenCalledTimes(1);
    expect(h.track).toHaveBeenCalledTimes(1);
  });
});

describe('failures keep the marks', () => {
  it.each([
    ['no response', () => new TypeError('Failed to fetch')],
    ['a timeout', () => new DOMException('aborted', 'AbortError')],
    ['500', () => new ApiError(500, 'x')],
    ['503', () => new ApiError(503, 'x')],
    ['429', () => new ApiError(429, 'x')],
    ['400', () => new ApiError(400, 'x')],
    ['403', () => new ApiError(403, 'x')],
  ])('on %s', async (_name, makeError) => {
    threeMarks();
    const sent = vi.fn();
    sender.onMarksSent(sent);
    h.bulk.mockRejectedValue(makeError());

    await expect(run()).resolves.toBe('failed');

    expect(h.bulk).toHaveBeenCalledTimes(1);
    expect(waiting()).toEqual(['c1', 'c2', 'c3']);
    expect(queue.readDropped('user-1')).toEqual([]);
    expect(h.track).not.toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
  });

  it('tries them again on the next call', async () => {
    writeRaw('c1');
    h.bulk.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(run(0)).resolves.toBe('failed');
    await expect(run(0)).resolves.toBe('done');

    expect(sentIds()).toEqual([['c1'], ['c1']]);
    expect(waiting()).toEqual([]);
  });
});

describe('404', () => {
  function answerByCoin(failing: Record<string, number>) {
    const starts: number[] = [];
    h.bulk.mockImplementation(async (coinIds) => {
      if (coinIds.length > 1) throw new ApiError(404, 'Coin not found');
      starts.push(Date.now());
      const status = failing[coinIds[0] ?? ''];
      if (status) throw new ApiError(status, 'x');
      return {};
    });
    return starts;
  }

  it('sends the ids one by one, at least a second apart, and drops only the missing coin', async () => {
    threeMarks();
    const starts = answerByCoin({ c2: 404 });
    const sent = vi.fn();
    sender.onMarksSent(sent);

    await expect(run()).resolves.toBe('done');

    expect(sentIds()).toEqual([['c1', 'c2', 'c3'], ['c1'], ['c2'], ['c3']]);
    expect((starts[1] ?? 0) - (starts[0] ?? 0)).toBeGreaterThanOrEqual(1000);
    expect((starts[2] ?? 0) - (starts[1] ?? 0)).toBeGreaterThanOrEqual(1000);
    expect(waiting()).toEqual([]);
    expect(queue.readDropped('user-1')).toEqual([{ coinId: 'c2', label: 'Coin c2' }]);
    expect(queue.readMarks('user-1').map((mark) => mark.coinId)).toEqual(['c1', 'c3']);
    expect(h.track.mock.calls.map(([, properties]) => properties)).toEqual([
      { via: 'want_list', count: 1 },
      { via: 'want_list', count: 1 },
    ]);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('drops a coin sent alone without a second request', async () => {
    writeRaw('gone');
    h.bulk.mockRejectedValue(new ApiError(404, 'Coin not found'));

    await run();

    expect(h.bulk).toHaveBeenCalledTimes(1);
    expect(queue.readDropped('user-1').map((coin) => coin.coinId)).toEqual(['gone']);
    expect(waiting()).toEqual([]);
  });

  it('keeps the rest waiting when another error happens partway', async () => {
    threeMarks();
    answerByCoin({ c2: 500 });

    await expect(run()).resolves.toBe('failed');

    expect(sentIds()).toEqual([['c1', 'c2', 'c3'], ['c1'], ['c2']]);
    expect(waiting()).toEqual(['c2', 'c3']);
    expect(queue.readDropped('user-1')).toEqual([]);
  });

  it('skips a coin that stopped waiting in the meantime', async () => {
    threeMarks();
    answerByCoin({});
    const result = sender.sendPendingOwned();
    await vi.advanceTimersByTimeAsync(100);
    localStorage.removeItem('ccc-pending-owned:user-1:c3');
    await vi.advanceTimersByTimeAsync(20_000);
    await result;

    expect(sentIds()).toEqual([['c1', 'c2', 'c3'], ['c1'], ['c2']]);
  });
});

describe('account checks', () => {
  it.each([
    ['a success', (request: ReturnType<typeof deferred>) => request.resolve({})],
    ['a 404', (request: ReturnType<typeof deferred>) => request.reject(new ApiError(404, 'Coin not found'))],
  ])('ignores %s that arrives after another account signed in', async (_name, answer) => {
    writeRaw('c1');
    const request = deferred();
    h.bulk.mockReturnValueOnce(request.promise);
    const sent = vi.fn();
    sender.onMarksSent(sent);
    const result = sender.sendPendingOwned();
    await flush();

    setStoredToken(tokenFor('user-2'));
    answer(request);

    await expect(result).resolves.toBe('signed-out');
    expect(waiting()).toEqual(['c1']);
    expect(queue.readDropped('user-1')).toEqual([]);
    expect(h.track).not.toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
    expect(h.bulk).toHaveBeenCalledTimes(1);
  });

  it('sends each account’s marks only while that account is signed in', async () => {
    writeRaw('mine');
    writeRaw('theirs', {}, 'user-2');

    setStoredToken(tokenFor('user-2'));
    await run(0);
    setStoredToken(tokenFor('user-1'));
    await run(0);

    expect(sentIds()).toEqual([['theirs'], ['mine']]);
  });
});

describe('one run at a time', () => {
  it('joins the run already going, which also picks up marks added meanwhile', async () => {
    writeRaw('c1');
    const request = deferred();
    h.bulk.mockReturnValueOnce(request.promise);
    const first = sender.sendPendingOwned();
    await flush();
    writeRaw('c2');
    const second = sender.sendPendingOwned();
    await flush();
    expect(h.bulk).toHaveBeenCalledTimes(1);

    request.resolve({});

    await expect(second).resolves.toBe('done');
    await first;
    expect(sentIds()).toEqual([['c1'], ['c2']]);
  });

  it('is busy while another tab is sending', async () => {
    writeRaw('c1');
    const request = deferred();
    h.bulk.mockReturnValueOnce(request.promise);
    const first = sender.sendPendingOwned();
    await flush();
    const other = await loadTab();

    await expect(other.sender.sendPendingOwned()).resolves.toBe('busy');
    expect(h.bulk).toHaveBeenCalledTimes(1);

    request.resolve({});
    await first;
  });
});

describe('held marks', () => {
  it('does not send a mark whose toast is open, here or in another tab', async () => {
    queue.markOwned('user-1', 'c1', 'x');
    const heldBy = queue.readMarks('user-1')[0]?.heldBy ?? '';

    await run(0);
    const other = await loadTab();
    await other.sender.sendPendingOwned();
    expect(h.bulk).not.toHaveBeenCalled();

    locks.closeTab(heldBy);
    await other.sender.sendPendingOwned();

    expect(sentIds()).toEqual([['c1']]);
  });

  it('sends nothing after undo', async () => {
    queue.markOwned('user-1', 'c1', 'x');
    queue.undoMark('user-1', 'c1');

    await run(0);

    expect(h.bulk).not.toHaveBeenCalled();
  });
});

describe('sendBeforeSignOut', () => {
  it('closes open toasts, then sends what they held', async () => {
    queue.markOwned('user-1', 'c1', 'x');
    const closed = vi.fn();
    queue.onCloseMarks(closed);

    await sender.sendBeforeSignOut();

    expect(closed).toHaveBeenCalledTimes(1);
    expect(sentIds()).toEqual([['c1']]);
    expect(waiting()).toEqual([]);
  });

  it('gives up waiting after 5 seconds', async () => {
    writeRaw('c1');
    h.bulk.mockReturnValue(new Promise(() => {}));
    let done = false;
    void sender.sendBeforeSignOut().then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(4900);
    expect(done).toBe(false);

    await vi.advanceTimersByTimeAsync(200);
    expect(done).toBe(true);
    expect(waiting()).toEqual(['c1']);
  });

  it('tries again while another tab holds the send lock', async () => {
    writeRaw('c1');
    const other = deferred();
    void navigator.locks.request('ccc-pending-owned-send', () => other.promise);
    let done = false;
    void sender.sendBeforeSignOut().then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(600);
    expect(h.bulk).not.toHaveBeenCalled();
    expect(done).toBe(false);

    other.resolve(undefined);
    await vi.advanceTimersByTimeAsync(300);

    expect(done).toBe(true);
    expect(sentIds()).toEqual([['c1']]);
  });

  it('returns at once after a failure', async () => {
    writeRaw('c1');
    h.bulk.mockRejectedValue(new TypeError('Failed to fetch'));
    let done = false;
    void sender.sendBeforeSignOut().then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(10);

    expect(done).toBe(true);
    expect(h.bulk).toHaveBeenCalledTimes(1);
  });
});
