import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApplySetSourceUpdatesRequest, SetSourceUpdates } from '@coin-collector/shared';
import { ApiError } from '@/lib/api-client';
import { applySetSourceUpdates, getSetSourceUpdates } from '@/lib/user-sets-api';

/**
 * Query key of a set's source updates. It sits under ['user-sets'], so every invalidation of
 * that prefix (usePatchSetCoins on settle, the ownership mutations) refetches it; key[2] is not
 * 'gaps', so the optimistic gap patching never touches it.
 */
export function setSourceUpdatesKey(setId: string) {
  return ['user-sets', setId, 'source-updates'] as const;
}

/** Coins added to the set's source since the clone (owner only). */
export function useSetSourceUpdates(setId: string) {
  return useQuery<SetSourceUpdates, ApiError>({
    queryKey: setSourceUpdatesKey(setId),
    queryFn: () => getSetSourceUpdates(setId),
    enabled: Boolean(setId),
  });
}

/** Adds and/or dismisses coins from the set's new-coins list. Analytics is sent by the caller. */
export function useApplySetSourceUpdates(setId: string) {
  const queryClient = useQueryClient();
  return useMutation<SetSourceUpdates, ApiError, ApplySetSourceUpdatesRequest>({
    mutationFn: (body) => applySetSourceUpdates(setId, body),
    onSuccess: (data) => {
      queryClient.setQueryData(setSourceUpdatesKey(setId), data);
      queryClient.invalidateQueries({ queryKey: ['user-sets'] });
      queryClient.invalidateQueries({ queryKey: ['public-sets', setId] });
    },
    // The list may be stale (e.g. another tab already added a coin): fetch the current one.
    onError: () => {
      queryClient.invalidateQueries({ queryKey: setSourceUpdatesKey(setId) });
    },
  });
}
