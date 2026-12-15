import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdminDataReport,
  AdminDataReportsOpenCount,
  AdminDataReportsResponse,
  CreateDataReportRequest,
  DataReportCategoryFilter,
  DataReportStatusFilter,
  MyDataReport,
  ResolveDataReportRequest,
} from '@coin-collector/shared';
import { track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';
import {
  createDataReport,
  getAdminDataReports,
  getAdminDataReportsOpenCount,
  getMyDataReports,
  resolveDataReport,
} from '@/lib/data-reports-api';

/** Prefix of every query holding the signed-in user's own reports. */
export const MY_DATA_REPORTS_KEY = ['data-reports', 'mine'] as const;
/** Prefix of the admin report list(s) and the open count. */
export const ADMIN_DATA_REPORTS_KEY = ['admin', 'reports'] as const;

// The user's reports, all of them (My submissions › Reports) or for one coin (the coin page).
// `enabled` lets the coin page skip the call when signed out or the coin isn't approved.
export function useMyDataReports(coinId?: string, options: { enabled?: boolean } = {}) {
  return useQuery<MyDataReport[], ApiError>({
    queryKey: [...MY_DATA_REPORTS_KEY, coinId ?? 'all'],
    queryFn: () => getMyDataReports(coinId),
    enabled: options.enabled ?? true,
  });
}

export function useCreateDataReport() {
  const queryClient = useQueryClient();
  return useMutation<MyDataReport, ApiError, { coinId: string; body: CreateDataReportRequest }>({
    mutationFn: ({ coinId, body }) => createDataReport(coinId, body),
    onSuccess: (_data, variables) => {
      // The only analytics call for reports: the category, never the note, link, value or coin.
      track('data_report_sent', { category: variables.body.category });
      // Not awaited: the sent view shows at once while the card and drawer data refetch.
      void queryClient.invalidateQueries({ queryKey: MY_DATA_REPORTS_KEY });
    },
    onError: (error) => {
      // A 409 means the user already has an open report there: fetch it so the drawer can show it.
      if (error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: MY_DATA_REPORTS_KEY });
      }
    },
  });
}

export function useAdminDataReports(status: DataReportStatusFilter, category: DataReportCategoryFilter) {
  return useQuery<AdminDataReportsResponse, ApiError>({
    queryKey: [...ADMIN_DATA_REPORTS_KEY, 'list', status, category],
    queryFn: () => getAdminDataReports(status, category),
  });
}

export function useAdminDataReportsOpenCount(options: { enabled?: boolean } = {}) {
  return useQuery<AdminDataReportsOpenCount, ApiError>({
    queryKey: [...ADMIN_DATA_REPORTS_KEY, 'open-count'],
    queryFn: getAdminDataReportsOpenCount,
    enabled: options.enabled ?? true,
  });
}

export function useResolveDataReport() {
  const queryClient = useQueryClient();
  return useMutation<AdminDataReport, ApiError, { id: string; body: ResolveDataReportRequest }>({
    mutationFn: ({ id, body }) => resolveDataReport(id, body),
    // Returned, so the mutation stays pending until the admin list and the open count have
    // refetched: the row stays disabled until the fresh data is on screen (R25).
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ADMIN_DATA_REPORTS_KEY }),
        queryClient.invalidateQueries({ queryKey: MY_DATA_REPORTS_KEY }),
      ]),
  });
}
