import 'server-only';

import type { CanonicalSetSummary, CatalogListItem, PaginatedResponse, PublicSetsResponse } from '@coin-collector/shared';
import { LIST_REVALIDATE_SECONDS, serverApiGet } from '@/lib/server-api';
import { loadCanonicalSets } from '@/lib/server-sets';

/** Each count's data, or undefined when its request failed (the browser then asks the API itself). */
export interface HomeInitialData {
  catalog?: PaginatedResponse<CatalogListItem>;
  canonicalSets?: CanonicalSetSummary[];
  publicSets?: PublicSetsResponse;
}

async function orUndefined<T>(load: () => Promise<T>): Promise<T | undefined> {
  try {
    return await load();
  } catch {
    return undefined;
  }
}

/**
 * The three landing counts, the same queries HomePageView sends from the browser, read on the server through Next's data cache (tagged, so an import
 * refreshes them), so a visit to `/` costs the API nothing until the cache revalidates. Never throws.
 */
export async function loadHomeInitialData(): Promise<HomeInitialData> {
  const [catalog, canonicalSets, publicSets] = await Promise.all([
    orUndefined(() =>
      serverApiGet<PaginatedResponse<CatalogListItem>>('/catalog?page=1&limit=1', { revalidate: LIST_REVALIDATE_SECONDS }),
    ),
    loadCanonicalSets().then((result) => (result.status === 'ok' ? result.data : undefined)),
    orUndefined(() =>
      serverApiGet<PublicSetsResponse>('/sets/public?page=1&limit=1', { revalidate: LIST_REVALIDATE_SECONDS }),
    ),
  ]);
  return { catalog, canonicalSets, publicSets };
}
