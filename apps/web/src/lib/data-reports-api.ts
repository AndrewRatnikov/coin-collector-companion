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
import { apiFetch } from './api-client';

// POST /catalog/:id/reports: a signed-in collector reports a data issue on an approved coin.
export async function createDataReport(coinId: string, body: CreateDataReportRequest): Promise<MyDataReport> {
  return apiFetch<MyDataReport>(`/catalog/${coinId}/reports`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// GET /reports/mine: the caller's own reports, newest first, optionally for one coin.
export async function getMyDataReports(coinId?: string): Promise<MyDataReport[]> {
  const query = coinId === undefined ? '' : `?coinId=${encodeURIComponent(coinId)}`;
  return apiFetch<MyDataReport[]>(`/reports/mine${query}`);
}

// GET /admin/reports: both filters are always sent. A non-admin gets an ApiError with status 403.
export async function getAdminDataReports(
  status: DataReportStatusFilter,
  category: DataReportCategoryFilter,
): Promise<AdminDataReportsResponse> {
  return apiFetch<AdminDataReportsResponse>(`/admin/reports?status=${status}&category=${category}`);
}

// GET /admin/reports/open-count
export async function getAdminDataReportsOpenCount(): Promise<AdminDataReportsOpenCount> {
  return apiFetch<AdminDataReportsOpenCount>('/admin/reports/open-count');
}

// PATCH /admin/reports/:id: resolve (fixed, wont_fix, duplicate) or reopen (open, no reply).
export async function resolveDataReport(id: string, body: ResolveDataReportRequest): Promise<AdminDataReport> {
  return apiFetch<AdminDataReport>(`/admin/reports/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}
