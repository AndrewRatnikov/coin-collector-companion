import type { PublicSetsQuery, PublicSetsResponse, SharedSetProgress, UserSetDetail } from '@coin-collector/shared';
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

/** The owner's progress; a 404 when it isn't shared. Never cached: sharing can end at any time. */
export async function getPublicSetProgress(id: string): Promise<SharedSetProgress> {
  return apiFetch<SharedSetProgress>(`/sets/public/${id}/progress`, { cache: 'no-store' });
}
