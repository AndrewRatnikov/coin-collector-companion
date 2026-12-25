/**
 * Tests for: SiteNav's Log out clearing the remembered import source
 * Contract source: runs/run_20261225_123215/plan.md § Approach §4 (site-nav.tsx) and § Interface Contract
 * Covers criteria: #5
 *
 * CONTRACT_GAP: none.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SiteNav } from '@/components/layout/site-nav';
import { getCurrentUser, logout } from '@/lib/auth-api';
import { clearStoredToken, setStoredToken } from '@/lib/auth-token';
import { readImportSource, saveImportSource } from '@/lib/import-source';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/dashboard',
}));

vi.mock('@/lib/auth-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth-api')>()),
  getCurrentUser: vi.fn(),
  logout: vi.fn(),
}));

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

describe('SiteNav Log out', () => {
  it.each([
    ['user-1', 'user-2'],
    ['user-2', 'user-1'],
  ])('clears the remembered source of %s only', async (signedIn, other) => {
    const user = userEvent.setup();
    const payload = btoa(JSON.stringify({ sub: signedIn })).replace(/=+$/, '');
    setStoredToken(`h.${payload}.s`);
    saveImportSource('user-1', 'colnect');
    saveImportSource('user-2', 'colnect');
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SiteNav />
      </QueryClientProvider>,
    );

    await user.click(await screen.findByTestId('site-nav-account-trigger'));
    await user.click(screen.getByTestId('site-nav-logout'));

    await waitFor(() => {
      expect(readImportSource(signedIn)).toBe('spreadsheet');
    });
    expect(readImportSource(other)).toBe('colnect');
  });
});
