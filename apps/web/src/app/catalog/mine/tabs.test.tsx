/**
 * Tests for: MySubmissionsTabs and the Coins page tabs
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Web: My submissions › Reports and § Interface Contract →
 *                  Component: MySubmissionsTabs, Page: My submissions (MODIFY)
 * Covers criteria: #16 (from prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * The tabs take the active tab as a prop (no usePathname), so no navigation mock beyond the router the page already
 * needs. useMySubmissions is mocked like in page.test.tsx; the existing page tests stay untouched and green.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MySubmissionsTabs } from '@/components/layout/my-submissions-tabs';
import MySubmissionsPage from '@/app/catalog/mine/page';
import { setStoredToken } from '@/lib/auth-token';
import { useMySubmissions } from '@/lib/hooks/use-catalog';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/lib/hooks/use-catalog', () => ({
  useMySubmissions: vi.fn(),
}));

const useMySubmissionsMock = vi.mocked(useMySubmissions);

const COIN = {
  id: 'coin-pending-1',
  country: 'USA',
  denomination: '1 Cent',
  year: 1943,
  mintMark: 'D',
  variety: 'Steel',
  name: 'Lincoln Wheat Cent',
  isKeyDate: false,
  status: 'pending',
};

describe('MySubmissionsTabs', () => {
  it('has a Coins tab to /catalog/mine and a Reports tab to /catalog/mine/reports', () => {
    render(<MySubmissionsTabs active="coins" />);

    expect(screen.getByTestId('my-submissions-tabs')).toBeInTheDocument();
    expect(screen.getByTestId('my-submissions-tab-coins')).toHaveAttribute('href', '/catalog/mine');
    expect(screen.getByTestId('my-submissions-tab-coins')).toHaveTextContent('Coins');
    expect(screen.getByTestId('my-submissions-tab-reports')).toHaveAttribute('href', '/catalog/mine/reports');
    expect(screen.getByTestId('my-submissions-tab-reports')).toHaveTextContent('Reports');
  });

  it('marks only the active tab with aria-current="page", for each value of active', () => {
    const { rerender } = render(<MySubmissionsTabs active="coins" />);
    expect(screen.getByTestId('my-submissions-tab-coins')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('my-submissions-tab-reports')).not.toHaveAttribute('aria-current');

    rerender(<MySubmissionsTabs active="reports" />);
    expect(screen.getByTestId('my-submissions-tab-reports')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('my-submissions-tab-coins')).not.toHaveAttribute('aria-current');
  });
});

describe('MySubmissionsPage tabs', () => {
  beforeEach(() => {
    localStorage.clear();
    setStoredToken('tok-abc');
    useMySubmissionsMock.mockReset();
  });

  it('shows the tabs under the heading, with Coins active, and keeps the heading', async () => {
    useMySubmissionsMock.mockReturnValue({
      data: { items: [COIN], page: 1, limit: 20, total: 1 },
      isLoading: false,
      isError: false,
    } as never);

    render(<MySubmissionsPage />);

    const tabs = await screen.findByTestId('my-submissions-tabs');
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('My Submissions');
    expect(heading.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('my-submissions-tab-coins')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('my-submissions-tab-reports')).not.toHaveAttribute('aria-current');
  });

  it('leaves the Coins list as it was', async () => {
    useMySubmissionsMock.mockReturnValue({
      data: { items: [COIN], page: 1, limit: 20, total: 1 },
      isLoading: false,
      isError: false,
    } as never);

    render(<MySubmissionsPage />);

    await waitFor(() => expect(screen.getByTestId('my-submissions-list')).toBeInTheDocument());
    expect(screen.getAllByTestId('my-submissions-item')).toHaveLength(1);
    expect(screen.getByTestId('my-submissions-page')).toBeInTheDocument();
  });

  it('shows the tabs on the empty state too', async () => {
    useMySubmissionsMock.mockReturnValue({
      data: { items: [], page: 1, limit: 20, total: 0 },
      isLoading: false,
      isError: false,
    } as never);

    render(<MySubmissionsPage />);

    expect(await screen.findByTestId('my-submissions-tabs')).toBeInTheDocument();
    expect(screen.getByTestId('my-submissions-empty')).toBeInTheDocument();
  });
});
