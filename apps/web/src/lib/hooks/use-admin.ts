import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdminCoin,
  AdminCoinListItem,
  AdminCoinSource,
  AdminImportGroup,
  ApproveImportGroupRequest,
  ApproveImportGroupResponse,
  PaginatedResponse,
  ReviewCoinRequest,
} from '@coin-collector/shared';
import { approveImportGroup, getAdminCoins, getImportGroups, reviewCoin } from '@/lib/admin-api';
import { ApiError } from '@/lib/api-client';

// The review page shows one page of this size with no pager: reviewed coins drop out of
// the pending list and it refetches, so a backlog drains page by page.
export const PENDING_SUBMISSIONS_LIMIT = 50;

// 'form' (the default) sends exactly the request it sent before sources existed (no source param).
export function usePendingSubmissions(source: AdminCoinSource = 'form') {
  return useQuery<PaginatedResponse<AdminCoinListItem>, ApiError>({
    queryKey: ['admin', 'coins', 'pending', source],
    queryFn: () =>
      getAdminCoins(
        source === 'form'
          ? { status: 'pending', limit: PENDING_SUBMISSIONS_LIMIT }
          : { status: 'pending', source, limit: PENDING_SUBMISSIONS_LIMIT },
      ),
  });
}

export function useImportGroups(enabled: boolean) {
  return useQuery<AdminImportGroup[], ApiError>({
    queryKey: ['admin', 'coins', 'import-groups'],
    queryFn: getImportGroups,
    enabled,
  });
}

export function useApproveImportGroup() {
  const queryClient = useQueryClient();
  return useMutation<ApproveImportGroupResponse, ApiError, ApproveImportGroupRequest>({
    mutationFn: (body) => approveImportGroup(body),
    onSuccess: () => {
      // The approved coins leave the pending lists and groups, and join the public catalog.
      queryClient.invalidateQueries({ queryKey: ['admin', 'coins'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
    },
  });
}

export function useReviewCoin() {
  const queryClient = useQueryClient();
  return useMutation<AdminCoin, ApiError, { id: string; body: ReviewCoinRequest }>({
    mutationFn: ({ id, body }) => reviewCoin(id, body),
    onSuccess: () => {
      // The reviewed coin leaves the pending list; an approval also changes what the
      // public catalog (and the submitter's "My submissions") returns.
      queryClient.invalidateQueries({ queryKey: ['admin', 'coins'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
    },
  });
}
