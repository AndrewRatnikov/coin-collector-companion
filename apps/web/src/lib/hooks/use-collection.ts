import { useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
  type UseMutationResult,
} from '@tanstack/react-query';
import type {
  BulkSetOwnershipResponse,
  CatalogCoin,
  GapViewResponse,
  OwnershipItem,
  OwnershipPatch,
  OwnershipValues,
  PaginatedResponse,
  SetOwnershipResponse,
} from '@coin-collector/shared';
import { track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';
import type { CatalogFilters } from '@/lib/catalog-api';
import { ownershipValuesOf } from '@/lib/coin-details';
import {
  getCollection,
  setOwnership,
  setOwnershipBulk,
  type CollectionFilters,
} from '@/lib/collection-api';
import { COLLECTION_MELT_KEY } from '@/lib/hooks/use-collection-melt';
import { writeLastCurrency } from '@/lib/last-currency';
import {
  applyOwnershipToCatalogPage,
  applyOwnershipToCollection,
  applyOwnershipToGaps,
  applyValuesToCollection,
  applyValuesToGaps,
  isCatalogListKey,
} from '@/lib/ownership-cache';

// `enabled` lets a public page (e.g. /catalog/[coinId]) skip this authenticated call for
// an anonymous visitor instead of firing a request that can only come back 401.
export function useCollection(filters: CollectionFilters = {}, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['collection', filters],
    queryFn: () => getCollection(filters),
    enabled,
  });
}

// `coin` is optional: when given, a newly owned coin can be inserted into cached collection
// lists right away. Without it the coin is looked up in the cached set gaps or coin detail.
// `restore` (owning again after a removal) sends the removed values with the same request.
export type SetOwnershipVariables = {
  coinId: string;
  owned: boolean;
  coin?: CatalogCoin;
  restore?: OwnershipPatch;
};

export interface UseSetOwnershipOptions {
  // Hook-level, so it fires for every mutate() call with that call's variables.
  // (Callbacks passed to mutate() itself only fire for the most recent call.)
  // `data` is the response (with the removed values after a removal); undefined on failure.
  onSettled?: (error: ApiError | null, variables: SetOwnershipVariables, data?: SetOwnershipResponse) => void;
}

interface SetOwnershipContext {
  snapshots: Array<[QueryKey, unknown]>;
}

export type UseSetOwnershipResult = UseMutationResult<
  SetOwnershipResponse,
  ApiError,
  SetOwnershipVariables,
  SetOwnershipContext
> & { failedCoinIds: ReadonlySet<string> };

/** One coin's values to send back after the bulk request re-owned it (Undo of Mark missing). */
export interface RestoreEntry {
  coinId: string;
  patch: OwnershipPatch;
}

// Bulk variables carry no `coin`: newly owned coins are looked up in the cached gap views
// (or coin detail) so they can still be inserted into cached collection lists.
// `restore` is only used with `owned: true`.
export type BulkSetOwnershipVariables = { coinIds: string[]; owned: boolean; restore?: RestoreEntry[] };

/** The bulk response, plus the coins whose values could not be restored (only with `restore`). */
export type BulkSetOwnershipResult = BulkSetOwnershipResponse & { failedRestoreIds?: string[] };

export interface UseBulkSetOwnershipOptions {
  // Hook-level, like UseSetOwnershipOptions.onSettled.
  onSettled?: (error: ApiError | null, variables: BulkSetOwnershipVariables, data?: BulkSetOwnershipResult) => void;
}

export type UseBulkSetOwnershipResult = UseMutationResult<
  BulkSetOwnershipResult,
  ApiError,
  BulkSetOwnershipVariables,
  SetOwnershipContext
> & { failedCoinIds: ReadonlySet<string> };

export type SaveCoinDetailsVariables = { coinId: string; patch: OwnershipPatch };

export interface UseSaveCoinDetailsOptions {
  // Hook-level, like UseSetOwnershipOptions.onSettled.
  onSettled?: (error: ApiError | null, variables: SaveCoinDetailsVariables) => void;
}

