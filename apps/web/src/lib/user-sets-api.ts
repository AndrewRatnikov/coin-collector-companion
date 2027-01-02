import type {
  ApplySetSourceUpdatesRequest,
  ChecklistProgressItem,
  CoinGrade,
  CreateSetRequestBody,
  GapViewResponse,
  PatchSetCoinsRequest,
  SetMembership,
  SetSourceUpdates,
  UserSetCoinSummary,
  UserSetListItem,
  UserSetsSummaryResponse,
  UserSetSummary,
  WantListResponse,
} from '@coin-collector/shared';
import { apiFetch } from './api-client';

export async function getUserSets(): Promise<UserSetListItem[]> {
  return apiFetch<UserSetListItem[]>('/sets');
}

export async function getSetsSummary(): Promise<UserSetsSummaryResponse> {
  return apiFetch<UserSetsSummaryResponse>('/sets/summary');
}

/** The combined want list across every set the caller owns. */
export async function getWantList(): Promise<WantListResponse> {
  return apiFetch<WantListResponse>('/sets/wants');
}

/** Which coins each of the caller's sets holds (coin ids only). */
export async function getSetMemberships(): Promise<SetMembership[]> {
  return apiFetch<SetMembership[]>('/sets/memberships');
}

/** The curated checklists the caller owns coins of (the import's Done step only). */
export async function getChecklistProgress(): Promise<ChecklistProgressItem[]> {
  return apiFetch<ChecklistProgressItem[]>('/sets/checklist-progress');
}

export async function createSet(body: CreateSetRequestBody): Promise<UserSetSummary> {
  return apiFetch<UserSetSummary>('/sets', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function renameSet(id: string, name: string): Promise<UserSetSummary> {
  return apiFetch<UserSetSummary>(`/sets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

/** Sets or clears (null) the owner's minimum grade goal. The body holds the neutral code only. */
export async function updateSetMinGrade(id: string, minGrade: CoinGrade | null): Promise<UserSetSummary> {
  return apiFetch<UserSetSummary>(`/sets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ minGrade }),
  });
}

export async function updateSetCirculationOnly(id: string, circulationOnly: boolean): Promise<UserSetSummary> {
  return apiFetch<UserSetSummary>(`/sets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ circulationOnly }),
  });
}

export async function updateSetShareProgress(id: string, shareProgress: boolean): Promise<UserSetSummary> {
  return apiFetch<UserSetSummary>(`/sets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ shareProgress }),
  });
}

export async function deleteSet(id: string): Promise<void> {
  return apiFetch<void>(`/sets/${id}`, { method: 'DELETE' });
}

export async function getSetGaps(id: string): Promise<GapViewResponse> {
  return apiFetch<GapViewResponse>(`/sets/${id}/gaps`);
}

export async function getCanonicalSetGaps(id: string): Promise<GapViewResponse> {
  return apiFetch<GapViewResponse>(`/sets/canonical/${id}/gaps`);
}

export async function patchSetCoins(id: string, body: PatchSetCoinsRequest): Promise<UserSetCoinSummary[]> {
  return apiFetch<UserSetCoinSummary[]>(`/sets/${id}/coins`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

/** Coins added to a cloned set's source since the clone (owner only). */
export async function getSetSourceUpdates(id: string): Promise<SetSourceUpdates> {
  return apiFetch<SetSourceUpdates>(`/sets/${id}/source-updates`);
}

/** Adds and/or dismisses coins from the set's current new-coins list (owner only). */
export async function applySetSourceUpdates(
  id: string,
  body: ApplySetSourceUpdatesRequest,
): Promise<SetSourceUpdates> {
  return apiFetch<SetSourceUpdates>(`/sets/${id}/source-updates`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}
