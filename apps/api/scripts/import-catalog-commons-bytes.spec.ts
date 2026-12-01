import {
  CommonsApiError,
  MAX_ATTEMPTS,
  REQUEST_DELAY_MS,
  requestBytes,
} from '../../../scripts/import-catalog/lib/commons';
import type { CommonsPacing } from '../../../scripts/import-catalog/lib/commons';
import type { FetchLike, FetchResponseLike } from '../../../scripts/import-catalog/lib/generate';

// CONTRACT_GAPs: none
// No real network or timer: fetch is a jest.fn() and sleep resolves at once.

const USER_AGENT = 'coin-collector-companion/0.1 (https://example.org; tester@example.org)';
const URL_A = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Cent.jpg/500px-Cent.jpg';

type SleepMock = jest.Mock<Promise<void>, [number]>;

interface FakePacing extends CommonsPacing {
  sleep: SleepMock;
}

function pacing(over: Omit<CommonsPacing, 'sleep'> = {}): FakePacing {
  const sleep: SleepMock = jest.fn<Promise<void>, [number]>(async () => {});
  return { sleep, ...over };
}

type FetchMock = jest.Mock<ReturnType<FetchLike>, Parameters<FetchLike>>;

function mockFetch(impl: FetchLike): FetchMock {
  return jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>(impl);
}

function bytesResponse(
  bytes: number[],
  contentType: string | null,
  status = 200,
): FetchResponseLike {
  const buffer = new Uint8Array(bytes).buffer;
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    text: async () => '',
    arrayBuffer: async () => buffer,
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? contentType : null),
    },
  };
}

describe('requestBytes', () => {
  it('returns the exact bytes and Content-Type, sending the User-Agent', async () => {
    const fetchFn = mockFetch(async () => bytesResponse([1, 2, 3, 250], 'image/jpeg'));
    const p = pacing();

    const body = await requestBytes(URL_A, fetchFn, USER_AGENT, URL_A, p);

    expect(Array.from(body.bytes)).toEqual([1, 2, 3, 250]);
    expect(body.contentType).toBe('image/jpeg');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith(URL_A, { headers: { 'User-Agent': USER_AGENT } });
  });

  it('returns different bytes and type for a different response', async () => {
    const fetchFn = mockFetch(async () => bytesResponse([9, 8], 'image/png'));

    const body = await requestBytes(URL_A, fetchFn, USER_AGENT, URL_A, pacing());

    expect(Array.from(body.bytes)).toEqual([9, 8]);
    expect(body.contentType).toBe('image/png');
  });

  it('pauses REQUEST_DELAY_MS before the request, or pacing.delayMs when given', async () => {
    const fetchFn = mockFetch(async () => bytesResponse([1], 'image/jpeg'));
    const first = pacing();
    await requestBytes(URL_A, fetchFn, USER_AGENT, URL_A, first);
    expect(first.sleep).toHaveBeenCalledWith(REQUEST_DELAY_MS);

    const second = pacing({ delayMs: 7 });
    await requestBytes(URL_A, fetchFn, USER_AGENT, URL_A, second);
    expect(second.sleep).toHaveBeenCalledWith(7);
    expect(second.sleep).not.toHaveBeenCalledWith(REQUEST_DELAY_MS);
  });

  it('gives a null contentType when there is no Content-Type header', async () => {
    const fetchFn = mockFetch(async () => bytesResponse([1], null));

    const body = await requestBytes(URL_A, fetchFn, USER_AGENT, URL_A, pacing());

    expect(body.contentType).toBeNull();
  });

  it('throws CommonsApiError at once on a 404, after exactly one fetch', async () => {
    const fetchFn = mockFetch(async () => bytesResponse([], 'text/html', 404));

    await expect(requestBytes(URL_A, fetchFn, USER_AGENT, URL_A, pacing())).rejects.toBeInstanceOf(
      CommonsApiError,
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('retries a 503 up to MAX_ATTEMPTS then gives up', async () => {
    const fetchFn = mockFetch(async () => bytesResponse([], 'text/html', 503));

    const promise = requestBytes(URL_A, fetchFn, USER_AGENT, URL_A, pacing());

    await expect(promise).rejects.toBeInstanceOf(CommonsApiError);
    await expect(promise).rejects.toThrow('gave up after');
    expect(fetchFn).toHaveBeenCalledTimes(MAX_ATTEMPTS);
  });

  it('honours pacing.maxAttempts', async () => {
    const fetchFn = mockFetch(async () => bytesResponse([], 'text/html', 503));

    await expect(
      requestBytes(URL_A, fetchFn, USER_AGENT, URL_A, pacing({ maxAttempts: 2 })),
    ).rejects.toThrow('gave up after');
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('resolves when a 503 is followed by a 200', async () => {
    let calls = 0;
    const fetchFn = mockFetch(async () => {
      calls += 1;
      return calls === 1 ? bytesResponse([], 'text/html', 503) : bytesResponse([5, 6], 'image/gif');
    });

    const body = await requestBytes(URL_A, fetchFn, USER_AGENT, URL_A, pacing());

    expect(Array.from(body.bytes)).toEqual([5, 6]);
    expect(body.contentType).toBe('image/gif');
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('retries a thrown fetch', async () => {
    let calls = 0;
    const fetchFn = mockFetch(async () => {
      calls += 1;
      if (calls === 1) throw new Error('socket hang up');
      return bytesResponse([4], 'image/png');
    });

    const body = await requestBytes(URL_A, fetchFn, USER_AGENT, URL_A, pacing());

    expect(Array.from(body.bytes)).toEqual([4]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('rejects a response without arrayBuffer as CommonsApiError, without retrying', async () => {
    const fetchFn = mockFetch(async () => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: async () => '',
    }));

    await expect(requestBytes(URL_A, fetchFn, USER_AGENT, URL_A, pacing())).rejects.toBeInstanceOf(
      CommonsApiError,
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