interface OwnershipChange {
  coinId: string;
  owned: boolean;
  coin?: CatalogCoin | null;
}

/** `['user-sets', setId, 'gaps']`: the gap view shared by the set page, dashboard, coin page and public sets. */
function isGapsKey(key: QueryKey): boolean {
  return key.length === 3 && key[0] === 'user-sets' && key[2] === 'gaps';
}

function isHideOwnedCatalogListKey(key: QueryKey): boolean {
  return isCatalogListKey(key) && (key[1] as CatalogFilters).hideOwned === true;
}

function findCachedCoin(queryClient: QueryClient, coinId: string): CatalogCoin | null {
  for (const [, gaps] of queryClient.getQueriesData<GapViewResponse>({
    queryKey: ['user-sets'],
    predicate: (query) => isGapsKey(query.queryKey),
  })) {
    const slot = gaps?.slots.find((s) => s.coin.id === coinId);
    if (slot) return slot.coin;
  }
  return queryClient.getQueryData<CatalogCoin>(['catalog', 'coin', coinId]) ?? null;
}

/** Cancels in-flight refetches that could overwrite an optimistic patch (ownership and grade). */
function cancelOwnershipQueries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.cancelQueries({ queryKey: ['collection'] }),
    queryClient.cancelQueries({ queryKey: ['user-sets'] }),
    queryClient.cancelQueries({ queryKey: ['catalog'] }),
  ]);
}

/**
 * The optimistic step shared by useSetOwnership and useBulkSetOwnership: cancels in-flight
 * refetches, snapshots every affected cache, then applies the ownership-cache patchers once per
 * change. Returns the snapshots for rollback.
 */
async function applyOptimisticOwnership(
  queryClient: QueryClient,
  changes: readonly OwnershipChange[],
): Promise<SetOwnershipContext> {
  await cancelOwnershipQueries(queryClient);

  const collections = queryClient.getQueriesData<OwnershipItem[]>({ queryKey: ['collection'] });
  const gapViews = queryClient.getQueriesData<GapViewResponse>({
    queryKey: ['user-sets'],
    predicate: (query) => isGapsKey(query.queryKey),
  });
  const catalogLists = queryClient.getQueriesData<PaginatedResponse<CatalogCoin>>({
    queryKey: ['catalog'],
    predicate: (query) => isCatalogListKey(query.queryKey),
  });

  const snapshots: Array<[QueryKey, unknown]> = [...collections, ...gapViews, ...catalogLists].filter(
    ([, data]) => data !== undefined,
  );

  // Resolve coins before patching anything, while the gap views still hold every slot.
  const resolved = changes.map((change) => ({
    ...change,
    coin: change.coin ?? findCachedCoin(queryClient, change.coinId),
  }));
  const ownedAt = new Date();

  for (const [key, initial] of collections) {
    if (initial === undefined) continue;
    const filters = (key[1] ?? {}) as CollectionFilters;
    let items = initial;
    for (const { coinId, owned, coin } of resolved) {
      items = applyOwnershipToCollection(items, coinId, owned, coin, filters, ownedAt);
    }
    if (items !== initial) queryClient.setQueryData(key, items);
  }
  for (const [key, initial] of gapViews) {
    if (initial === undefined) continue;
    let gaps = initial;
    for (const { coinId, owned } of resolved) {
      gaps = applyOwnershipToGaps(gaps, coinId, owned);
    }
    if (gaps !== initial) queryClient.setQueryData(key, gaps);
  }
  for (const [key, initial] of catalogLists) {
    if (initial === undefined) continue;
    let page = initial;
    for (const { coinId, owned } of resolved) {
      page = applyOwnershipToCatalogPage(page, coinId, owned, key[1] as CatalogFilters);
    }
    if (page !== initial) queryClient.setQueryData(key, page);
  }

  return { snapshots };
}

/**
 * Writes one coin's values into every cached collection list and gap view (gap slots take only
 * the grade, copies and details flag). Catalog lists carry no values. No snapshot: callers
 * either snapshot first or write a server answer.
 */
