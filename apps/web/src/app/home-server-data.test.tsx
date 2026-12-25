/**
 * Tests for: the landing page's server step (app/page.tsx with lib/server-home.ts).
 * Covers: the three counts are read on the server through serverApiGet (tagged data cache) with the same queries
 * the browser would send, a failed count is left undefined (never throws), and a count that arrived is handed to
 * the client query as initial data, so the browser doesn't request it.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '@/lib/query-client';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

const serverApiGetMock = vi.fn();
vi.mock('@/lib/server-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server-api')>()),
  serverApiGet: (...args: unknown[]) => serverApiGetMock(...args),
}));

const getCatalogMock = vi.fn();
const getCanonicalSetsMock = vi.fn();
const getPublicSetsMock = vi.fn();
vi.mock('@/lib/catalog-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/catalog-api')>()),
  getCatalog: (...args: unknown[]) => getCatalogMock(...args),
}));
vi.mock('@/lib/canonical-sets-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/canonical-sets-api')>()),
  getCanonicalSets: (...args: unknown[]) => getCanonicalSetsMock(...args),
}));
vi.mock('@/lib/public-sets-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/public-sets-api')>()),
  getPublicSets: (...args: unknown[]) => getPublicSetsMock(...args),
}));

import Home from '@/app/page';
import { loadHomeInitialData } from '@/lib/server-home';

const CATALOG = { items: [], page: 1, limit: 1, total: 1734 };
const CHECKLISTS = [
  { id: 'c1', name: 'Lincoln Wheat Cents', description: null, source: 'seed-template', templateVersion: 'v1', coinCount: 142 },
  { id: 'c2', name: 'Morgan Dollars', description: null, source: 'seed-template', templateVersion: 'v1', coinCount: 96 },
];
const PUBLIC_SETS = { items: [], page: 1, limit: 1, total: 57, counts: { all: 57, checklist: 20, collector: 7, blank: 30 } };

function answer(path: string) {
  if (path.startsWith('/catalog')) return CATALOG;
  if (path === '/sets/canonical') return CHECKLISTS;
  if (path.startsWith('/sets/public')) return PUBLIC_SETS;
  throw new Error(`unexpected ${path}`);
}

beforeEach(() => {
  serverApiGetMock.mockReset();
  getCatalogMock.mockReset();
  getCanonicalSetsMock.mockReset();
  getPublicSetsMock.mockReset();
  localStorage.clear();
});

describe('loadHomeInitialData', () => {
  it('reads the three counts through the server data cache with the browser’s queries', async () => {
    serverApiGetMock.mockImplementation(async (path: string) => answer(path));
    await expect(loadHomeInitialData()).resolves.toEqual({
      catalog: CATALOG,
      canonicalSets: CHECKLISTS,
      publicSets: PUBLIC_SETS,
    });
    expect(serverApiGetMock.mock.calls.map(([path]) => path).sort()).toEqual([
      '/catalog?page=1&limit=1',
      '/sets/canonical',
      '/sets/public?page=1&limit=1',
    ]);
  });

  it('leaves out a count whose request failed, without throwing', async () => {
    serverApiGetMock.mockImplementation(async (path: string) => {
      if (path.startsWith('/sets/public')) throw new Error('timeout');
      return answer(path);
    });
    await expect(loadHomeInitialData()).resolves.toEqual({ catalog: CATALOG, canonicalSets: CHECKLISTS, publicSets: undefined });
  });
});

describe('Home', () => {
  it('renders the counts from the server and sends no browser request for them', async () => {
    serverApiGetMock.mockImplementation(async (path: string) => answer(path));
    render(<QueryClientProvider client={createQueryClient()}>{await Home()}</QueryClientProvider>);

    const counts = screen.getAllByTestId('landing-way-count').map((el) => el.textContent);
    expect(counts.join(' ')).toMatch(/1734 coins/);
    expect(counts.join(' ')).toMatch(/2 checklists/);
    expect(counts.join(' ')).toMatch(/57 sets/);
    expect(within(screen.getByTestId('landing-ways-in')).queryByTestId('landing-way-count-loading')).toBeNull();
    expect(getCatalogMock).not.toHaveBeenCalled();
    expect(getCanonicalSetsMock).not.toHaveBeenCalled();
    expect(getPublicSetsMock).not.toHaveBeenCalled();
  });

  it('fetches only the missing count in the browser when its server request failed', async () => {
    serverApiGetMock.mockImplementation(async (path: string) => {
      if (path.startsWith('/sets/public')) throw new Error('timeout');
      return answer(path);
    });
    getPublicSetsMock.mockResolvedValue(PUBLIC_SETS);
    render(<QueryClientProvider client={createQueryClient()}>{await Home()}</QueryClientProvider>);

    await screen.findAllByTestId('landing-way-count');
    expect(getPublicSetsMock).toHaveBeenCalledTimes(1);
    expect(getCatalogMock).not.toHaveBeenCalled();
    expect(getCanonicalSetsMock).not.toHaveBeenCalled();
  });
});
