import { useQuery } from '@tanstack/react-query';
import { getCollectionMelt } from '@/lib/collection-api';

/**
 * Not under ['collection']: the ownership hooks patch every query with that prefix as an array
 * of owned items, and this one holds a totals object.
 */
export const COLLECTION_MELT_KEY = ['collection-melt'] as const;

export function useCollectionMelt() {
  return useQuery({ queryKey: COLLECTION_MELT_KEY, queryFn: getCollectionMelt });
}