function applyValuesToCaches(queryClient: QueryClient, coinId: string, values: OwnershipValues) {
  for (const [key, items] of queryClient.getQueriesData<OwnershipItem[]>({ queryKey: ['collection'] })) {
    if (items === undefined) continue;
    const next = applyValuesToCollection(items, coinId, values);
    if (next !== items) queryClient.setQueryData(key, next);
  }
  for (const [key, gaps] of queryClient.getQueriesData<GapViewResponse>({
    queryKey: ['user-sets'],
    predicate: (query) => isGapsKey(query.queryKey),
  })) {
    if (gaps === undefined) continue;
    const next = applyValuesToGaps(gaps, coinId, values);
    if (next !== gaps) queryClient.setQueryData(key, next);
  }
}

function restoreSnapshots(queryClient: QueryClient, context: SetOwnershipContext | undefined) {
  for (const [key, data] of context?.snapshots ?? []) {
    queryClient.setQueryData(key, data);
  }
}

// Broad prefix invalidation, not scoped to one set: a coin's ownership is
// global (PRD requirement 13), so every currently-mounted set's gap-view
// query needs to refetch, not just the one the toggle happened in.
// `allCatalogLists` (Quick add, which patches no cache) also refetches every catalog list, so
// their `owned` badges catch up; by default only the "hide owned" lists are refetched.
export function invalidateOwnershipQueries(
  queryClient: QueryClient,
  { allCatalogLists = false }: { allCatalogLists?: boolean } = {},
) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['user-sets'] }),
    queryClient.invalidateQueries({ queryKey: ['collection'] }),
    queryClient.invalidateQueries({ queryKey: COLLECTION_MELT_KEY }),
    queryClient.invalidateQueries({
      queryKey: ['catalog'],
      predicate: (query) =>
        allCatalogLists ? isCatalogListKey(query.queryKey) : isHideOwnedCatalogListKey(query.queryKey),
    }),
  ]);
}

