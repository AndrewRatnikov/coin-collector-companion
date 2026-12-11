import type {
  AdminCoin,
  AdminCoinListItem,
  AdminCoinSource,
  AdminImportGroup,
  ApproveImportGroupRequest,
  ApproveImportGroupResponse,
  CoinStatus,
  PaginatedResponse,
  ReviewCoinRequest,
} from '@coin-collector/shared';
import { apiFetch } from './api-client';

export interface AdminCoinsParams {
  status?: CoinStatus;
  source?: AdminCoinSource; // left out of the query when not given (the API defaults to form)
  page?: number;
  limit?: number;
}

// GET /admin/coins. A non-admin gets an ApiError with status 403 (apiFetch only
// special-cases 401), which the review page renders as its "not authorized" state.
export async function getAdminCoins(params: AdminCoinsParams = {}): Promise<PaginatedResponse<AdminCoinListItem>> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return apiFetch<PaginatedResponse<AdminCoinListItem>>(`/admin/coins${query ? `?${query}` : ''}`);
}

// GET /admin/coins/import-groups: pending import submissions by exact country and denomination.
export async function getImportGroups(): Promise<AdminImportGroup[]> {
  return apiFetch<AdminImportGroup[]>('/admin/coins/import-groups');
}

// POST /admin/coins/approve-group: approve every pending import coin of one group.
export async function approveImportGroup(
  body: ApproveImportGroupRequest,
): Promise<ApproveImportGroupResponse> {
  return apiFetch<ApproveImportGroupResponse>('/admin/coins/approve-group', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// PATCH /admin/coins/:id: approve or reject a pending coin, optionally with edits.
export async function reviewCoin(id: string, body: ReviewCoinRequest): Promise<AdminCoin> {
  return apiFetch<AdminCoin>(`/admin/coins/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}
