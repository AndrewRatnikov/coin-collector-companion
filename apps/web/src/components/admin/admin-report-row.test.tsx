/**
 * Tests for: AdminReportRow (with ReportSourceLink and ReportStatusPill inside it)
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Web: Admin (admin-report-row.tsx) and
 *                  § Interface Contract → Component: AdminReportRow, Component: ReportSourceLink
 * Covers criteria: #18, #19, #20 (from prd.md), R5, R6, R25, R26 of the brief
 *
 * CONTRACT_GAP: none.
 *
 * The API wrapper `resolveDataReport` is mocked (no network); the real useResolveDataReport hook runs inside a real
 * QueryClientProvider. With no admin list mounted there is nothing to refetch, so "disabled until the refetch" is
 * covered with the page test; here the row is disabled while the request is in flight (a gated promise).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AdminDataReport } from '@coin-collector/shared';
import { AdminReportRow } from '@/components/admin/admin-report-row';
import { ApiError } from '@/lib/api-client';
import { resolveDataReport } from '@/lib/data-reports-api';

vi.mock('@/lib/data-reports-api', () => ({
  createDataReport: vi.fn(),
  getMyDataReports: vi.fn(),
  getAdminDataReports: vi.fn(),
  getAdminDataReportsOpenCount: vi.fn(),
  resolveDataReport: vi.fn(),
}));

const resolveMock = vi.mocked(resolveDataReport);

function makeReport(overrides: Partial<AdminDataReport> = {}): AdminDataReport {
  return {
    id: 'report-1',
    category: 'mintage',
    suggestedValue: '484000',
    shownValue: '4840000',
    sourceUrl: null,
    note: null,
    status: 'open',
    reply: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    resolvedAt: null,
    reporterEmail: 'reporter@example.com',
    ...overrides,
  };
}

function renderRow(report: AdminDataReport, onResolved: (status: string) => void = () => {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ul>
        <AdminReportRow report={report} onResolved={onResolved} />
      </ul>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  resolveMock.mockReset();
  resolveMock.mockResolvedValue(makeReport({ status: 'fixed' }));
});

describe('AdminReportRow: what it shows', () => {
  it('is a list item carrying the report id and status', () => {
    renderRow(makeReport({ id: 'abc' }));

    const row = screen.getByTestId('admin-report-row');
    expect(row.tagName).toBe('LI');
    expect(row).toHaveAttribute('data-report-id', 'abc');
    expect(row).toHaveAttribute('data-status', 'open');
  });

  it('shows the category with its long label', () => {
    const { unmount } = renderRow(makeReport({ category: 'mintage' }));
    expect(screen.getByTestId('admin-report-category')).toHaveTextContent('Mintage');
    unmount();

    renderRow(makeReport({ category: 'specs', suggestedValue: null, shownValue: null }));
    expect(screen.getByTestId('admin-report-category')).toHaveTextContent('Specs (diameter, weight, thickness, material)');
  });

  it('shows the saved value, an arrow and the suggestion for a category with a value (R5)', () => {
    renderRow(makeReport({ category: 'mintage', shownValue: '4840000', suggestedValue: '484000' }));

    expect(screen.getByTestId('admin-report-values')).toHaveTextContent('4,840,000 → 484,000');
  });

  it('formats the saved value like R3 for each category', () => {
    const { unmount } = renderRow(makeReport({ category: 'key_date', shownValue: 'yes', suggestedValue: 'no' }));
    expect(screen.getByTestId('admin-report-values')).toHaveTextContent('Yes → No');
    unmount();

    const second = renderRow(
      makeReport({ category: 'mint_mark', shownValue: '{"mintMark":"D","variety":"Doubled Die"}', suggestedValue: 'S' }),
    );
    expect(screen.getByTestId('admin-report-values')).toHaveTextContent('D · Doubled Die → S');
    second.unmount();

    renderRow(
      makeReport({
        category: 'specs',
        shownValue: '{"diameterMm":19.05,"weightG":3.11,"material":"Bronze"}',
        suggestedValue: null,
      }),
    );
    expect(screen.getByTestId('admin-report-values')).toHaveTextContent('19.05 mm · 3.11 g · Bronze');
    expect(screen.getByTestId('admin-report-values')).not.toHaveTextContent('→');
  });

  it('shows only the suggestion for a category with no saved value, and nothing with neither', () => {
    const { unmount } = renderRow(
      makeReport({ category: 'duplicate', shownValue: null, suggestedValue: 'https://example.com/other' }),
    );
    const values = screen.getByTestId('admin-report-values');
    expect(values).toHaveTextContent('https://example.com/other');
    expect(values).not.toHaveTextContent('→');
    unmount();

    renderRow(makeReport({ category: 'photo', shownValue: null, suggestedValue: null }));
    expect(screen.queryByTestId('admin-report-values')).not.toBeInTheDocument();
  });

  it('shows the reporter email and the date (R26)', () => {
    renderRow(makeReport({ reporterEmail: 'collector@example.org', createdAt: new Date('2026-12-01T12:00:00Z') }));

    expect(screen.getByTestId('admin-report-email')).toHaveTextContent('collector@example.org');
    expect(screen.getByTestId('admin-report-date')).toHaveTextContent('Dec 1, 2026');
  });

  it('shows the note as plain text with its line breaks, and never as markup (R7)', () => {
    renderRow(makeReport({ note: 'First line\n<img src=x onerror=alert(1)> https://example.com/' + 'y'.repeat(150) }));

    const note = screen.getByTestId('admin-report-note');
    expect(note.className).toContain('whitespace-pre-line');
    expect(note.className).toContain('[overflow-wrap:anywhere]');
    expect(note.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(note.querySelector('img')).toBeNull();
    expect(note.querySelector('a')).toBeNull();
  });

  it('omits the note and the link when the report has none', () => {
    renderRow(makeReport({ note: null, sourceUrl: null }));

    expect(screen.queryByTestId('admin-report-note')).not.toBeInTheDocument();
    expect(screen.queryByTestId('report-source-link')).not.toBeInTheDocument();
  });

  it('shows the source link opening in a new tab, without the scheme (R6)', () => {
    renderRow(makeReport({ sourceUrl: 'https://example.com/path?x=1' }));

    const link = screen.getByTestId('report-source-link');
    expect(link.tagName).toBe('A');
    expect(link).toHaveAttribute('href', 'https://example.com/path?x=1');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow');
    expect(link).toHaveTextContent(/^example\.com\/path\?x=1$/);
  });
});

describe('AdminReportRow: an open report', () => {
  it('offers the three decisions, and no reopen, no pill reply and no form yet', () => {
    renderRow(makeReport());

    expect(screen.getByTestId('admin-report-mark-fixed')).toHaveTextContent('Mark fixed');
    expect(screen.getByTestId('admin-report-mark-wont-fix')).toHaveTextContent("Won't fix");
    expect(screen.getByTestId('admin-report-mark-duplicate')).toHaveTextContent('Duplicate');
    expect(screen.queryByTestId('admin-report-reopen')).not.toBeInTheDocument();
    expect(screen.queryByTestId('admin-report-reply-form')).not.toBeInTheDocument();
  });

  it('opens the reply form with the label, a Cancel button and the Fixed hint for Mark fixed', async () => {
    const user = userEvent.setup();
    renderRow(makeReport());

    await user.click(screen.getByTestId('admin-report-mark-fixed'));

    const form = screen.getByTestId('admin-report-reply-form');
    expect(within(form).getByLabelText('Reply to the reporter (optional)')).toBe(screen.getByTestId('admin-report-reply-input'));
    expect(within(form).getByTestId('admin-report-reply-hint')).toHaveTextContent('Fixed in fixtures, live after the next import.');
    expect(within(form).getByTestId('admin-report-reply-confirm')).toHaveTextContent('Mark fixed');
    expect(within(form).getByTestId('admin-report-reply-cancel')).toHaveTextContent('Cancel');
    expect(resolveMock).not.toHaveBeenCalled();
  });

  it.each([
    ['admin-report-mark-wont-fix', "Mark won't fix"],
    ['admin-report-mark-duplicate', 'Mark duplicate'],
  ])('%s opens the form with its own confirm text and no Fixed hint', async (button, confirm) => {
    const user = userEvent.setup();
    renderRow(makeReport());

    await user.click(screen.getByTestId(button));

    expect(screen.getByTestId('admin-report-reply-confirm')).toHaveTextContent(confirm);
    expect(screen.queryByTestId('admin-report-reply-hint')).not.toBeInTheDocument();
  });

  it('closes the form and sends nothing on Cancel', async () => {
    const user = userEvent.setup();
    renderRow(makeReport());
    await user.click(screen.getByTestId('admin-report-mark-fixed'));
    fireEvent.change(screen.getByTestId('admin-report-reply-input'), { target: { value: 'typed' } });

    await user.click(screen.getByTestId('admin-report-reply-cancel'));

    expect(screen.queryByTestId('admin-report-reply-form')).not.toBeInTheDocument();
    expect(resolveMock).not.toHaveBeenCalled();
  });

  it.each([
    ['admin-report-mark-fixed', 'fixed'],
    ['admin-report-mark-wont-fix', 'wont_fix'],
    ['admin-report-mark-duplicate', 'duplicate'],
  ] as const)('%s sends its status with the raw reply text and then reports the result', async (button, status) => {
    const user = userEvent.setup();
    const onResolved = vi.fn();
    resolveMock.mockResolvedValue(makeReport({ status }));
    renderRow(makeReport({ id: 'report-7' }), onResolved);
    await user.click(screen.getByTestId(button));
    fireEvent.change(screen.getByTestId('admin-report-reply-input'), { target: { value: '  Thanks, done.\nSecond line  ' } });

    await user.click(screen.getByTestId('admin-report-reply-confirm'));

    await waitFor(() => expect(onResolved).toHaveBeenCalledWith(status));
    expect(resolveMock).toHaveBeenCalledTimes(1);
    expect(resolveMock).toHaveBeenCalledWith('report-7', { status, reply: '  Thanks, done.\nSecond line  ' });
  });

  it('disables the whole row while the request is in flight, then calls onResolved', async () => {
    const user = userEvent.setup();
    let release: (report: AdminDataReport) => void = () => {};
    resolveMock.mockReturnValue(
      new Promise<AdminDataReport>((resolve) => {
        release = resolve;
      }),
    );
    const onResolved = vi.fn();
    renderRow(makeReport(), onResolved);
    await user.click(screen.getByTestId('admin-report-mark-fixed'));

    await user.click(screen.getByTestId('admin-report-reply-confirm'));

    await waitFor(() => expect(screen.getByTestId('admin-report-reply-input')).toBeDisabled());
    expect(screen.getByTestId('admin-report-reply-confirm')).toBeDisabled();
    expect(screen.getByTestId('admin-report-reply-cancel')).toBeDisabled();
    expect(screen.getByTestId('admin-report-mark-fixed')).toBeDisabled();
    expect(screen.getByTestId('admin-report-mark-wont-fix')).toBeDisabled();
    expect(screen.getByTestId('admin-report-mark-duplicate')).toBeDisabled();
    expect(onResolved).not.toHaveBeenCalled();

    release(makeReport({ status: 'fixed' }));

    await waitFor(() => expect(onResolved).toHaveBeenCalledWith('fixed'));
  });

  describe('when the request fails', () => {
    async function failWith(error: ApiError) {
      const user = userEvent.setup();
      resolveMock.mockRejectedValue(error);
      const onResolved = vi.fn();
      renderRow(makeReport(), onResolved);
      await user.click(screen.getByTestId('admin-report-mark-fixed'));
      fireEvent.change(screen.getByTestId('admin-report-reply-input'), { target: { value: 'My reply text' } });
      await user.click(screen.getByTestId('admin-report-reply-confirm'));
      const alert = await screen.findByTestId('admin-report-error');
      return { alert, onResolved };
    }

    it('shows the API validation details joined by ", " on a 400', async () => {
      const { alert } = await failWith(new ApiError(400, 'x', ['reply is too long', 'status is invalid']));

      expect(alert).toHaveAttribute('role', 'alert');
      expect(alert).toHaveTextContent('reply is too long, status is invalid');
    });

    it('shows the conflict message on a 409', async () => {
      const { alert } = await failWith(new ApiError(409, 'This report has already been resolved'));

      expect(alert).toHaveTextContent(
        'This submission was already reviewed, or another coin already has the same details.',
      );
    });

    it('shows the forbidden message on a 403', async () => {
      const { alert } = await failWith(new ApiError(403, 'Forbidden resource'));

      expect(alert).toHaveTextContent("You don't have permission to view this page.");
    });

    it('shows the generic message on any other failure', async () => {
      const { alert } = await failWith(new ApiError(500, 'Internal server error'));

      expect(alert).toHaveTextContent('Something went wrong. Please try again.');
    });

    it('keeps the form with its text, enables the buttons again and does not report a result', async () => {
      const { onResolved } = await failWith(new ApiError(500, 'boom'));

      expect(screen.getByTestId('admin-report-reply-form')).toBeInTheDocument();
      expect(screen.getByTestId('admin-report-reply-input')).toHaveValue('My reply text');
      expect(screen.getByTestId('admin-report-reply-input')).toBeEnabled();
      expect(screen.getByTestId('admin-report-reply-confirm')).toBeEnabled();
      expect(onResolved).not.toHaveBeenCalled();
    });
  });
});

describe('AdminReportRow: a resolved report', () => {
  const RESOLVED = { status: 'fixed' as const, reply: 'Corrected in the fixtures.\nLive after the import.', resolvedAt: new Date('2026-12-05T10:00:00Z') };

  it('shows the status pill and the reply, and offers only Reopen', () => {
    renderRow(makeReport(RESOLVED));

    expect(screen.getByTestId('report-status-pill')).toHaveAttribute('data-status', 'fixed');
    expect(screen.getByTestId('admin-report-reply')).toHaveTextContent('Corrected in the fixtures.');
    expect(screen.getByTestId('admin-report-reopen')).toHaveTextContent('Reopen');
    expect(screen.queryByTestId('admin-report-mark-fixed')).not.toBeInTheDocument();
    expect(screen.queryByTestId('admin-report-mark-wont-fix')).not.toBeInTheDocument();
    expect(screen.queryByTestId('admin-report-mark-duplicate')).not.toBeInTheDocument();
    expect(screen.getByTestId('admin-report-row')).toHaveAttribute('data-status', 'fixed');
  });

  it('keeps the reply as plain text with its line breaks', () => {
    renderRow(makeReport({ ...RESOLVED, reply: 'a\n<b>b</b>' }));

    const reply = screen.getByTestId('admin-report-reply');
    expect(reply.className).toContain('whitespace-pre-line');
    expect(reply.className).toContain('[overflow-wrap:anywhere]');
    expect(reply.querySelector('b')).toBeNull();
  });

  it('has no reply element when the report was closed without one', () => {
    renderRow(makeReport({ status: 'wont_fix', reply: null, resolvedAt: new Date('2026-12-05T10:00:00Z') }));

    expect(screen.queryByTestId('admin-report-reply')).not.toBeInTheDocument();
    expect(screen.getByTestId('report-status-pill')).toHaveAttribute('data-status', 'wont_fix');
  });

  it('reopens with a body that has no reply key, and reports the result', async () => {
    const user = userEvent.setup();
    const onResolved = vi.fn();
    resolveMock.mockResolvedValue(makeReport({ status: 'open' }));
    renderRow(makeReport({ ...RESOLVED, id: 'report-9' }), onResolved);

    await user.click(screen.getByTestId('admin-report-reopen'));

    await waitFor(() => expect(onResolved).toHaveBeenCalledWith('open'));
    expect(resolveMock).toHaveBeenCalledWith('report-9', { status: 'open' });
    expect(resolveMock.mock.calls[0][1]).not.toHaveProperty('reply');
  });

  it('disables Reopen while the request is in flight', async () => {
    const user = userEvent.setup();
    let release: (report: AdminDataReport) => void = () => {};
    resolveMock.mockReturnValue(
      new Promise<AdminDataReport>((resolve) => {
        release = resolve;
      }),
    );
    renderRow(makeReport(RESOLVED));

    await user.click(screen.getByTestId('admin-report-reopen'));

    await waitFor(() => expect(screen.getByTestId('admin-report-reopen')).toBeDisabled());
    release(makeReport({ status: 'open' }));
    await waitFor(() => expect(screen.getByTestId('admin-report-reopen')).toBeEnabled());
  });

  it('shows the error message when reopening fails', async () => {
    const user = userEvent.setup();
    resolveMock.mockRejectedValue(new ApiError(409, 'The reporter already has an open report for this coin and category'));
    renderRow(makeReport(RESOLVED));

    await user.click(screen.getByTestId('admin-report-reopen'));

    expect(await screen.findByTestId('admin-report-error')).toHaveTextContent(
      'This submission was already reviewed, or another coin already has the same details.',
    );
  });
});
