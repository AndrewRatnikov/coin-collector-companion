import type { PublicSetsQuery, PublicSetsResponse, UserSetDetail } from '@coin-collector/shared';
import { apiFetch } from './api-client';

export type PublicSetsFilters = PublicSetsQuery;

export async function getPublicSets(filters: PublicSetsFilters = {}): Promise<PublicSetsResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined) continue;
    params.set(key, String(value));
  }
  const query = params.toString();
  return apiFetch<PublicSetsResponse>(`/sets/public${query ? `?${query}` : ''}`);
}

export async function getPublicSet(id: string): Promise<UserSetDetail> {
  return apiFetch<UserSetDetail>(`/sets/public/${id}`);
}
