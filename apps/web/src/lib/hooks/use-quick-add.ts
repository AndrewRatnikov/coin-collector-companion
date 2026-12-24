import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type {
  CoinTypeRef,
  CollectionAdditionRequest,
  CollectionAdditionResponse,
  UndoCollectionAdditionResponse,
} from '@coin-collector/shared';
import type { ApiError } from '@/lib/api-client';
import { invalidateOwnershipQueries } from '@/lib/hooks/use-collection';
import {
  addCopies,
  getQuickAddTypeCoins,
  getQuickAddTypes,
  searchQuickAdd,
  undoAddition,
} from '@/lib/quick-add-api';

/** Quiet time after the last keystroke before the search runs (R11). */
export const QUICK_ADD_SEARCH_DELAY_MS = 250;

/**
 * Debounced Quick add search. Each text has its own query key and no previous data is kept, so
 * an older response never replaces a newer one (R11). Nothing is requested for an empty text.
 */
export function useQuickAddSearch(text: string) {
  const trimmed = text.trim();
  const [debouncedText, setDebouncedText] = useState(trimmed);

  useEffect(() => {
    if (trimmed === debouncedText) return;
    const timer = setTimeout(() => setDebouncedText(trimmed), QUICK_ADD_SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [trimmed, debouncedText]);

  const query = useQuery({
    queryKey: ['quick-add', 'search', debouncedText],
    queryFn: () => searchQuickAdd(debouncedText),
    enabled: debouncedText !== '',
  });

  return { ...query, debouncedText, isDebouncing: trimmed !== debouncedText };
}

export function useQuickAddTypes() {
  return useQuery({
    queryKey: ['quick-add', 'types'],
    queryFn: getQuickAddTypes,
  });
}

export function useQuickAddTypeCoins(ref: CoinTypeRef | null) {
  return useQuery({
    queryKey: [
      'quick-add',
      'type-coins',
      ref?.country ?? '',
      ref?.denomination ?? '',
      ref?.name ?? '',
    ],
    queryFn: () => getQuickAddTypeCoins(ref as CoinTypeRef),
    enabled: ref !== null,
  });
}

// Ownership changed: every owned count, set, collection and catalog badge refetches. The sheet
// keeps its own row states, so no cache is patched here.
function invalidateAfterChange(queryClient: QueryClient) {
  return Promise.all([
    invalidateOwnershipQueries(queryClient, { allCatalogLists: true }),
    queryClient.invalidateQueries({ queryKey: ['quick-add'] }),
  ]);
}

/** Adds copies in one all-or-nothing request (R24, R26). */
export function useAddCopies() {
  const queryClient = useQueryClient();
  return useMutation<CollectionAdditionResponse, ApiError, CollectionAdditionRequest>({
    mutationFn: addCopies,
    onSuccess: () => {
      void invalidateAfterChange(queryClient);
    },
  });
}

/** Takes back one addition; `removeDetails` also removes new coins that gained details since. */
export function useUndoAddition() {
  const queryClient = useQueryClient();
  return useMutation<
    UndoCollectionAdditionResponse,
    ApiError,
    { id: string; removeDetails: boolean }
  >({
    mutationFn: ({ id, removeDetails }) => undoAddition(id, removeDetails),
    onSuccess: () => {
      void invalidateAfterChange(queryClient);
    },
  });
}
