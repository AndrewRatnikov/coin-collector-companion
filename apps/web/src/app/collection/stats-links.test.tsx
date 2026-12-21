/**
 * Tests for: CollectionPage, the stats link and the link parameters (country, yearFrom, yearTo)
 * Contract source: runs/run_20261219_180632/plan.md § Interface Contract → Page: /collection (MODIFY)
 * Covers criteria: #14, #21b (from prd.md)
 *
 * The collection hooks are mocked as in page.test.tsx. The URL is set with history.replaceState before render.
 *
 * run_20261221_212338: the page now mounts CollectionMelt, which owns a query, so `use-collection-melt` is mocked
 * (no data), as these pages render without a QueryClientProvider. Nothing else changes.
 *
 * CONTRACT_GAPS: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { NO_COIN_PHOTOS, type CatalogCoin, type OwnershipItem } from '@coin-collector/shared';
import CollectionPage from '@/app/collection/page';
import { useCollection, useSetOwnership } from '@/lib/hooks/use-collection';
import { setStoredToken } from '@/lib/auth-token';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/lib/hooks/use-collection', () => ({
  useCollection: vi.fn(),
  useSetOwnership: vi.fn(),
}));

vi.mock('@/lib/hooks/use-collection-melt', () => ({
  useCollectionMelt: vi.fn(() => ({ data: undefined })),
}));

const useCollectionMock = vi.mocked(useCollection);
const useSetOwnershipMock = vi.mocked(useSetOwnership);

function queryResult(overrides: Record<string, unknown> = {}) {
  return { data: undefined, isLoading: false, isError: false, ...overrides } as never;
}

const BASE: CatalogCoin = {
  id: 'base',
  country: 'USA',
  denomination: '1 Cent',
  year: 1909,
  mintMark: '',
  variety: '',
  name: 'Lincoln Wheat Cent',
  ...NO_COIN_PHOTOS,
  diameterMm: null,
  weightG: null,
  thicknessMm: null,
  material: 'Bronze',
  mintage: null,
  isKeyDate: false,
  status: 'approved',
  submittedAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const CENT: CatalogCoin = { ...BASE, id: 'cent-1909' };
const CENT_1944: CatalogCoin = { ...BASE, id: 'cent-1944', year: 1944 };
const DONETSK: CatalogCoin = {
  ...BASE,
  id: 'donetsk',
  country: 'Ukraine',
  denomination: '10 Hryvnias',
  year: 2025,
  variety: 'We Are Strong. We Are Together: Donetsk Oblast',
  name: 'Ukraine Commemorative 10 Hryvnias',
};

function own(coin: CatalogCoin, extra: Partial<OwnershipItem> = {}): OwnershipItem {
  return { coinId: coin.id, coin, ownedAt: new Date('2026-01-02T00:00:00.000Z'), grade: null, ...extra };
}

const ITEMS = [own(CENT), own(CENT_1944), own(DONETSK)];

/** The countries that still have a group on the page, in page order. */
function shownCountries(): string[] {
  const groups = screen.queryAllByTestId('collection-country').map((el) => el.textContent ?? '');
  return ['Ukraine', 'USA'].filter((name) => groups.some((text) => text.includes(name)));
}

function chip(country: string): HTMLElement {
  const found = screen
    .getAllByTestId('collection-country-chip')
    .find((el) => el.getAttribute('data-country') === country);
  if (!found) throw new Error(`No chip for ${country}`);
  return found;
}

async function renderPage() {
  setStoredToken('tok-abc');
  const utils = render(<CollectionPage />);
  await screen.findByTestId('collection-page');
  return utils;
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, '', '/collection');
  useCollectionMock.mockReset();
  useCollectionMock.mockReturnValue(queryResult({ data: ITEMS }));
  useSetOwnershipMock.mockReset();
  useSetOwnershipMock.mockImplementation(() => ({ mutate: vi.fn() }) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState({}, '', '/');
});

