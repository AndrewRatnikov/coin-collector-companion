/**
 * Tests for: MyReportsPage (My submissions › Reports)
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Web: My submissions › Reports and § Interface Contract →
 *                  Page: My submissions › Reports
 * Covers criteria: #16, #20 (from prd.md), R17, R18, R19 of the brief
 *
 * CONTRACT_GAP: none.
 *
 * useMyDataReports is mocked entirely: this file proves what the page renders for each query state and each report.
 * The coin title and eyebrow are compared with getCoinName from shared, so the page cannot hard-code them.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { getCoinName } from '@coin-collector/shared';
import type { MyDataReport } from '@coin-collector/shared';
import MyReportsPage from '@/app/catalog/mine/reports/page';
import { setStoredToken } from '@/lib/auth-token';
import { useMyDataReports } from '@/lib/hooks/use-data-reports';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
}));

vi.mock('@/lib/hooks/use-data-reports', () => ({
  useMyDataReports: vi.fn(),
}));

const useMyDataReportsMock = vi.mocked(useMyDataReports);

function queryResult(overrides: Record<string, unknown> = {}) {
  return { data: undefined, isLoading: false, isError: false, ...overrides } as never;
}

const WHEAT = {
  id: 'coin-1',
  country: 'USA',
  denomination: '1 Cent',
  year: 1943,
  mintMark: 'D',
  variety: 'Steel',
  name: 'Lincoln Wheat Cent',
};

const PLAIN = { ...WHEAT, id: 'coin-2', year: 1955, variety: '' };

function report(overrides: Partial<MyDataReport> = {}): MyDataReport {
  return {
    id: 'r1',
    coinId: 'coin-1',
    coin: WHEAT,
    category: 'mintage',
    suggestedValue: null,
    shownValue: null,
    sourceUrl: null,
    note: null,
    status: 'open',
    reply: null,
    createdAt: new Date('2026-12-01T12:00:00Z'),
    resolvedAt: null,
    ...overrides,
  };
}

describe('MyReportsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    replaceMock.mockClear();
    useMyDataReportsMock.mockReset();
    useMyDataReportsMock.mockReturnValue(queryResult({ data: [] }));
  });

  describe('auth gating', () => {
    it('does not render the page and redirects to /login when no token is present', async () => {
      render(<MyReportsPage />);

      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/login'));
      expect(screen.queryByTestId('my-reports-page')).not.toBeInTheDocument();
    });
  });

  describe('the page frame', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
    });

    it('has the My Submissions heading and the tabs, with Reports active', async () => {
      render(<MyReportsPage />);

      expect(await screen.findByTestId('my-reports-page')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('My Submissions');
      expect(screen.getByTestId('my-submissions-tab-reports')).toHaveAttribute('aria-current', 'page');
      expect(screen.getByTestId('my-submissions-tab-coins')).not.toHaveAttribute('aria-current');
    });

    it('asks for all of the user reports, not one coin', async () => {
      render(<MyReportsPage />);

      await screen.findByTestId('my-reports-page');
      expect(useMyDataReportsMock).toHaveBeenCalled();
      expect(useMyDataReportsMock.mock.calls[0][0]).toBeUndefined();
    });
  });

  describe('states', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
    });

    it('shows the loading skeleton', async () => {
      useMyDataReportsMock.mockReturnValue(queryResult({ isLoading: true }));

      render(<MyReportsPage />);

      expect(await screen.findByTestId('my-reports-loading')).toBeInTheDocument();
      expect(screen.queryByTestId('my-reports-list')).not.toBeInTheDocument();
      expect(screen.queryByTestId('my-reports-empty')).not.toBeInTheDocument();
    });

    it('shows the error text', async () => {
      useMyDataReportsMock.mockReturnValue(queryResult({ isError: true }));

      render(<MyReportsPage />);

      expect(await screen.findByTestId('my-reports-error')).toHaveTextContent(
        'Something went wrong loading your reports. Please try again.',
      );
      expect(screen.queryByTestId('my-reports-empty')).not.toBeInTheDocument();
    });

    it('shows the empty text', async () => {
      render(<MyReportsPage />);

      expect(await screen.findByTestId('my-reports-empty')).toHaveTextContent(
        "You haven't reported any data issues yet. You can report one from any coin's page.",
      );
      expect(screen.queryByTestId('my-reports-list')).not.toBeInTheDocument();
      expect(screen.queryByTestId('my-reports-error')).not.toBeInTheDocument();
    });
  });

  describe('the list', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
    });

    it('renders one item per report, in the order the API gives (newest first)', async () => {
      useMyDataReportsMock.mockReturnValue(
        queryResult({
          data: [
            report({ id: 'newest', category: 'year', createdAt: new Date('2026-12-09T00:00:00Z') }),
            report({ id: 'middle', category: 'mintage', createdAt: new Date('2026-12-05T00:00:00Z') }),
            report({ id: 'oldest', category: 'photo', createdAt: new Date('2026-12-01T00:00:00Z') }),
          ],
        }),
      );

      render(<MyReportsPage />);

      const list = await screen.findByTestId('my-reports-list');
      expect(list.tagName).toBe('UL');
      const items = within(list).getAllByTestId('my-reports-item');
      expect(items).toHaveLength(3);
      expect(items.map((item) => within(item).getByTestId('my-reports-item-line').textContent)).toEqual([
        expect.stringContaining('Year'),
        expect.stringContaining('Mintage'),
        expect.stringContaining('Wrong photo or wrong side'),
      ]);
    });

    it('links the coin name to its page and shows the eyebrow and title from getCoinName', async () => {
      useMyDataReportsMock.mockReturnValue(queryResult({ data: [report({ coinId: 'coin-1', coin: WHEAT })] }));

      render(<MyReportsPage />);

      const link = await screen.findByTestId('my-reports-item-link');
      expect(link).toHaveAttribute('href', '/catalog/coin-1');
      const name = getCoinName(WHEAT);
      expect(name.eyebrow).not.toBe('');
      expect(within(link).getByTestId('my-reports-item-eyebrow')).toHaveTextContent(name.eyebrow);
      expect(within(link).getByTestId('my-reports-item-title')).toHaveTextContent(name.title);
    });

    it('leaves the eyebrow out when the coin name has none, and links another coin to its own page', async () => {
      useMyDataReportsMock.mockReturnValue(queryResult({ data: [report({ coinId: 'coin-2', coin: PLAIN })] }));

      render(<MyReportsPage />);

      const link = await screen.findByTestId('my-reports-item-link');
      expect(getCoinName(PLAIN).eyebrow).toBe('');
      expect(link).toHaveAttribute('href', '/catalog/coin-2');
      expect(within(link).queryByTestId('my-reports-item-eyebrow')).not.toBeInTheDocument();
      expect(within(link).getByTestId('my-reports-item-title')).toHaveTextContent(getCoinName(PLAIN).title);
    });

    it('shows the status pill of each report', async () => {
      useMyDataReportsMock.mockReturnValue(
        queryResult({
          data: [
            report({ id: 'a', status: 'fixed', resolvedAt: new Date('2026-12-03T00:00:00Z') }),
            report({ id: 'b', status: 'open' }),
            report({ id: 'c', status: 'wont_fix', resolvedAt: new Date('2026-12-03T00:00:00Z') }),
            report({ id: 'd', status: 'duplicate', resolvedAt: new Date('2026-12-03T00:00:00Z') }),
          ],
        }),
      );

      render(<MyReportsPage />);

      await screen.findByTestId('my-reports-list');
      const pills = screen.getAllByTestId('report-status-pill');
      expect(pills.map((pill) => pill.getAttribute('data-status'))).toEqual(['fixed', 'open', 'wont_fix', 'duplicate']);
    });

    it('shows "{category} · {date}" when there is no suggested value', async () => {
      useMyDataReportsMock.mockReturnValue(
        queryResult({ data: [report({ category: 'photo_licence', createdAt: new Date('2026-12-01T12:00:00Z') })] }),
      );

      render(<MyReportsPage />);

      expect(await screen.findByTestId('my-reports-item-line')).toHaveTextContent(/^Photo licence or attribution · Dec 1, 2026$/);
    });

    it('shows "{category} · You suggested {value} · {date}" with the value in the page format, and the long specs label', async () => {
      useMyDataReportsMock.mockReturnValue(
        queryResult({
          data: [
            report({ id: 'a', category: 'mintage', suggestedValue: '484000', createdAt: new Date('2026-12-02T12:00:00Z') }),
            report({ id: 'b', category: 'specs', suggestedValue: '19.00 mm, 3.11 g', createdAt: new Date('2026-12-01T12:00:00Z') }),
          ],
        }),
      );

      render(<MyReportsPage />);

      const lines = (await screen.findAllByTestId('my-reports-item-line')).map((el) => el.textContent);
      expect(lines).toEqual([
        'Mintage · You suggested 484,000 · Dec 2, 2026',
        'Specs (diameter, weight, thickness, material) · You suggested 19.00 mm, 3.11 g · Dec 1, 2026',
      ]);
    });

    it('formats a date that arrives as an ISO string, as it does from the API', async () => {
      useMyDataReportsMock.mockReturnValue(
        queryResult({ data: [report({ createdAt: '2026-12-01T12:00:00.000Z' as unknown as Date })] }),
      );

      render(<MyReportsPage />);

      expect(await screen.findByTestId('my-reports-item-line')).toHaveTextContent('Dec 1, 2026');
    });

    it('shows the editor reply with its prefix, as plain text with line breaks, only when there is one', async () => {
      useMyDataReportsMock.mockReturnValue(
        queryResult({
          data: [
            report({ id: 'a', status: 'fixed', resolvedAt: new Date('2026-12-03T00:00:00Z'), reply: 'Fixed.\n<b>Thanks</b>' }),
            report({ id: 'b' }),
          ],
        }),
      );

      render(<MyReportsPage />);

      const [withReply, withoutReply] = await screen.findAllByTestId('my-reports-item');
      const reply = within(withReply).getByTestId('my-reports-item-reply');
      expect(reply).toHaveTextContent(/^Editor:/);
      expect(reply.textContent).toContain('Fixed.');
      expect(reply.textContent).toContain('<b>Thanks</b>');
      expect(reply.querySelector('b')).toBeNull();
      expect(reply.className).toContain('whitespace-pre-line');
      expect(reply.className).toContain('[overflow-wrap:anywhere]');
      expect(reply.className).toContain('border-l');
      expect(within(withoutReply).queryByTestId('my-reports-item-reply')).not.toBeInTheDocument();
    });
  });
});
