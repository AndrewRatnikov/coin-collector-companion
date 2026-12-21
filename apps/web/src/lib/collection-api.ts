import type {
  BulkSetOwnershipResponse,
  CollectionMelt,
  OwnershipItem,
  OwnershipPatch,
  SetOwnershipResponse,
} from '@coin-collector/shared';
import { apiFetch } from './api-client';

export interface CollectionFilters {
  country?: string;
  year?: number;
}

export async function getCollection(filters: CollectionFilters = {}): Promise<OwnershipItem[]> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === '') continue;
    params.set(key, String(value));
  }
  const query = params.toString();
  return apiFetch<OwnershipItem[]>(`/collection${query ? `?${query}` : ''}`);
}

/** Metal value of the caller's silver and gold coins, counting copies. */
export async function getCollectionMelt(): Promise<CollectionMelt> {
  return apiFetch<CollectionMelt>('/collection/melt');
}

/**
 * Without a patch sends exactly `{ owned }` (ownership toggles never send a value key);
 * otherwise `{ owned, ...patch }`, with `null` kept to clear a value.
 */
export async function setOwnership(
  coinId: string,
  owned: boolean,
  patch?: OwnershipPatch,
): Promise<SetOwnershipResponse> {
  return apiFetch<SetOwnershipResponse>(`/collection/${coinId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch === undefined ? { owned } : { owned, ...patch }),
  });
}

/** One `PATCH /collection` for many coins: the same owned state for every id. */
export async function setOwnershipBulk(
  coinIds: string[],
  owned: boolean,
): Promise<BulkSetOwnershipResponse> {
  return apiFetch<BulkSetOwnershipResponse>('/collection', {
    method: 'PATCH',
    body: JSON.stringify({ coinIds, owned }),
  });
}
