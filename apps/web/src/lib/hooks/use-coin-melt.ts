import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isSpotPriceStale } from '@coin-collector/shared';
import type { CoinMelt } from '@coin-collector/shared';
import { getCoin } from '@/lib/catalog-api';
import { shouldRefreshMelt } from '@/lib/melt';

/**
 * The melt value of a coin page that may have been cached for days. The first render uses only
 * the server's data, so hydration matches; after mount the price's age is checked against the
 * reader's clock, and a missing or day-old price is loaded again from the API.
 */
export function useCoinMelt(
  coinId: string,
  initial: CoinMelt | null,
): { melt: CoinMelt | null; stale: boolean } {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
  }, []);

  const { data } = useQuery({
    queryKey: ['coin-melt', coinId],
    queryFn: async () => (await getCoin(coinId)).melt ?? null,
    enabled: now !== null && shouldRefreshMelt(initial, now),
    refetchOnWindowFocus: false,
  });

  // `initial` stays until the request answers, and when it fails.
  const melt = data === undefined ? initial : data;
  const stale =
    melt !== null && (melt.spot.stale || (now !== null && isSpotPriceStale(melt.spot.fetchedAt, now)));
  return { melt, stale };
}
