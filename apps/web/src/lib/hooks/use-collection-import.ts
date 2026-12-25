import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  ImportColumnMapping,
  ImportConfirmRequest,
  ImportConfirmResponse,
  ImportPreviewResponse,
  ImportSource,
} from '@coin-collector/shared';
import { track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';
import { confirmImport, previewImport } from '@/lib/collection-import-api';
import { COLLECTION_MELT_KEY } from '@/lib/hooks/use-collection-melt';

// Preview is read-only on the server, so it invalidates nothing.
export function usePreviewImport() {
  return useMutation<
    ImportPreviewResponse,
    ApiError,
    { file: File; mapping?: ImportColumnMapping; source?: ImportSource }
  >({
    // A third argument only when there is a source, so a preview without one calls exactly as before.
    mutationFn: ({ file, mapping, source }) =>
      source === undefined ? previewImport(file, mapping) : previewImport(file, mapping, source),
  });
}

export function useConfirmImport() {
  const queryClient = useQueryClient();
  return useMutation<ImportConfirmResponse, ApiError, ImportConfirmRequest>({
    // A fourth argument only when there are details, so a confirm without them calls exactly
    // as before.
    mutationFn: ({ coinIds, grades, submissions, details }) =>
      details !== undefined && details.length > 0
        ? confirmImport(coinIds, grades ?? [], submissions ?? [], details)
        : confirmImport(coinIds, grades ?? [], submissions ?? []),
    onSuccess: (data) => {
      // Ownership is global, so every collection, set and gap view (the dashboard reads
      // ['user-sets', id, 'gaps']) may have changed.
      queryClient.invalidateQueries({ queryKey: ['collection'] });
      queryClient.invalidateQueries({ queryKey: COLLECTION_MELT_KEY });
      queryClient.invalidateQueries({ queryKey: ['user-sets'] });
      queryClient.invalidateQueries({ queryKey: ['public-sets'] });
      queryClient.invalidateQueries({ queryKey: ['canonical-sets'] });
      // New or reused own submissions show up on My submissions (a catalog query).
      if (data.submitted > 0) queryClient.invalidateQueries({ queryKey: ['catalog'] });
      if (data.created > 0) track('coins_marked_owned', { via: 'import', count: data.created });
    },
  });
}
