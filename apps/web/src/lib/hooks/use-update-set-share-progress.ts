import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import type { GapViewResponse, UserSetSummary } from '@coin-collector/shared';
import { ApiError } from '@/lib/api-client';
import { getSetGaps, updateSetShareProgress } from '@/lib/user-sets-api';

/**
 * Saves the set's "Show my progress" switch. The Share dialog can close mid-save, so `pendingValue`
 * is read from the mutation cache (right after a remount too), and `onFailed` belongs to the
 * mutation, not to the dialog.
 *
 * A successful save writes the value into the cached gap view instead of refetching it: no number
 * depends on it, and a failed refetch would replace the whole page with its error state.
 */
export function useUpdateSetShareProgress(
  id: string,
  options: { onFailed?: (value: boolean) => void } = {},
): { pendingValue: boolean | null; save: (value: boolean) => void } {
  const queryClient = useQueryClient();
  const mutationKey = ['set-share-progress', id];
  const queryKey = ['user-sets', id, 'gaps'];

  const writeValue = (shareProgress: boolean | undefined) =>
    queryClient.setQueryData<GapViewResponse>(queryKey, (old) => old && { ...old, shareProgress });

  const lastSaveId = () =>
    queryClient.getMutationCache().findAll({ mutationKey, exact: true }).at(-1)?.mutationId ?? 0;

  // The server may have saved the change although its answer was lost: show what it really has.
  const readValueBack = async () => {
    const saveId = lastSaveId();
    try {
      const { shareProgress } = await getSetGaps(id);
      // A newer save decides the value; this answer may predate it.
      if (lastSaveId() <= saveId) writeValue(shareProgress);
    } catch {
      // The failure is already reported.
    }
  };

  const { mutate } = useMutation<UserSetSummary, Error, boolean>({
    mutationKey,
    mutationFn: (value) => updateSetShareProgress(id, value),
    // Offline, fail at once: a paused save would be sent later, when nobody expects it.
    networkMode: 'always',
    onSuccess: async (_data, value) => {
      // A gap view read that is already running may carry the old value: start it again.
      const refetching = queryClient.isFetching({ queryKey }) > 0;
      await queryClient.cancelQueries({ queryKey });
      writeValue(value);
      if (refetching) void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error, value) => {
      options.onFailed?.(value);
      const refused = error instanceof ApiError && error.status < 500;
      if (!refused) void readValueBack();
    },
  });

  const pending = useMutationState({
    filters: { mutationKey, exact: true, status: 'pending' },
    select: (mutation) => mutation.state.variables as boolean,
  });
  return { pendingValue: pending.at(-1) ?? null, save: (value) => mutate(value) };
}
