/**
 * Tests for: CatalogPageView search box and results, signed out and signed in, in English and Spanish
 * Contract source: runs/run_20270101_162136/plan.md § Interface Contract → Page: CatalogPageView; i18n keys
 * Covers criteria: #12, #13, #15, #16
 *
 * CONTRACT_GAP: none.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import { CatalogPageView } from '@/components/catalog/catalog-page-view';
import { useCatalog, useCatalogFacets } from '@/lib/hooks/use-catalog';
import { clearStoredToken, setStoredToken } from '@/lib/auth-token';
import { I18nProvider } from '@/lib/i18n/i18n-context';

let searchParamsValue = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => searchParamsValue,
}));

vi.mock('@/lib/hooks/use-catalog', () => ({
  useCatalog: vi.fn(),
  useCatalogFacets: vi.fn(),
}));

vi.mock('@/components/catalog/submit-coin-form', () => ({ default: () => null }));
vi.mock('@/components/catalog/submission-confirmation', () => ({ default: () => null }));

const useCatalogMock = vi.mocked(useCatalog);
const useCatalogFacetsMock = vi.mocked(useCatalogFacets);

function makeCoin(id: string, overrides: Record<string, unknown>) {
  return {
    id,
    country: 'USA',
    denomination: 'Cent',
    year: 1909,
    mintMark: '',
    variety: '',
    name: 'Lincoln Wheat Cent',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved' as const,
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

const COINS = [
  makeCoin('c1', { mintMark: 'S', variety: 'VDB', owned: true, inSetsCount: 2 }),
  makeCoin('c2', {
    country: 'Ukraine',
    denomination: '10 Hryvnias',
    name: '10 Hryvnias',
    year: 2021,
    owned: false,
    inSetsCount: 0,
  }),
];

const titles = () => screen.getAllByTestId('catalog-item-link').map((link) => link.textContent);
const countries = () => screen.getAllByTestId('catalog-item-country').map((cell) => cell.textContent);

describe('catalog search and results', () => {
  beforeEach(() => {
    localStorage.clear();
    searchParamsValue = new URLSearchParams();
    useCatalogMock.mockReset();
    useCatalogFacetsMock.mockReset();
    useCatalogMock.mockReturnValue({
      data: { items: COINS, page: 1, limit: 20, total: COINS.length },
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useCatalog>);
    useCatalogFacetsMock.mockReturnValue({
      data: { countries: ['Ukraine', 'USA'], denominations: ['Cent'] },
    } as unknown as ReturnType<typeof useCatalogFacets>);
  });

  afterEach(() => {
    clearStoredToken();
    localStorage.clear();
  });

  it('says what can be typed, in the placeholder and the accessible label', () => {
    render(<CatalogPageView />);

    const search = screen.getByTestId('catalog-search');
    expect(search).toHaveAttribute('placeholder', 'Search by year, mint mark or name, e.g. 1909-S VDB');
    expect(search).toHaveAttribute('aria-label', 'Search by year, mint mark or name');
  });

  it('says it in Spanish, with a Spanish column header and the stored country names', () => {
    render(
      <I18nProvider initialLocale="es">
        <CatalogPageView />
      </I18nProvider>,
    );

    const search = screen.getByTestId('catalog-search');
    expect(search).toHaveAttribute('placeholder', 'Buscar por año, marca de ceca o nombre, p. ej. 1909-S VDB');
    expect(search).toHaveAttribute('aria-label', 'Buscar por año, marca de ceca o nombre');
    expect(screen.getByTestId('catalog-col-country').textContent).toBe('País');
    expect(countries()).toEqual(['USA', 'Ukraine']);
  });

  it('sends the typed text as `name`, so an old link keeps working', () => {
    searchParamsValue = new URLSearchParams('name=1909-S%20VDB');
    render(<CatalogPageView />);

    expect(screen.getByTestId('catalog-search')).toHaveValue('1909-S VDB');
    expect(useCatalogMock.mock.calls[0][0]).toMatchObject({ name: '1909-S VDB' });
  });

  it('signed out: full titles and countries, and no ownership badges', () => {
    render(<CatalogPageView />);

    expect(titles()).toEqual(['1909-S VDB Lincoln Wheat Cent', '10 Hryvnias, 2021']);
    expect(countries()).toEqual(['USA', 'Ukraine']);
    expect(screen.getByTestId('catalog-col-country').textContent).toBe('Country');
    expect(screen.queryByTestId('catalog-item-ownership')).not.toBeInTheDocument();
  });

  it('signed in: the same titles and countries, with the badges on the owned row only', async () => {
    setStoredToken('tok-abc');
    render(<CatalogPageView />);

    await screen.findByTestId('catalog-item-ownership');

    expect(titles()).toEqual(['1909-S VDB Lincoln Wheat Cent', '10 Hryvnias, 2021']);
    expect(countries()).toEqual(['USA', 'Ukraine']);
    const rows = screen.getAllByTestId('catalog-item');
    expect(within(rows[0]).getByTestId('catalog-item-ownership')).toHaveTextContent('In 2 sets');
    expect(within(rows[1]).queryByTestId('catalog-item-ownership')).not.toBeInTheDocument();
  });
});
