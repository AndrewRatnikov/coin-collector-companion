import 'server-only';

import type { CanonicalSetSummary, CatalogListItem, PaginatedResponse, PublicSetsResponse } from '@coin-collector/shared';
import { LIST_REVALIDATE_SECONDS, serverApiGet } from '@/lib/server-api';
import { getLincolnChecklistId } from '@/lib/landing/landing-data';
import { matchSamplePhotos, type SamplePhotos } from '@/lib/landing/lincoln-sample';
import { loadCanonicalSet, loadCanonicalSets } from '@/lib/server-sets';

/** Each count's data, or undefined when its request failed (the browser then asks the API itself). */
export interface HomeInitialData {
  catalog?: PaginatedResponse<CatalogListItem>;
  canonicalSets?: CanonicalSetSummary[];
  publicSets?: PublicSetsResponse;
  /** The front-page sample's example photos, from the Lincoln Wheat Cents checklist; undefined when unread. */
  samplePhotos?: SamplePhotos;
}

async function orUndefined<T>(load: () => Promise<T>): Promise<T | undefined> {
  try {
    return await load();
  } catch {
    return undefined;
  }
}

/** The sample's photos from the cached Lincoln Wheat Cents checklist read, or undefined when it isn't there. */
async function loadSamplePhotos(sets: CanonicalSetSummary[] | undefined): Promise<SamplePhotos | undefined> {
  const id = getLincolnChecklistId(sets);
  if (!id) return undefined;
  const result = await loadCanonicalSet(id);
  return result.status === 'ok' ? matchSamplePhotos(result.data.coins.map((item) => item.coin)) : undefined;
}

/**
 * The three landing counts, the same queries HomePageView sends from the browser, read on the server through Next's data cache (tagged, so an import
 * refreshes them), so a visit to `/` costs the API nothing until the cache revalidates. Never throws.
 */
export async function loadHomeInitialData(): Promise<HomeInitialData> {
  const canonicalSetsRead = loadCanonicalSets().then((result) => (result.status === 'ok' ? result.data : undefined));
  const [catalog, canonicalSets, publicSets, samplePhotos] = await Promise.all([
    orUndefined(() =>
      serverApiGet<PaginatedResponse<CatalogListItem>>('/catalog?page=1&limit=1', { revalidate: LIST_REVALIDATE_SECONDS }),
    ),
    canonicalSetsRead,
    orUndefined(() =>
      serverApiGet<PublicSetsResponse>('/sets/public?page=1&limit=1', { revalidate: LIST_REVALIDATE_SECONDS }),
    ),
    orUndefined(() => canonicalSetsRead.then(loadSamplePhotos)),
  ]);
  return { catalog, canonicalSets, publicSets, samplePhotos };
}
