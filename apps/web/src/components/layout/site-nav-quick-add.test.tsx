/**
 * Tests for: SiteNav's Quick add entry points and sign-out clearing of recent sets
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract → QuickAddEntry, SiteNav
 * Covers criteria: #3, #5, #15
 *
 * CONTRACT_GAP: none.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SiteNav } from '@/components/layout/site-nav';
import { getCurrentUser, logout } from '@/lib/auth-api';
import { clearStoredToken, setStoredToken } from '@/lib/auth-token';
import { readRecentSets, recordRecentSet } from '@/lib/quick-add-recent-sets';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/dashboard',
}));

vi.mock('@/lib/auth-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth-api')>()),
  getCurrentUser: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('@/lib/quick-add-api', () => ({
  searchQuickAdd: vi.fn(),
  getQuickAddTypes: vi.fn(() => Promise.resolve({ recent: [], types: [] })),
  getQuickAddTypeCoins: vi.fn(),
  addCopies: vi.fn(),
  undoAddition: vi.fn(),
}));

vi.mock('@/lib/user-sets-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user-sets-api')>()),
  getUserSets: vi.fn(() => Promise.resolve([])),
}));

function signIn() {
  const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
}

function renderNav() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SiteNav />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.mocked(getCurrentUser).mockReset();
  vi.mocked(getCurrentUser).mockResolvedValue({
    id: 'user-1',
    email: 'collector@example.com',
    createdAt: '2026-01-01T00:00:00.000Z',
    role: 'user',
    hasPassword: true,
    providers: [],
  });
  vi.mocked(logout).mockReset();
  vi.mocked(logout).mockImplementation(() => {
    clearStoredToken();
    return Promise.resolve();
  });
});

describe('Quick add in SiteNav', () => {
  it('has no entry point when signed out', () => {
    renderNav();

    expect(screen.queryByTestId('quick-add-fab')).not.toBeInTheDocument();
    expect(screen.queryByTestId('quick-add-button')).not.toBeInTheDocument();
  });

  it('has a "+" and a "Quick add" button when signed in, outside the link bars', async () => {
    signIn();
    renderNav();

    const fab = await screen.findByTestId('quick-add-fab');
    expect(fab).toHaveAccessibleName('Quick add');
    expect(screen.getByTestId('quick-add-button')).toHaveTextContent('Quick add');
    expect(within(screen.getByTestId('site-nav-main')).queryByTestId('quick-add-button')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('site-nav-tabbar')).queryByTestId('quick-add-fab')).not.toBeInTheDocument();
    expect(screen.queryByTestId('quick-add-sheet')).not.toBeInTheDocument();
  });

  it.each(['quick-add-fab', 'quick-add-button'])('opens the sheet from %s and closes it again', async (testId) => {
    const user = userEvent.setup();
    signIn();
    renderNav();

    await user.click(await screen.findByTestId(testId));
    expect(screen.getByTestId('quick-add-sheet')).toBeInTheDocument();
    await user.click(screen.getByTestId('sheet-close'));

    expect(screen.queryByTestId('quick-add-sheet')).not.toBeInTheDocument();
  });

  it('clears only this account’s recent sets on sign-out', async () => {
    const user = userEvent.setup();
    signIn();
    recordRecentSet('user-1', 'set-a');
    recordRecentSet('user-2', 'set-b');
    renderNav();
    await screen.findByTestId('quick-add-fab');

    await user.click(screen.getByTestId('site-nav-account-trigger'));
    await user.click(screen.getByTestId('site-nav-logout'));

    await waitFor(() => {
      expect(screen.queryByTestId('quick-add-fab')).not.toBeInTheDocument();
    });
    expect(readRecentSets('user-1')).toEqual([]);
    expect(readRecentSets('user-2')).toEqual(['set-b']);
  });
});
