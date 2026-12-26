import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from '@tanstack/react-query';
import type {
  ChecklistProgressItem,
  CoinGrade,
  CreateSetRequestBody,
  GapViewResponse,
  PatchSetCoinsRequest,
  SetMembership,
  UserSetCoinSummary,
  UserSetSummary,
  WantListResponse,
} from '@coin-collector/shared';
import { ApiError } from '@/lib/api-client';
import { forgetSavedSet } from '@/lib/pwa/service-worker';
import { shareKeepingRequestedAt, withRequestedAt } from '@/lib/requested-at';
import { removeCoinsFromGaps } from '@/lib/set-page';
import {
  createSet,
  deleteSet,
  getCanonicalSetGaps,
  getChecklistProgress,
  getSetGaps,
  getSetMemberships,
  getSetsSummary,
  getUserSets,
  getWantList,
  patchSetCoins,
  renameSet,
  updateSetCirculationOnly,
  updateSetMinGrade,
} from '@/lib/user-sets-api';

// Runs even while the browser is offline, so the request fails at once instead of pausing and the
// page can show its saved copy. React Query drops refetchOnReconnect for 'always' unless asked.
const OFFLINE_READY = { networkMode: 'always', refetchOnReconnect: true } as const;

// The want lists hide coins marked on this device until the data was requested after the send, so
// these two queries remember when theirs was.
const KEEP_REQUESTED_AT = { structuralSharing: shareKeepingRequestedAt } as const;

// `enabled` lets a public page skip this authenticated call for an anonymous visitor
// (see useCollection).
export function useUserSets({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['user-sets'],
    queryFn: getUserSets,
    enabled,
  });
}

// Under the ['user-sets'] prefix on purpose: every set and ownership mutation invalidates
// ['user-sets'], which refreshes this summary too.
export function useSetsSummary() {
  return useQuery({
    queryKey: ['user-sets', 'summary'],
    queryFn: getSetsSummary,
  });
}

// The combined want list across every set. Under the ['user-sets'] prefix so every set and
// ownership mutation's invalidation refetches it; the 2-part key keeps it out of the optimistic
// gap patching (isGapsKey matches 3-part keys only).
export function useWantList() {
  return useQuery<WantListResponse>({
    queryKey: ['user-sets', 'wants'],
    queryFn: () => withRequestedAt(getWantList),
    ...KEEP_REQUESTED_AT,
    ...OFFLINE_READY,
  });
}

// Which coins each set holds (the stats page). Under the ['user-sets'] prefix with a 2-part key,
// for the same reasons as useWantList.
export function useSetMemberships() {
  return useQuery<SetMembership[]>({
    queryKey: ['user-sets', 'memberships'],
    queryFn: getSetMemberships,
  });
}

// The checklists the caller's coins already start (the import's Done step, mounted only after a
// confirm succeeded). Under the ['user-sets'] prefix so the confirm's invalidation refetches it.
export const CHECKLIST_PROGRESS_KEY = ['user-sets', 'checklist-progress'] as const;

export function useChecklistProgress() {
  return useQuery<ChecklistProgressItem[]>({
    queryKey: CHECKLIST_PROGRESS_KEY,
    queryFn: getChecklistProgress,
  });
}

export function useSetGaps(id: string, { offlineReady = false }: { offlineReady?: boolean } = {}) {
  return useQuery<GapViewResponse>({
    queryKey: ['user-sets', id, 'gaps'],
    queryFn: () => withRequestedAt(() => getSetGaps(id)),
    ...KEEP_REQUESTED_AT,
    enabled: Boolean(id),
    ...(offlineReady ? OFFLINE_READY : {}),
  });
}

// The caller's own progress on a curated checklist. Under ['user-sets'] so every ownership
// mutation's invalidation refreshes it; the 4-part key keeps it out of the optimistic gap
// patching (isGapsKey matches 3-part keys only). `enabled: false` for signed-out visitors.
export function useCanonicalSetGaps(id: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery<GapViewResponse>({
    queryKey: ['user-sets', 'canonical', id, 'gaps'],
    queryFn: () => getCanonicalSetGaps(id),
    enabled: enabled && Boolean(id),
  });
}

export function useCreateSet() {
  const queryClient = useQueryClient();
  return useMutation<UserSetSummary, ApiError, CreateSetRequestBody>({
    mutationFn: (body) => createSet(body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-sets'] });
    },
  });
}

export function useRenameSet() {
  const queryClient = useQueryClient();
  return useMutation<UserSetSummary, ApiError, { id: string; name: string }>({
    mutationFn: ({ id, name }) => renameSet(id, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-sets'] });
    },
  });
}

