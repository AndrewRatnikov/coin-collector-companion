/**
 * Tests for: use-data-reports hooks
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Web: shared pieces (use-data-reports.ts) and
 *                  § Interface Contract → Web hooks, Analytics
 * Covers criteria: #12, #19, #21 (from prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * The API wrappers and the analytics module are mocked (no network). The point of the mutation tests is what the
 * hooks do around the call: the single analytics event on success (category only), the invalidation of the
 * reporter's queries, and, for resolving, a pending state that lasts until the admin list has refetched (R25).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AdminDataReport, AdminDataReportsResponse, MyDataReport } from '@coin-collector/shared';
import { track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';
import {
  createDataReport,
  getAdminDataReports,
  getAdminDataReportsOpenCount,
  getMyDataReports,
  resolveDataReport,
} from '@/lib/data-reports-api';
import {
  ADMIN_DATA_REPORTS_KEY,
  MY_DATA_REPORTS_KEY,
  useAdminDataReports,
  useAdminDataReportsOpenCount,
  useCreateDataReport,
  useMyDataReports,
  useResolveDataReport,
} from '@/lib/hooks/use-data-reports';

vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
  getFirstTouchChannel: vi.fn(() => 'direct'),
}));

vi.mock('@/lib/data-reports-api', () => ({
  createDataReport: vi.fn(),
  getMyDataReports: vi.fn(),
  getAdminDataReports: vi.fn(),
  getAdminDataReportsOpenCount: vi.fn(),
  resolveDataReport: vi.fn(),
}));

const trackMock = vi.mocked(track);
const createDataReportMock = vi.mocked(createDataReport);
const getMyDataReportsMock = vi.mocked(getMyDataReports);
const getAdminDataReportsMock = vi.mocked(getAdminDataReports);
const getOpenCountMock = vi.mocked(getAdminDataReportsOpenCount);
const resolveDataReportMock = vi.mocked(resolveDataReport);

const COIN_ID = '7e57c011-0000-4000-8000-000000000001';
const REPORT_ID = '7e57ca70-0000-4000-8000-000000000001';

const MY_REPORT: MyDataReport = {
  id: REPORT_ID,
  coinId: COIN_ID,
  coin: { id: COIN_ID, country: 'USA', denomination: '1 Cent', year: 1943, mintMark: 'D', variety: '', name: 'Lincoln' },
  category: 'mintage',
  suggestedValue: '484000',
  shownValue: '4840000',
  sourceUrl: null,
  note: null,
  status: 'open',
  reply: null,
  createdAt: new Date('2026-12-01T10:00:00Z'),
  resolvedAt: null,
};

const ADMIN_REPORT: AdminDataReport = {
  id: REPORT_ID,
  category: 'mintage',
  suggestedValue: '484000',
  shownValue: '4840000',
  sourceUrl: null,
  note: null,
  status: 'fixed',
  reply: 'Done',
  createdAt: new Date('2026-12-01T10:00:00Z'),
  resolvedAt: new Date('2026-12-02T10:00:00Z'),
  reporterEmail: 'reporter@example.com',
};

function emptyList(openCount: number): AdminDataReportsResponse {
  return { openCount, total: 0, truncated: false, groups: [] };
}

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, wrapper };
}

beforeEach(() => {
  trackMock.mockClear();
  createDataReportMock.mockReset();
  getMyDataReportsMock.mockReset();
  getAdminDataReportsMock.mockReset();
  getOpenCountMock.mockReset();
  resolveDataReportMock.mockReset();
});

describe('query keys', () => {
  it('are the documented prefixes', () => {
    expect([...MY_DATA_REPORTS_KEY]).toEqual(['data-reports', 'mine']);
    expect([...ADMIN_DATA_REPORTS_KEY]).toEqual(['admin', 'reports']);
  });
});

describe('useMyDataReports', () => {
  it('fetches all of the user reports when no coin is given, and caches them under "all"', async () => {
    getMyDataReportsMock.mockResolvedValue([MY_REPORT]);
    const { queryClient, wrapper } = makeWrapper();

    const { result } = renderHook(() => useMyDataReports(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getMyDataReportsMock).toHaveBeenCalledWith(undefined);
    expect(result.current.data).toEqual([MY_REPORT]);
    expect(queryClient.getQueryData([...MY_DATA_REPORTS_KEY, 'all'])).toEqual([MY_REPORT]);
  });

  it('fetches one coin and caches it under its id', async () => {
    getMyDataReportsMock.mockResolvedValue([MY_REPORT]);
    const { queryClient, wrapper } = makeWrapper();

    const { result } = renderHook(() => useMyDataReports(COIN_ID), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getMyDataReportsMock).toHaveBeenCalledWith(COIN_ID);
    expect(queryClient.getQueryData([...MY_DATA_REPORTS_KEY, COIN_ID])).toEqual([MY_REPORT]);
    expect(queryClient.getQueryData([...MY_DATA_REPORTS_KEY, 'all'])).toBeUndefined();
  });

  it('does not request anything while disabled, and requests once enabled', async () => {
    getMyDataReportsMock.mockResolvedValue([]);
    const { wrapper } = makeWrapper();

    const { result, rerender } = renderHook(({ enabled }) => useMyDataReports(COIN_ID, { enabled }), {
      wrapper,
      initialProps: { enabled: false },
    });
    await act(async () => {});
    expect(getMyDataReportsMock).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe('idle');

    rerender({ enabled: true });

    await waitFor(() => expect(getMyDataReportsMock).toHaveBeenCalledTimes(1));
  });

  it('surfaces a failure as an ApiError', async () => {
    getMyDataReportsMock.mockRejectedValue(new ApiError(500, 'boom'));
    const { wrapper } = makeWrapper();

    const { result } = renderHook(() => useMyDataReports(COIN_ID), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
  });
});

describe('useCreateDataReport (R14, R16)', () => {
  it('sends the coin id and the body, and exposes the created report', async () => {
    createDataReportMock.mockResolvedValue(MY_REPORT);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useCreateDataReport(), { wrapper });

    act(() => {
      result.current.mutate({ coinId: COIN_ID, body: { category: 'mintage', suggestedValue: '484000' } });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(createDataReportMock).toHaveBeenCalledWith(COIN_ID, { category: 'mintage', suggestedValue: '484000' });
    expect(result.current.data).toEqual(MY_REPORT);
  });

  it('tracks data_report_sent once on success, with the category and nothing else', async () => {
    createDataReportMock.mockResolvedValue(MY_REPORT);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useCreateDataReport(), { wrapper });

    act(() => {
      result.current.mutate({
        coinId: COIN_ID,
        body: { category: 'year', suggestedValue: '1943', sourceUrl: 'https://example.com/x', note: 'private words' },
      });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(trackMock).toHaveBeenCalledTimes(1);
    expect(trackMock).toHaveBeenCalledWith('data_report_sent', { category: 'year' });
    expect(JSON.stringify(trackMock.mock.calls)).not.toContain('private words');
    expect(JSON.stringify(trackMock.mock.calls)).not.toContain(COIN_ID);
  });

  it('tracks the category of the request, not a constant', async () => {
    createDataReportMock.mockResolvedValue(MY_REPORT);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useCreateDataReport(), { wrapper });

    act(() => {
      result.current.mutate({ coinId: COIN_ID, body: { category: 'photo_licence' } });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(trackMock).toHaveBeenCalledWith('data_report_sent', { category: 'photo_licence' });
  });

  it('invalidates the reporter queries on success, without waiting for them', async () => {
    createDataReportMock.mockResolvedValue(MY_REPORT);
    const { queryClient, wrapper } = makeWrapper();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockReturnValue(new Promise<void>(() => {}));
    const { result } = renderHook(() => useCreateDataReport(), { wrapper });

    act(() => {
      result.current.mutate({ coinId: COIN_ID, body: { category: 'mintage' } });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: MY_DATA_REPORTS_KEY });
  });

  it.each([400, 429, 500])('does not track and does not invalidate on a %i', async (status) => {
    createDataReportMock.mockRejectedValue(new ApiError(status, 'nope'));
    const { queryClient, wrapper } = makeWrapper();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useCreateDataReport(), { wrapper });

    act(() => {
      result.current.mutate({ coinId: COIN_ID, body: { category: 'mintage' } });
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ status });
    expect(trackMock).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('on a 409 it does not track, and it refreshes the reporter queries so the drawer has fresh data', async () => {
    createDataReportMock.mockRejectedValue(new ApiError(409, 'already'));
    const { queryClient, wrapper } = makeWrapper();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useCreateDataReport(), { wrapper });

    act(() => {
      result.current.mutate({ coinId: COIN_ID, body: { category: 'mintage' } });
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(trackMock).not.toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: MY_DATA_REPORTS_KEY });
  });
});

describe('useAdminDataReports and useAdminDataReportsOpenCount', () => {
  it('fetches the list for the given filters and caches it under them', async () => {
    getAdminDataReportsMock.mockResolvedValue(emptyList(2));
    const { queryClient, wrapper } = makeWrapper();

    const { result } = renderHook(() => useAdminDataReports('fixed', 'mintage'), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getAdminDataReportsMock).toHaveBeenCalledWith('fixed', 'mintage');
    expect(queryClient.getQueryData([...ADMIN_DATA_REPORTS_KEY, 'list', 'fixed', 'mintage'])).toEqual(emptyList(2));
  });

  it('refetches when a filter changes', async () => {
    getAdminDataReportsMock.mockResolvedValue(emptyList(0));
    const { wrapper } = makeWrapper();

    const { result, rerender } = renderHook(({ status }) => useAdminDataReports(status, 'all'), {
      wrapper,
      initialProps: { status: 'open' as 'open' | 'all' },
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    rerender({ status: 'all' });

    await waitFor(() => expect(getAdminDataReportsMock).toHaveBeenCalledWith('all', 'all'));
    expect(getAdminDataReportsMock).toHaveBeenCalledWith('open', 'all');
  });

  it('fetches the open count under its key, and does nothing while disabled', async () => {
    getOpenCountMock.mockResolvedValue({ open: 7 });
    const { queryClient, wrapper } = makeWrapper();

    const disabled = renderHook(() => useAdminDataReportsOpenCount({ enabled: false }), { wrapper });
    await act(async () => {});
    expect(getOpenCountMock).not.toHaveBeenCalled();
    disabled.unmount();

    const { result } = renderHook(() => useAdminDataReportsOpenCount(), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual({ open: 7 }));
    expect(queryClient.getQueryData([...ADMIN_DATA_REPORTS_KEY, 'open-count'])).toEqual({ open: 7 });
  });
});

describe('useResolveDataReport (R25)', () => {
  it('sends the id and the body and exposes the updated report', async () => {
    resolveDataReportMock.mockResolvedValue(ADMIN_REPORT);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useResolveDataReport(), { wrapper });

    act(() => {
      result.current.mutate({ id: REPORT_ID, body: { status: 'fixed', reply: 'Done' } });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(resolveDataReportMock).toHaveBeenCalledWith(REPORT_ID, { status: 'fixed', reply: 'Done' });
    expect(result.current.data).toEqual(ADMIN_REPORT);
  });

  it('invalidates the admin queries and the reporter queries after success', async () => {
    resolveDataReportMock.mockResolvedValue(ADMIN_REPORT);
    const { queryClient, wrapper } = makeWrapper();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useResolveDataReport(), { wrapper });

    act(() => {
      result.current.mutate({ id: REPORT_ID, body: { status: 'wont_fix' } });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ADMIN_DATA_REPORTS_KEY });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: MY_DATA_REPORTS_KEY });
  });

  it('stays pending until the admin list has refetched, then the list shows the fresh data', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    getAdminDataReportsMock
      .mockResolvedValueOnce(emptyList(3))
      .mockImplementationOnce(async () => {
        await gate;
        return emptyList(2);
      });
    resolveDataReportMock.mockResolvedValue(ADMIN_REPORT);
    const { wrapper } = makeWrapper();
    const { result } = renderHook(
      () => ({ list: useAdminDataReports('open', 'all'), resolve: useResolveDataReport() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.data?.openCount).toBe(3));

    act(() => {
      result.current.resolve.mutate({ id: REPORT_ID, body: { status: 'fixed' } });
    });

    await waitFor(() => expect(getAdminDataReportsMock).toHaveBeenCalledTimes(2));
    expect(resolveDataReportMock).toHaveBeenCalledTimes(1);
    expect(result.current.resolve.isPending).toBe(true);
    expect(result.current.resolve.isSuccess).toBe(false);
    expect(result.current.list.data?.openCount).toBe(3);

    release();

    await waitFor(() => expect(result.current.resolve.isSuccess).toBe(true));
    expect(result.current.list.data?.openCount).toBe(2);
  });

  it('does not invalidate anything when the request fails, and exposes the ApiError', async () => {
    resolveDataReportMock.mockRejectedValue(new ApiError(409, 'resolved'));
    const { queryClient, wrapper } = makeWrapper();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useResolveDataReport(), { wrapper });

    act(() => {
      result.current.mutate({ id: REPORT_ID, body: { status: 'fixed' } });
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ status: 409 });
    expect(invalidate).not.toHaveBeenCalled();
  });
});
