import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { PublicSetsResponse, UserSetDetail } from '@coin-collector/shared';
import { getPublicSet, getPublicSets, type PublicSetsFilters } from '@/lib/public-sets-api';

// Same as OFFLINE_READY in use-user-sets.ts.
const OFFLINE_READY = { networkMode: 'always', refetchOnReconnect: true } as const;

/**
 * Server-rendered data: use it as the cache entry and never refetch it in the browser. Without
 * it the query options stay exactly as before (the client fallback path).
 */
function serverInitialDataOptions<T>(initialData: T | undefined) {
  if (initialData === undefined) return {};
  return {
    initialData,
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  } as const;
}

export function usePublicSets(
  filters: PublicSetsFilters = {},
  options?: { initialData?: PublicSetsResponse },
) {
  return useQuery({
    queryKey: ['public-sets', filters],
    queryFn: () => getPublicSets(filters),
    // A filter, sort or page change keeps showing the previous results (dimmed) until the new ones arrive.
    placeholderData: keepPreviousData,
    ...serverInitialDataOptions(options?.initialData),
  });
}

export function usePublicSet(
  id: string,
  options?: { initialData?: UserSetDetail; offlineReady?: boolean },
) {
  return useQuery({
    queryKey: ['public-sets', id],
    queryFn: () => getPublicSet(id),
    enabled: Boolean(id),
    ...(options?.offlineReady ? OFFLINE_READY : {}),
    ...serverInitialDataOptions(options?.initialData),
  });
}