/**
 * Saves the set's minimum grade. Not optimistic: `needsUpgrade` and `upgradeCount` come from
 * the server, so `onSuccess` returns the invalidation promise and the mutation stays pending
 * until the gap view (under ['user-sets']) has been refetched. On error the cache is untouched.
 */
export function useUpdateSetMinGrade(): UseMutationResult<
  UserSetSummary,
  ApiError,
  { id: string; minGrade: CoinGrade | null }
> {
  const queryClient = useQueryClient();
  return useMutation<UserSetSummary, ApiError, { id: string; minGrade: CoinGrade | null }>({
    mutationFn: ({ id, minGrade }) => updateSetMinGrade(id, minGrade),
    onSuccess: (_data, { id }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['user-sets'] }),
        queryClient.invalidateQueries({ queryKey: ['public-sets', id] }),
      ]),
  });
}

/**
 * Saves the set's "Circulation coins only" switch. Not optimistic, like useUpdateSetMinGrade: the
 * server decides which coins count, so the save stays pending until the gap view is refetched.
 * The switch sits in a menu that can close mid-save, so `pendingValue` is read from the mutation
 * cache (right after a remount too), and the callbacks belong to the mutation, not to the caller.
 */
export function useUpdateSetCirculationOnly(
  id: string,
  options: { onSaved?: (value: boolean) => void; onFailed?: () => void } = {},
): { pendingValue: boolean | null; save: (value: boolean) => void } {
  const queryClient = useQueryClient();
  const mutationKey = ['set-circulation-only', id];
  const { mutate } = useMutation<UserSetSummary, ApiError, boolean>({
    mutationKey,
    mutationFn: (value) => updateSetCirculationOnly(id, value),
    onSuccess: async (_data, value) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['user-sets'] }),
        queryClient.invalidateQueries({ queryKey: ['public-sets', id] }),
      ]);
      options.onSaved?.(value);
    },
    onError: () => options.onFailed?.(),
  });
  const pending = useMutationState({
    filters: { mutationKey, exact: true, status: 'pending' },
    select: (mutation) => mutation.state.variables as boolean,
  });
  return { pendingValue: pending.at(-1) ?? null, save: (value) => mutate(value) };
}

export function useDeleteSet() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (id) => deleteSet(id),
    onSuccess: (_data, id) => {
      forgetSavedSet(id);
      queryClient.invalidateQueries({ queryKey: ['user-sets'] });
    },
  });
}

interface PatchSetCoinsContext {
  previousGaps?: GapViewResponse;
}

/**
 * Adds or removes coins in a set. `remove` is optimistic: the slots leave the cached gap view
 * at once and come back if the request fails. `add` waits for the server (the new slot's
 * position and coin detail come from the refetch).
 */
export function usePatchSetCoins(setId: string) {
  const queryClient = useQueryClient();
  const gapsKey = ['user-sets', setId, 'gaps'];
  return useMutation<UserSetCoinSummary[], ApiError, PatchSetCoinsRequest, PatchSetCoinsContext>({
    mutationFn: (body) => patchSetCoins(setId, body),
    onMutate: async (body) => {
      if (!body.remove || body.remove.length === 0) return {};
      await queryClient.cancelQueries({ queryKey: gapsKey });
      const previousGaps = queryClient.getQueryData<GapViewResponse>(gapsKey);
      if (previousGaps !== undefined) {
        const next = removeCoinsFromGaps(previousGaps, body.remove);
        if (next !== previousGaps) queryClient.setQueryData(gapsKey, next);
      }
      return { previousGaps };
    },
    onError: (_error, _body, context) => {
      if (context?.previousGaps !== undefined) {
        queryClient.setQueryData(gapsKey, context.previousGaps);
      }
    },
    // On settle, not only on success, so a failed remove also refetches the real state.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['user-sets', setId, 'gaps'] });
      queryClient.invalidateQueries({ queryKey: ['public-sets', setId] });
      queryClient.invalidateQueries({ queryKey: ['user-sets'] });
    },
  });
}

/** Adds coins to any of the user's sets (the row menu's "Add to another set…"). */
export function useAddCoinsToSet(): UseMutationResult<
  UserSetCoinSummary[],
  ApiError,
  { setId: string; coinIds: string[] }
> {
  const queryClient = useQueryClient();
  return useMutation<UserSetCoinSummary[], ApiError, { setId: string; coinIds: string[] }>({
    mutationFn: ({ setId, coinIds }) => patchSetCoins(setId, { add: coinIds }),
    onSuccess: (_data, { setId }) => {
      queryClient.invalidateQueries({ queryKey: ['user-sets', setId, 'gaps'] });
      queryClient.invalidateQueries({ queryKey: ['public-sets', setId] });
    },
  });
}
