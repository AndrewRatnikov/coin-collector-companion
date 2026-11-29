/**
 * Tests for: keep-warm Cloudflare Worker (growth backlog 1.5)
 * Contract source: runs/run_20261129_125228/plan.md § Interface Contract → Module: keep-warm worker
 *
 * CONTRACT_GAPs: none
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { ping, TIMEOUT_MS, USER_AGENT } from './index';

// Why vi.stubGlobal and not vi.mock(...): the worker calls the global `fetch`, which is not an
// imported module, so there is nothing for vi.mock( to replace. Stubbing the global is the seam.
const fetchMock = vi.fn();

let logSpy: ReturnType<typeof vi.spyOn>;
let errorSpy: ReturnType<typeof vi.spyOn>;

function makeCtx() {
  return { waitUntil: vi.fn() };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('keep-warm worker', () => {
  it('has a scheduled handler and no fetch handler', () => {
    expect(typeof worker.scheduled).toBe('function');
    expect('fetch' in worker).toBe(false);
  });

  it('exposes the documented constants', () => {
    expect(USER_AGENT).toBe('coin-companion-keep-warm');
    expect(TIMEOUT_MS).toBe(60_000);
  });

  it('success: GETs the env URL with the User-Agent, logs status and duration, no error', async () => {
    fetchMock.mockResolvedValue(new Response('{"status":"ok"}', { status: 200 }));
    const ctx = makeCtx();
    const url = 'https://api.example.test/api/v1/health';

    const returned = worker.scheduled({}, { HEALTH_URL: url }, ctx);
    await returned;

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as [
      string,
      { method: string; headers: Record<string, string>; signal: AbortSignal },
    ];
    expect(calledUrl).toBe(url);
    expect(init.method).toBe('GET');
    expect(init.headers['User-Agent']).toBe('coin-companion-keep-warm');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.signal.aborted).toBe(false);

    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).not.toHaveBeenCalled();
    const line = logSpy.mock.calls[0]?.[0] as string;
    expect(line).toContain(url);
    expect(line).toContain('200');
    expect(line).toMatch(/ in \d+ ms/);

    expect(ctx.waitUntil).toHaveBeenCalledTimes(1);
    expect(ctx.waitUntil.mock.calls[0]?.[0]).toBe(returned);
  });

  it('uses the URL from env: two different values give fetches to those URLs', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response('', { status: 200 })));

    await worker.scheduled({}, { HEALTH_URL: 'https://one.example.test/health' }, makeCtx());
    await worker.scheduled({}, { HEALTH_URL: 'https://two.example.test/health' }, makeCtx());

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://one.example.test/health');
    expect(fetchMock.mock.calls[1]?.[0]).toBe('https://two.example.test/health');
  });

  it('non-200 (503) logs one error with the status and does not reject', async () => {
    fetchMock.mockResolvedValue(new Response('down', { status: 503 }));
    const url = 'https://api.example.test/health';

    await expect(worker.scheduled({}, { HEALTH_URL: url }, makeCtx())).resolves.toBeUndefined();

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).not.toHaveBeenCalled();
    const line = errorSpy.mock.calls[0]?.[0] as string;
    expect(line).toContain('503');
    expect(line).toMatch(/ in \d+ ms/);
  });

  it('a different status (404) is reported with that status', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 404 }));

    await ping('https://api.example.test/health');

    expect(errorSpy).toHaveBeenCalledTimes(1);
    const line = errorSpy.mock.calls[0]?.[0] as string;
    expect(line).toContain('404');
    expect(line).not.toContain('503');
  });

  it('network rejection logs one error with "failed" and the message, and does not reject', async () => {
    fetchMock.mockRejectedValue(new Error('connection refused'));

    await expect(ping('https://api.example.test/health')).resolves.toBeUndefined();

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).not.toHaveBeenCalled();
    const line = errorSpy.mock.calls[0]?.[0] as string;
    expect(line).toContain('failed');
    expect(line).toContain('connection refused');
    expect(line).not.toContain('timed out');
  });

  it('timeout: aborts the signal after 60000 ms, logs "timed out" once, does not reject', async () => {
    vi.useFakeTimers();
    let seenSignal: AbortSignal | undefined;
    fetchMock.mockImplementation(
      (_url: string, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          seenSignal = init.signal;
          init.signal.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted', 'AbortError'));
          });
        }),
    );
    const ctx = makeCtx();

    const returned = worker.scheduled({}, { HEALTH_URL: 'https://api.example.test/health' }, ctx);

    await vi.advanceTimersByTimeAsync(TIMEOUT_MS - 1);
    expect(seenSignal?.aborted).toBe(false);
    expect(errorSpy).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await expect(returned).resolves.toBeUndefined();

    expect(seenSignal?.aborted).toBe(true);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy.mock.calls[0]?.[0]).toContain('timed out');
  });
});
