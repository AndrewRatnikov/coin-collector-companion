import type {
  CoinTypeRef,
  CollectionAdditionRequest,
  CollectionAdditionResponse,
  QuickAddSearchResponse,
  QuickAddTypeCoinsResponse,
  QuickAddTypesResponse,
  UndoCollectionAdditionResponse,
} from '@coin-collector/shared';
import { apiFetch } from './api-client';

/** Coins matching a year, mint mark and words (R5 to R11), with the caller's copies. */
export async function searchQuickAdd(q: string): Promise<QuickAddSearchResponse> {
  const params = new URLSearchParams({ q });
  return apiFetch<QuickAddSearchResponse>(`/quick-add/search?${params.toString()}`);
}

/** Every coin type with owned and total counts, and the caller's recent types. */
export async function getQuickAddTypes(): Promise<QuickAddTypesResponse> {
  return apiFetch<QuickAddTypesResponse>('/quick-add/types');
}

/** Every approved coin of one type with the caller's copies. */
export async function getQuickAddTypeCoins(ref: CoinTypeRef): Promise<QuickAddTypeCoinsResponse> {
  const params = new URLSearchParams();
  params.set('country', ref.country);
  params.set('denomination', ref.denomination);
  params.set('name', ref.name);
  return apiFetch<QuickAddTypeCoinsResponse>(`/quick-add/types/coins?${params.toString()}`);
}

/** Adds copies, all or nothing; resending the same request id never adds twice (R26). */
export async function addCopies(
  request: CollectionAdditionRequest,
): Promise<CollectionAdditionResponse> {
  return apiFetch<CollectionAdditionResponse>('/collection/additions', {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

/** Takes back exactly what one addition added. */
export async function undoAddition(
  id: string,
  removeDetails: boolean,
): Promise<UndoCollectionAdditionResponse> {
  return apiFetch<UndoCollectionAdditionResponse>(
    `/collection/additions/${encodeURIComponent(id)}/undo`,
    {
      method: 'POST',
      body: JSON.stringify({ removeDetails }),
    },
  );
}