describe('Collection: the stats link (criterion 21b)', () => {
  it('links to /dashboard/stats once the collection has loaded with coins', async () => {
    await renderPage();
    const link = screen.getByTestId('collection-stats-link');
    expect(link).toHaveAttribute('href', '/dashboard/stats');
    expect(link).toHaveTextContent('See your stats');
  });

  it('sits after the subtitle when there is no totals line', async () => {
    await renderPage();
    expect(screen.queryByTestId('collection-totals')).not.toBeInTheDocument();
    const subtitle = screen.getByTestId('collection-subtitle');
    const link = screen.getByTestId('collection-stats-link');
    expect(subtitle.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('sits after the totals line when there is one', async () => {
    useCollectionMock.mockReturnValue(
      queryResult({ data: [own(CENT, { quantity: 3 }), own(DONETSK)] }),
    );
    await renderPage();
    const totals = screen.getByTestId('collection-totals');
    const link = screen.getByTestId('collection-stats-link');
    expect(totals.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('is not shown while loading', async () => {
    useCollectionMock.mockReturnValue(queryResult({ isLoading: true }));
    await renderPage();
    expect(screen.queryByTestId('collection-stats-link')).not.toBeInTheDocument();
  });

  it('is not shown after a failed load', async () => {
    useCollectionMock.mockReturnValue(queryResult({ isError: true }));
    await renderPage();
    expect(screen.queryByTestId('collection-stats-link')).not.toBeInTheDocument();
  });

  it('is not shown for an empty collection', async () => {
    useCollectionMock.mockReturnValue(queryResult({ data: [] }));
    await renderPage();
    expect(screen.queryByTestId('collection-stats-link')).not.toBeInTheDocument();
  });
});

describe('Collection: country from the link (criterion 14)', () => {
  it('opens filtered to a country that exists, shown in the filter bar', async () => {
    window.history.replaceState({}, '', '/collection?country=USA');
    await renderPage();

    expect(chip('USA')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('Ukraine')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('collection-filter-clear')).toBeInTheDocument();
    expect(shownCountries()).toEqual(['USA']);
  });

  it('opens on another country for another parameter', async () => {
    window.history.replaceState({}, '', '/collection?country=Ukraine');
    await renderPage();

    expect(chip('Ukraine')).toHaveAttribute('aria-pressed', 'true');
    expect(shownCountries()).toEqual(['Ukraine']);
  });

  it('ignores a country that is not in the collection', async () => {
    window.history.replaceState({}, '', '/collection?country=Canada');
    await renderPage();

    expect(screen.getByTestId('collection-country-chip-all')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('collection-filter-clear')).not.toBeInTheDocument();
    expect(shownCountries()).toEqual(['Ukraine', 'USA']);
  });

  it('ignores a country in the wrong case', async () => {
    window.history.replaceState({}, '', '/collection?country=usa');
    await renderPage();

    expect(screen.getByTestId('collection-country-chip-all')).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('Collection: years from the link (criterion 14)', () => {
  it('fills in the years, filters, and opens the Years row', async () => {
    window.history.replaceState({}, '', '/collection?yearFrom=1940&yearTo=1949');
    await renderPage();

    expect(screen.getByTestId('collection-year-from')).toHaveValue('1940');
    expect(screen.getByTestId('collection-year-to')).toHaveValue('1949');
    expect(screen.getByTestId('collection-years-toggle')).toHaveAttribute('aria-expanded', 'true');
    expect(shownCountries()).toEqual(['USA']);
    expect(screen.queryByTestId('collection-no-results')).not.toBeInTheDocument();
  });

  it('shows the no-results panel when no coin is in the linked years', async () => {
    window.history.replaceState({}, '', '/collection?yearFrom=3000&yearTo=3999');
    await renderPage();

    expect(screen.getByTestId('collection-no-results')).toBeInTheDocument();
    expect(shownCountries()).toEqual([]);
  });

  it('applies "Before" links with only yearTo', async () => {
    window.history.replaceState({}, '', '/collection?yearTo=1930');
    await renderPage();

    expect(screen.getByTestId('collection-year-from')).toHaveValue('');
    expect(screen.getByTestId('collection-year-to')).toHaveValue('1930');
    expect(shownCountries()).toEqual(['USA']);
  });

  it('keeps the Years row closed when no year came from the link', async () => {
    window.history.replaceState({}, '', '/collection?country=USA');
    await renderPage();

    expect(screen.getByTestId('collection-years-toggle')).toHaveAttribute('aria-expanded', 'false');
  });

  it('judges each parameter on its own', async () => {
    window.history.replaceState({}, '', '/collection?country=USA&yearFrom=19a0&yearTo=1944');
    await renderPage();

    expect(chip('USA')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('collection-year-from')).toHaveValue('');
    expect(screen.getByTestId('collection-year-to')).toHaveValue('1944');
    expect(shownCountries()).toEqual(['USA']);
  });

  it('ignores three-digit years', async () => {
    window.history.replaceState({}, '', '/collection?yearFrom=194&yearTo=1949');
    await renderPage();

    expect(screen.getByTestId('collection-year-from')).toHaveValue('');
    expect(screen.getByTestId('collection-year-to')).toHaveValue('1949');
  });
});

describe('Collection: reading the parameters once', () => {
  it('waits for the data before applying the country', async () => {
    window.history.replaceState({}, '', '/collection?country=USA');
    useCollectionMock.mockReturnValue(queryResult({ isLoading: true }));
    const { rerender } = await renderPage();

    useCollectionMock.mockReturnValue(queryResult({ data: ITEMS }));
    rerender(<CollectionPage />);

    expect(chip('USA')).toHaveAttribute('aria-pressed', 'true');
  });

  it('does not apply them again after Clear, even when new data arrives', async () => {
    window.history.replaceState({}, '', '/collection?country=USA');
    const { rerender } = await renderPage();

    fireEvent.click(screen.getByTestId('collection-filter-clear'));
    useCollectionMock.mockReturnValue(queryResult({ data: [...ITEMS] }));
    rerender(<CollectionPage />);

    expect(screen.getByTestId('collection-country-chip-all')).toHaveAttribute('aria-pressed', 'true');
    expect(shownCountries()).toEqual(['Ukraine', 'USA']);
  });
});

describe('Collection: stripping the parameters from the URL', () => {
  it('leaves the URL alone until a filter changes', async () => {
    window.history.replaceState({}, '', '/collection?country=USA&yearFrom=1940');
    await renderPage();

    expect(window.location.search).toBe('?country=USA&yearFrom=1940');
  });

  it('removes the three parameters on the first filter change, without navigating', async () => {
    window.history.replaceState({}, '', '/collection?country=USA&yearFrom=1940&yearTo=1949');
    const pushSpy = vi.spyOn(window.history, 'pushState');
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    await renderPage();

    fireEvent.change(screen.getByTestId('collection-search'), { target: { value: 'cent' } });

    expect(window.location.search).toBe('');
    expect(window.location.pathname).toBe('/collection');
    expect(replaceSpy).toHaveBeenCalled();
    expect(pushSpy).not.toHaveBeenCalled();
  });

  it('keeps parameters that are not filters', async () => {
    window.history.replaceState({}, '', '/collection?country=USA&other=1');
    await renderPage();

    fireEvent.click(chip('Ukraine'));

    expect(window.location.search).toBe('?other=1');
  });

  it('removes them when Clear is pressed', async () => {
    window.history.replaceState({}, '', '/collection?country=USA');
    await renderPage();

    fireEvent.click(screen.getByTestId('collection-filter-clear'));

    expect(window.location.search).toBe('');
  });

  it('does not put hand-set filters in the URL', async () => {
    await renderPage();

    fireEvent.click(chip('USA'));

    expect(window.location.search).toBe('');
  });
});
