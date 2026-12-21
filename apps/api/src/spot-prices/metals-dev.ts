import { PRECIOUS_METALS } from '@coin-collector/shared';
import type { PreciousMetal } from '@coin-collector/shared';

export const METALS_DEV_URL = 'https://api.metals.dev/v1/latest';
export const METALS_DEV_SOURCE = 'metals.dev';
export const METALS_DEV_TIMEOUT_MS = 10_000;

export type SpotPriceResult =
  | { metal: PreciousMetal; pricePerOztUsd: number }
  | { metal: PreciousMetal; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// The key travels in the query string, so error messages carry only a short cause (an error
// name or code, an HTTP status), never the URL or the original message.
function describeRequestError(err: unknown): string {
  if (!(err instanceof Error)) return 'unknown error';
  const code = isRecord(err.cause) ? err.cause.code : undefined;
  return typeof code === 'string' ? `${err.name}, ${code}` : err.name;
}

async function requestPrices(apiKey: string): Promise<Response> {
  const url = new URL(METALS_DEV_URL);
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('currency', 'USD');
  url.searchParams.set('unit', 'toz');
  try {
    return await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(METALS_DEV_TIMEOUT_MS),
    });
  } catch (err) {
    throw new Error(`Spot price request failed (${describeRequestError(err)})`, { cause: err });
  }
}

async function readBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (err) {
    throw new Error(`Spot price response could not be read as JSON (${describeRequestError(err)})`, {
      cause: err,
    });
  }
}

/**
 * One request for both metals: silver first, then gold. Rejects when the response as a whole is
 * unusable; a bad price for one metal gives an `error` entry for that metal only.
 */
export async function fetchMetalsDevPrices(apiKey: string): Promise<SpotPriceResult[]> {
  const response = await requestPrices(apiKey);
  if (!response.ok) {
    throw new Error(`Spot price request was rejected with HTTP ${response.status}`);
  }

  const body = await readBody(response);
  if (!isRecord(body) || body.status !== 'success') {
    throw new Error('Spot price response does not report success');
  }
  if (body.currency !== 'USD' || body.unit !== 'toz') {
    throw new Error('Spot price response is not in USD per troy ounce');
  }
  const { metals } = body;
  if (!isRecord(metals)) {
    throw new Error('Spot price response has no metals');
  }

  return PRECIOUS_METALS.map((metal) => {
    const price = metals[metal];
    return typeof price === 'number' && Number.isFinite(price) && price > 0
      ? { metal, pricePerOztUsd: price }
      : { metal, error: `No valid ${metal} price in the response` };
  });
}