function useFailedCoinIds() {
  const [failedCoinIds, setFailedCoinIds] = useState<ReadonlySet<string>>(() => new Set());

  function markFailed(coinIds: readonly string[], failed: boolean) {
    setFailedCoinIds((current) => {
      if (coinIds.every((id) => current.has(id) === failed)) return current;
      const next = new Set(current);
      for (const id of coinIds) {
        if (failed) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  return { failedCoinIds, markFailed };
}

/**
 * Marks a coin owned or missing. Optimistic: the collection lists, every cached set gap view and
 * hideOwned catalog lists are patched before the request, restored from snapshots if it fails
 * (the coin then appears in `failedCoinIds`), and refetched on settle either way.
 */
export function useSetOwnership({ onSettled }: UseSetOwnershipOptions = {}): UseSetOwnershipResult {
  const queryClient = useQueryClient();
  const { failedCoinIds, markFailed } = useFailedCoinIds();

  const mutation = useMutation<SetOwnershipResponse, ApiError, SetOwnershipVariables, SetOwnershipContext>({
    mutationFn: ({ coinId, owned, restore }) =>
      restore === undefined ? setOwnership(coinId, owned) : setOwnership(coinId, true, restore),

    onMutate: async ({ coinId, owned, coin, restore }) => {
      markFailed([coinId], false);
      const context = await applyOptimisticOwnership(queryClient, [{ coinId, owned, coin }]);
      // Restoring re-owns a removed coin, so the values it had are written over the defaults.
      if (restore !== undefined) applyValuesToCaches(queryClient, coinId, ownershipValuesOf(restore));
      return context;
    },

    onError: (_error, { coinId }, context) => {
      restoreSnapshots(queryClient, context);
      markFailed([coinId], true);
    },

    // Counted only once the server confirmed it, and only for marking owned.
    onSuccess: (_data, { owned }) => {
      if (owned) track('coins_marked_owned', { via: 'toggle', count: 1 });
    },

    // Returning the promise makes the mutation (and onSettled) wait for the refetch,
    // so a caller that re-enables a control on settle shows the server's real state.
    onSettled: async (data, error, variables) => {
      await invalidateOwnershipQueries(queryClient);
      onSettled?.(error ?? null, variables, data);
    },
  });

  return { ...mutation, failedCoinIds };
}

/**
 * Marks many coins owned or missing in one `PATCH /collection` request. Same optimistic patch,
 * rollback and invalidation as useSetOwnership, applied to every id; a failure marks every id
 * in `failedCoinIds`. With `restore`, after the bulk request re-owned the coins, each entry's
 * values are sent with a single-coin PATCH, one after another. A failed restore doesn't stop the
 * rest and doesn't fail the mutation: its id goes into `data.failedRestoreIds` and
 * `failedCoinIds`. One invalidation at the end.
 */
export function useBulkSetOwnership({ onSettled }: UseBulkSetOwnershipOptions = {}): UseBulkSetOwnershipResult {
  const queryClient = useQueryClient();
  const { failedCoinIds, markFailed } = useFailedCoinIds();

  const mutation = useMutation<
    BulkSetOwnershipResult,
    ApiError,
    BulkSetOwnershipVariables,
    SetOwnershipContext
  >({
    mutationFn: async ({ coinIds, owned, restore }) => {
      const response = await setOwnershipBulk(coinIds, owned);
      if (!owned || restore === undefined) return response;
      const failedRestoreIds: string[] = [];
      // In sequence, so a long Undo doesn't burst past the API's rate limit.
      for (const { coinId, patch } of restore) {
        try {
          await setOwnership(coinId, true, patch);
        } catch {
          failedRestoreIds.push(coinId);
        }
      }
      return { ...response, failedRestoreIds };
    },

    onMutate: async ({ coinIds, owned }) => {
      markFailed(coinIds, false);
      return applyOptimisticOwnership(
        queryClient,
        coinIds.map((coinId) => ({ coinId, owned })),
      );
    },

    onError: (_error, { coinIds }, context) => {
      restoreSnapshots(queryClient, context);
      markFailed(coinIds, true);
    },

    onSuccess: (data, { coinIds, owned }) => {
      if (data.failedRestoreIds !== undefined && data.failedRestoreIds.length > 0) {
        markFailed(data.failedRestoreIds, true);
      }
      if (owned && coinIds.length > 0) track('coins_marked_owned', { via: 'bulk', count: coinIds.length });
    },

    onSettled: async (data, error, variables) => {
      await invalidateOwnershipQueries(queryClient);
      onSettled?.(error ?? null, variables, data);
    },
  });

  return { ...mutation, failedCoinIds };
}

/**
 * Saves an owned coin's values (grade, copies, price with currency, note) with
 * `PATCH /collection/:coinId` `{ owned: true, ...patch }`. Not optimistic: the caches don't
 * change before the answer or on failure. On success the server's values are written into every
 * cached collection list and gap view, the currency is remembered when the patch had a price or
 * a currency and the saved coin has a price, and the caches are invalidated without waiting.
 */
export function useSaveCoinDetails({ onSettled }: UseSaveCoinDetailsOptions = {}): UseMutationResult<
  SetOwnershipResponse,
  ApiError,
  SaveCoinDetailsVariables
> {
  const queryClient = useQueryClient();

  return useMutation<SetOwnershipResponse, ApiError, SaveCoinDetailsVariables>({
    mutationFn: ({ coinId, patch }) => setOwnership(coinId, true, patch),

    onSuccess: (data, { coinId, patch }) => {
      const values = ownershipValuesOf(data);
      applyValuesToCaches(queryClient, coinId, values);
      const touchedPrice = patch.pricePaid !== undefined || patch.currency !== undefined;
      if (touchedPrice && values.pricePaid !== null && values.currency !== null) {
        writeLastCurrency(values.currency);
      }
    },

    onSettled: (_data, error, variables) => {
      void invalidateOwnershipQueries(queryClient);
      onSettled?.(error ?? null, variables);
    },
  });
}
