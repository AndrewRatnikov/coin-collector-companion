/**
 * Tests for: the daily spot price job (SpotPricesService) and the metals.dev client
 * Contract source: runs/run_20261221_212338/plan.md § Interface Contract → API: metals-dev.ts, spot-prices.service.ts
 * Covers criteria: #6 (append-only rows), #7 (daily job, provider, key from env), #8 (failure keeps the last
 * price and logs), #16 (job test with the price API mocked) (from prd.md)
 *
 * CONTRACT_GAPs: none
 *
 * The service is built as `new SpotPricesService(prismaMock, configMock)`. `global.fetch` is replaced with a jest
 * mock (as in email.service.spec.ts), so no request ever leaves the test. Logger.prototype.error / .warn are spied.
 */

import { publicCacheForTests } from '../public-cache/testing';
import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import {
  METALS_DEV_SOURCE,
  METALS_DEV_TIMEOUT_MS,
  METALS_DEV_URL,
  fetchMetalsDevPrices,
} from './metals-dev';
import { CATCH_UP_AFTER_MS, SPOT_PRICE_CRON, SpotPricesService } from './spot-prices.service';

const API_KEY = 'sekret-key-123';
const HOUR = 3_600_000;

const GOOD_BODY = {
  status: 'success',
  currency: 'USD',
  unit: 'toz',
  metals: { gold: 1923.86, silver: 22.905 },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function logText(spy: jest.SpyInstance): string {
  return spy.mock.calls
    .flat()
    .map((arg: unknown) => (arg instanceof Error ? `${arg.message} ${arg.stack ?? ''}` : String(arg)))
    .join('\n');
}

describe('SpotPricesService and metals.dev', () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;
  let create: jest.Mock;
  let findFirst: jest.Mock;
  let update: jest.Mock;
  let del: jest.Mock;
  let prisma: PrismaService;
  let errorSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;

  function serviceWith(values: Record<string, string | undefined>): SpotPricesService {
    const config = { get: (key: string) => values[key] } as unknown as ConfigService;
    return new SpotPricesService(prisma, config, publicCacheForTests(prisma));
  }

  const withKey = (): SpotPricesService => serviceWith({ METALS_DEV_API_KEY: API_KEY });

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    create = jest.fn().mockResolvedValue({});
    findFirst = jest.fn().mockResolvedValue(null);
    update = jest.fn();
    del = jest.fn();
    prisma = {
      spotPrice: { create, findFirst, update, updateMany: update, delete: del, deleteMany: del },
    } as unknown as PrismaService;
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('constants', () => {
    it('runs at 06:00 UTC and catches up after 24 hours', () => {
      expect(SPOT_PRICE_CRON).toBe('0 6 * * *');
      expect(CATCH_UP_AFTER_MS).toBe(86_400_000);
    });

    it('names the provider and its endpoint', () => {
      expect(METALS_DEV_URL).toBe('https://api.metals.dev/v1/latest');
      expect(METALS_DEV_SOURCE).toBe('metals.dev');
      expect(METALS_DEV_TIMEOUT_MS).toBe(10_000);
    });
  });

  describe('fetchMetalsDevPrices', () => {
    it('makes one request with the key, USD and troy ounces, an Accept header and a timeout signal', async () => {
      fetchMock.mockResolvedValue(jsonResponse(GOOD_BODY));

      await fetchMetalsDevPrices(API_KEY);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string | URL, RequestInit];
      const parsed = new URL(String(url));
      expect(`${parsed.origin}${parsed.pathname}`).toBe(METALS_DEV_URL);
      expect(parsed.searchParams.get('api_key')).toBe(API_KEY);
      expect(parsed.searchParams.get('currency')).toBe('USD');
      expect(parsed.searchParams.get('unit')).toBe('toz');
      expect(new Headers(init.headers).get('accept')).toBe('application/json');
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it('returns silver first, then gold, with the prices', async () => {
      fetchMock.mockResolvedValue(jsonResponse(GOOD_BODY));

      expect(await fetchMetalsDevPrices(API_KEY)).toEqual([
        { metal: 'silver', pricePerOztUsd: 22.905 },
        { metal: 'gold', pricePerOztUsd: 1923.86 },
      ]);
    });

    it('returns other prices for another body', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ ...GOOD_BODY, metals: { gold: 4001.5, silver: 31.25 } }));

      expect(await fetchMetalsDevPrices(API_KEY)).toEqual([
        { metal: 'silver', pricePerOztUsd: 31.25 },
        { metal: 'gold', pricePerOztUsd: 4001.5 },
      ]);
    });

    it('gives an error entry for one bad metal and keeps the other', async () => {
      for (const bad of [0, -5, '22.9', null, Number.NaN]) {
        fetchMock.mockResolvedValue(jsonResponse({ ...GOOD_BODY, metals: { gold: 1923.86, silver: bad } }));

        const result = await fetchMetalsDevPrices(API_KEY);

        expect(result[0]).toMatchObject({ metal: 'silver', error: expect.any(String) });
        expect(result[0]).not.toHaveProperty('pricePerOztUsd');
        expect(result[1]).toEqual({ metal: 'gold', pricePerOztUsd: 1923.86 });
      }
    });

    it('gives an error entry for a metal that is missing from the body', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ ...GOOD_BODY, metals: { silver: 22.9 } }));

      const result = await fetchMetalsDevPrices(API_KEY);

      expect(result[0]).toEqual({ metal: 'silver', pricePerOztUsd: 22.9 });
      expect(result[1]).toMatchObject({ metal: 'gold', error: expect.any(String) });
    });

    it('rejects on a network error', async () => {
      fetchMock.mockRejectedValue(new Error('socket hang up'));

      await expect(fetchMetalsDevPrices(API_KEY)).rejects.toThrow();
    });

    it('rejects on HTTP 401 naming the status, and never puts the key or the URL in the message', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ status: 'failure', error_code: 1101, error_message: 'bad key' }, 401),
      );

      const error = await fetchMetalsDevPrices(API_KEY).then(
        () => null,
        (e: unknown) => e as Error,
      );

      expect(error).toBeInstanceOf(Error);
      expect(error?.message).toContain('401');
      expect(error?.message).not.toContain(API_KEY);
      expect(error?.message).not.toContain('api.metals.dev');
      expect(error?.message).not.toContain('api_key');
    });

    it('rejects on a 500 naming that status', async () => {
      fetchMock.mockResolvedValue(new Response('oops', { status: 500 }));

      await expect(fetchMetalsDevPrices(API_KEY)).rejects.toThrow(/500/);
    });

    it('rejects on invalid JSON', async () => {
      fetchMock.mockResolvedValue(new Response('<html>not json</html>', { status: 200 }));

      await expect(fetchMetalsDevPrices(API_KEY)).rejects.toThrow();
    });

    it('rejects on a body that is not a success in USD per troy ounce with a metals object', async () => {
      const bad = [
        { ...GOOD_BODY, status: 'failure' },
        { ...GOOD_BODY, currency: 'EUR' },
        { ...GOOD_BODY, unit: 'g' },
        { status: 'success', currency: 'USD', unit: 'toz' },
        { ...GOOD_BODY, metals: null },
      ];
      for (const body of bad) {
        fetchMock.mockResolvedValue(jsonResponse(body));

        await expect(fetchMetalsDevPrices(API_KEY)).rejects.toThrow();
      }
    });
  });

  describe('refresh', () => {
    it('stores one row per metal, silver then gold, with the source and one shared fetchedAt', async () => {
      fetchMock.mockResolvedValue(jsonResponse(GOOD_BODY));
      const before = Date.now();

      await withKey().refresh();

      const after = Date.now();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledTimes(2);
      const first = (create.mock.calls[0][0] as { data: Record<string, unknown> }).data;
      const second = (create.mock.calls[1][0] as { data: Record<string, unknown> }).data;
      expect(first).toEqual({
        metal: 'silver',
        pricePerOztUsd: 22.905,
        fetchedAt: expect.any(Date),
        source: 'metals.dev',
      });
      expect(second).toEqual({
        metal: 'gold',
        pricePerOztUsd: 1923.86,
        fetchedAt: expect.any(Date),
        source: 'metals.dev',
      });
      const fetchedAt = (first.fetchedAt as Date).getTime();
      expect(fetchedAt).toBeGreaterThanOrEqual(before);
      expect(fetchedAt).toBeLessThanOrEqual(after);
      expect((second.fetchedAt as Date).getTime()).toBe(fetchedAt);
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('stores the prices of another response', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ ...GOOD_BODY, metals: { gold: 4001.5, silver: 31.25 } }));

      await withKey().refresh();

      const data = create.mock.calls.map((call) => (call[0] as { data: Record<string, unknown> }).data);
      expect(data.map((d) => [d.metal, d.pricePerOztUsd])).toEqual([
        ['silver', 31.25],
        ['gold', 4001.5],
      ]);
    });

    it('never updates or deletes a stored row', async () => {
      fetchMock.mockResolvedValue(jsonResponse(GOOD_BODY));

      await withKey().refresh();

      expect(update).not.toHaveBeenCalled();
      expect(del).not.toHaveBeenCalled();
    });

    it('with no key set (undefined, empty or blank): warns, makes no request and no Prisma call', async () => {
      for (const value of [undefined, '', '   ']) {
        warnSpy.mockClear();

        await serviceWith({ METALS_DEV_API_KEY: value }).refresh();

        expect(warnSpy).toHaveBeenCalledTimes(1);
      }
      expect(fetchMock).not.toHaveBeenCalled();
      expect(create).not.toHaveBeenCalled();
      expect(findFirst).not.toHaveBeenCalled();
    });

    it('on a network error: logs, stores nothing and does not reject', async () => {
      fetchMock.mockRejectedValue(new Error('socket hang up'));

      await expect(withKey().refresh()).resolves.toBeUndefined();

      expect(create).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalled();
      expect(logText(errorSpy)).not.toContain(API_KEY);
    });

    it('on HTTP 401: logs without the key, stores nothing and does not reject', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ status: 'failure', error_code: 1101, error_message: 'x' }, 401));

      await expect(withKey().refresh()).resolves.toBeUndefined();

      expect(create).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalled();
      expect(logText(errorSpy)).toContain('401');
      expect(logText(errorSpy)).not.toContain(API_KEY);
    });

    it('with a bad silver price: logs it, still stores gold', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ ...GOOD_BODY, metals: { gold: 1923.86, silver: -1 } }));

      await withKey().refresh();

      expect(create).toHaveBeenCalledTimes(1);
      expect((create.mock.calls[0][0] as { data: { metal: string } }).data.metal).toBe('gold');
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(logText(errorSpy).toLowerCase()).toContain('silver');
    });

    it('with a bad gold price: logs it, still stores silver', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ ...GOOD_BODY, metals: { gold: 0, silver: 22.905 } }));

      await withKey().refresh();

      expect(create).toHaveBeenCalledTimes(1);
      expect((create.mock.calls[0][0] as { data: { metal: string } }).data.metal).toBe('silver');
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(logText(errorSpy).toLowerCase()).toContain('gold');
    });

    it('when the silver create fails: logs it and still tries gold', async () => {
      fetchMock.mockResolvedValue(jsonResponse(GOOD_BODY));
      create.mockRejectedValueOnce(new Error('db down')).mockResolvedValueOnce({});

      await expect(withKey().refresh()).resolves.toBeUndefined();

      expect(create).toHaveBeenCalledTimes(2);
      expect((create.mock.calls[1][0] as { data: { metal: string } }).data.metal).toBe('gold');
      expect(errorSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('refreshDaily', () => {
    it('runs refresh once and does not reject when it logs a failure', async () => {
      fetchMock.mockRejectedValue(new Error('offline'));
      const service = withKey();
      const refresh = jest.spyOn(service, 'refresh');

      await expect(service.refreshDaily()).resolves.toBeUndefined();

      expect(refresh).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalled();
    });
  });

  describe('catchUp', () => {
    const row = (ageMs: number) => ({
      pricePerOztUsd: new Prisma.Decimal('30'),
      fetchedAt: new Date(Date.now() - ageMs),
    });

    it('with no key: checks the key before querying, fetches nothing', async () => {
      await serviceWith({}).catchUp();

      expect(findFirst).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
      expect(create).not.toHaveBeenCalled();
    });

    it('fetches when neither metal has a row', async () => {
      findFirst.mockResolvedValue(null);
      fetchMock.mockResolvedValue(jsonResponse(GOOD_BODY));

      await withKey().catchUp();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledTimes(2);
    });

    it('fetches when only one metal has no row', async () => {
      findFirst.mockResolvedValueOnce(row(HOUR)).mockResolvedValueOnce(null);
      fetchMock.mockResolvedValue(jsonResponse(GOOD_BODY));

      await withKey().catchUp();

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('fetches when a latest row is more than 24 hours old', async () => {
      findFirst.mockResolvedValueOnce(row(HOUR)).mockResolvedValueOnce(row(25 * HOUR));
      fetchMock.mockResolvedValue(jsonResponse(GOOD_BODY));

      await withKey().catchUp();

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('does nothing when both latest rows are under 24 hours old', async () => {
      findFirst.mockResolvedValueOnce(row(HOUR)).mockResolvedValueOnce(row(23 * HOUR));

      await withKey().catchUp();

      expect(fetchMock).not.toHaveBeenCalled();
      expect(create).not.toHaveBeenCalled();
    });

    it('logs and resolves when the query fails, fetching nothing', async () => {
      findFirst.mockRejectedValue(new Error('connection refused'));

      await expect(withKey().catchUp()).resolves.toBeUndefined();

      expect(errorSpy).toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('onApplicationBootstrap', () => {
    it('returns at once while catchUp is still running, and does start it', async () => {
      findFirst.mockReturnValue(new Promise(() => undefined));
      const service = withKey();

      const returned = service.onApplicationBootstrap();
      await new Promise((resolve) => setImmediate(resolve));

      expect(returned).toBeUndefined();
      expect(findFirst).toHaveBeenCalled();
    });

    it('calls catchUp once', () => {
      const service = withKey();
      const catchUp = jest.spyOn(service, 'catchUp').mockResolvedValue(undefined);

      service.onApplicationBootstrap();

      expect(catchUp).toHaveBeenCalledTimes(1);
    });
  });
});
