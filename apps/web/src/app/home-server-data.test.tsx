/**
 * Tests for: the landing page's server step (app/page.tsx with lib/server-home.ts).
 * Covers: the three counts are read on the server through serverApiGet (tagged data cache) with the same queries
 * the browser would send, a failed count is left undefined (never throws), and a count that arrived is handed to
 * the client query as initial data, so the browser doesn't request it.
 * run_20270101_192626: the Lincoln Wheat Cents checklist is also read on the server for the sample's photos.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import { createQueryClient } from '@/lib/query-client';
import { LIST_REVALIDATE_SECONDS } from '@/lib/server-api';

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

const PHOTO = 'https://img.example/1909.jpg';
const DETAIL = {
  id: 'c1',
  name: 'Lincoln Wheat Cents',
  description: null,
  source: 'seed-template',
  templateVersion: 'v2',
  coins: [
    {
      id: 'usc-1',
      position: 0,
      coin: { id: 'coin-1', year: 1909, mintMark: '', variety: '', ...NO_COIN_PHOTOS, obverseImageUrl: PHOTO },
    },
  ],
};
const EXPECTED_PHOTOS = { 'sample-1909': { ...NO_COIN_PHOTOS, obverseImageUrl: PHOTO } };

function answer(path: string) {
  if (path.startsWith('/catalog')) return CATALOG;
  if (path === '/sets/canonical/c1') return DETAIL;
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
      samplePhotos: EXPECTED_PHOTOS,
    });
    expect(serverApiGetMock.mock.calls.map(([path]) => path).sort()).toEqual([
      '/catalog?page=1&limit=1',
      '/sets/canonical',
      '/sets/canonical/c1',
      '/sets/public?page=1&limit=1',
    ]);
    expect(serverApiGetMock).toHaveBeenCalledWith('/sets/canonical/c1', { revalidate: LIST_REVALIDATE_SECONDS });
  });

  it('gives no photos, and does not throw, when the checklist read fails', async () => {
    serverApiGetMock.mockImplementation(async (path: string) => {
      if (path === '/sets/canonical/c1') throw new Error('timeout');
      return answer(path);
    });

    const data = await loadHomeInitialData();

    expect(data.samplePhotos).toBeUndefined();
    expect(data.canonicalSets).toEqual(CHECKLISTS);
    expect(data.catalog).toEqual(CATALOG);
  });

  it.each([
    ['the list fails', () => Promise.reject(new Error('timeout'))],
    ['there is no such checklist', () => Promise.resolve([CHECKLISTS[1]])],
  ])('reads no checklist and gives no photos when %s', async (_label, list) => {
    serverApiGetMock.mockImplementation(async (path: string) => (path === '/sets/canonical' ? list() : answer(path)));

    const data = await loadHomeInitialData();

    expect(data.samplePhotos).toBeUndefined();
    expect(serverApiGetMock.mock.calls.map(([path]) => path)).not.toContain('/sets/canonical/c1');
    expect(serverApiGetMock.mock.calls).toHaveLength(3);
  });

  it('leaves out a count whose request failed, without throwing', async () => {
    serverApiGetMock.mockImplementation(async (path: string) => {
      if (path.startsWith('/sets/public')) throw new Error('timeout');
      return answer(path);
    });
    await expect(loadHomeInitialData()).resolves.toEqual({
      catalog: CATALOG,
      canonicalSets: CHECKLISTS,
      publicSets: undefined,
      samplePhotos: EXPECTED_PHOTOS,
    });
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

  it('shows the checklist photo on the matching sample coin, with no browser request', async () => {
    serverApiGetMock.mockImplementation(async (path: string) => answer(path));
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    render(<QueryClientProvider client={createQueryClient()}>{await Home()}</QueryClientProvider>);

    const cards = screen.getAllByTestId('coin-card');
    const card = cards.find((el) => el.getAttribute('data-coin-id') === 'sample-1909');
    if (!card) throw new Error('no 1909 card');
    expect(within(card).getByTestId('placeholder-coin-image')).toHaveAttribute('src', PHOTO);
    expect(screen.getAllByTestId('placeholder-coin-image')).toHaveLength(1);
    expect(screen.getByTestId('gap-demo-photo-note')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('keeps the drawn coins and shows no examples line when the checklist read fails', async () => {
    serverApiGetMock.mockImplementation(async (path: string) => {
      if (path === '/sets/canonical/c1') throw new Error('timeout');
      return answer(path);
    });

    render(<QueryClientProvider client={createQueryClient()}>{await Home()}</QueryClientProvider>);

    expect(screen.getAllByTestId('coin-card')).toHaveLength(24);
    expect(screen.queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gap-demo-photo-note')).not.toBeInTheDocument();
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
