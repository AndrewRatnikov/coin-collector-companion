/**
 * Tests for: CatalogResultsList, CatalogPagination
 * Contract source: runs/run_20261011_105146/plan.md § Interface Contract → Component: CatalogResultsList and CatalogPagination
 *                   runs/run_20261019_221037/plan.md § Interface Contract → Component: CatalogResultsList (web, MODIFY)
 *                   runs/run_20261203_215929/plan.md § Interface Contract → Catalog results row (changed), List rows
 * Covers criteria: #13, #14, #15 (from run_20261011_105146's prd.md),
 *                  #7, #8, #9, #10 (from run_20261019_221037's prd.md),
 *                  #16 (from run_20261203_215929's prd.md)
 *
 * run_20261203_215929: the row's own numeral disc and raw <img> (catalog-item-numeral, catalog-item-image) are gone.
 * The row now holds one shared PlaceholderCoin at 40 showing the coin's shown side. Their two tests are replaced.
 *
 * run_20270101_162136 (criteria #13, #15): titles are full, and a Country column takes the place of the
 * Year column. The default fixture's name is its denomination, so its title is "25 Kopiyok, 1992".
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS, type CatalogListItem } from '@coin-collector/shared';
import CatalogResultsList, { CatalogPagination } from '@/components/catalog/catalog-results-list';

function makeCoin(overrides: Partial<CatalogListItem> = {}): CatalogListItem {
  return {
    id: 'c1',
    country: 'Ukraine',
    denomination: '25 Kopiyok',
    year: 1992,
    mintMark: '',
    variety: '',
    name: '25 Kopiyok',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('CatalogResultsList', () => {
  describe('loading (criterion #15)', () => {
    it('shows catalog-loading and no results list while loading', () => {
      render(<CatalogResultsList coins={[]} isLoading />);

      expect(screen.getByTestId('catalog-loading')).toBeInTheDocument();
      expect(screen.queryByTestId('catalog-results')).not.toBeInTheDocument();
    });

    it('shows catalog-results and no loading skeleton when not loading', () => {
      render(<CatalogResultsList coins={[makeCoin()]} isLoading={false} />);

      expect(screen.getByTestId('catalog-results')).toBeInTheDocument();
      expect(screen.queryByTestId('catalog-loading')).not.toBeInTheDocument();
    });
  });

  describe('rows (criterion #13)', () => {
    it('renders one catalog-item per coin', () => {
      render(
        <CatalogResultsList
          coins={[makeCoin({ id: 'a' }), makeCoin({ id: 'b' }), makeCoin({ id: 'c' })]}
          isLoading={false}
        />,
      );

      expect(screen.getAllByTestId('catalog-item')).toHaveLength(3);
    });

    it('the row link goes to /catalog/{id} and is titled by denomination and year for a plain coin', () => {
      render(<CatalogResultsList coins={[makeCoin({ id: 'coin-42' })]} isLoading={false} />);

      const link = screen.getByTestId('catalog-item-link');
      expect(link).toHaveAttribute('href', '/catalog/coin-42');
      expect(link.textContent).toBe('25 Kopiyok, 1992');
    });

    it('titles each row in full from that coin', () => {
      render(
        <CatalogResultsList
          coins={[
            makeCoin({ id: 'a', country: 'USA', denomination: 'Dollar', name: 'Morgan Dollar', year: 1878, mintMark: 'CC' }),
            makeCoin({
              id: 'b',
              country: 'USA',
              denomination: 'Cent',
              name: 'Lincoln Wheat Cent',
              year: 1909,
              mintMark: 'S',
              variety: 'VDB',
            }),
          ]}
          isLoading={false}
        />,
      );

      expect(screen.getAllByTestId('catalog-item-link').map((link) => link.textContent)).toEqual([
        '1878-CC Morgan Dollar',
        '1909-S VDB Lincoln Wheat Cent',
      ]);
      expect(screen.queryByTestId('catalog-item-variety')).not.toBeInTheDocument();
    });

    it('each row links to its own coin id', () => {
      render(<CatalogResultsList coins={[makeCoin({ id: 'a' }), makeCoin({ id: 'b' })]} isLoading={false} />);

      const links = screen.getAllByTestId('catalog-item-link');
      expect(links.map((link) => link.getAttribute('href'))).toEqual(['/catalog/a', '/catalog/b']);
    });

    it('shows the series name as the variety line and the design with the year as the title', () => {
      render(
        <CatalogResultsList
          coins={[
            makeCoin({
              year: 2025,
              denomination: '10 Hryvnias',
              name: '10 Hryvnias',
              variety: 'We Are Strong. We Are Together: Donetsk Oblast',
              defaultSide: 'reverse',
            }),
          ]}
          isLoading={false}
        />,
      );

      expect(screen.getByTestId('catalog-item-link').textContent).toBe('Donetsk Oblast, 2025');
      expect(screen.getByTestId('catalog-item-variety')).toHaveTextContent('We Are Strong. We Are Together');
    });

    it('renders no variety line when there is no series', () => {
      render(<CatalogResultsList coins={[makeCoin()]} isLoading={false} />);

      expect(screen.queryByTestId('catalog-item-variety')).not.toBeInTheDocument();
    });

    it('shows each coin’s stored country in its own cell, and no year cell', () => {
      render(
        <CatalogResultsList
          coins={[makeCoin({ id: 'a', country: 'USA' }), makeCoin({ id: 'b', country: 'Ukraine' })]}
          isLoading={false}
        />,
      );

      expect(screen.getAllByTestId('catalog-item-country').map((cell) => cell.textContent)).toEqual(['USA', 'Ukraine']);
      expect(screen.queryByTestId('catalog-item-year')).not.toBeInTheDocument();
    });

    it('heads the column "Country", not "Year"', () => {
      render(<CatalogResultsList coins={[makeCoin()]} isLoading={false} />);

      expect(screen.getByTestId('catalog-col-country').textContent).toBe('Country');
      expect(screen.queryByText('Year')).not.toBeInTheDocument();
    });

    it('lets a long title and country wrap, and hides only the denomination on small screens', () => {
      render(<CatalogResultsList coins={[makeCoin()]} isLoading={false} />);

      expect(screen.getByTestId('catalog-item-link').className).not.toMatch(/(^|\s)truncate(\s|$)/);
      const country = screen.getByTestId('catalog-item-country');
      expect(country.className).not.toMatch(/(^|\s)truncate(\s|$)/);
      expect(country.className).not.toContain('hidden');
      expect(screen.getByTestId('catalog-item-denomination').className).toContain('max-[720px]:hidden');
    });

    it('renders the denomination in its own column', () => {
      render(<CatalogResultsList coins={[makeCoin({ denomination: '10 Hryvnias' })]} isLoading={false} />);

      expect(screen.getByTestId('catalog-item-denomination')).toHaveTextContent('10 Hryvnias');
    });

    it('shows the key-date pill only for key-date coins', () => {
      render(
        <CatalogResultsList
          coins={[makeCoin({ id: 'a', isKeyDate: true }), makeCoin({ id: 'b', isKeyDate: false })]}
          isLoading={false}
        />,
      );

      const rows = screen.getAllByTestId('catalog-item');
      expect(within(rows[0]).getByTestId('catalog-item-key-date')).toBeInTheDocument();
      expect(within(rows[1]).queryByTestId('catalog-item-key-date')).not.toBeInTheDocument();
    });
  });

  describe('row disc (run_20261203_215929 criterion #16)', () => {
    it('shows exactly one shared placeholder coin per row, at 40, aria-hidden, with no pair or swap', () => {
      render(
        <CatalogResultsList coins={[makeCoin({ id: 'a' }), makeCoin({ id: 'b' })]} isLoading={false} />,
      );

      for (const row of screen.getAllByTestId('catalog-item')) {
        const discs = within(row).getAllByTestId('placeholder-coin');
        expect(discs).toHaveLength(1);
        expect(discs[0]).toHaveAttribute('data-size', '40');
        expect(discs[0]).toHaveAttribute('aria-hidden', 'true');
        expect(within(row).queryByTestId('coin-pair')).not.toBeInTheDocument();
        expect(within(row).queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
      }
    });

    it('shows the obverse (year) face for a coin that defaults to the obverse', () => {
      render(<CatalogResultsList coins={[makeCoin({ year: 1992, defaultSide: 'obverse' })]} isLoading={false} />);

      const disc = screen.getByTestId('placeholder-coin');
      expect(disc).toHaveAttribute('data-side', 'obverse');
      expect(within(disc).getByTestId('placeholder-coin-year')).toHaveTextContent('1992');
    });

    it('shows the reverse (numeral) face for a coin that defaults to the reverse, per coin', () => {
      render(
        <CatalogResultsList
          coins={[
            makeCoin({ id: 'a', denomination: '10 Hryvnias', defaultSide: 'reverse' }),
            makeCoin({ id: 'b', denomination: 'Cent', defaultSide: 'reverse' }),
          ]}
          isLoading={false}
        />,
      );

      const numerals = screen.getAllByTestId('placeholder-coin-numeral');
      expect(numerals.map((numeral) => numeral.textContent)).toEqual(['10', '1']);
      for (const disc of screen.getAllByTestId('placeholder-coin')) {
        expect(disc).toHaveAttribute('data-side', 'reverse');
      }
    });

    it('shows the side that has a photo when the default side has none (R2)', () => {
      render(
        <CatalogResultsList
          coins={[makeCoin({ defaultSide: 'obverse', reverseImageUrl: 'https://upload.wikimedia.org/coin.jpg' })]}
          isLoading={false}
        />,
      );

      expect(screen.getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'reverse');
    });

    it('renders a lazy round photo of the shown side', () => {
      render(
        <CatalogResultsList
          coins={[makeCoin({ obverseImageUrl: 'https://upload.wikimedia.org/coin.jpg' })]}
          isLoading={false}
        />,
      );

      const image = screen.getByTestId('placeholder-coin-image');
      expect(image).toHaveAttribute('loading', 'lazy');
      expect(image.getAttribute('src') ?? '').toContain('coin.jpg');
      expect(image.className).toContain('rounded-full');
    });

    it('falls back to the placeholder when the photo fails to load', () => {
      render(
        <CatalogResultsList
          coins={[makeCoin({ year: 2001, obverseImageUrl: 'https://upload.wikimedia.org/coin.jpg' })]}
          isLoading={false}
        />,
      );

      fireEvent.error(screen.getByTestId('placeholder-coin-image'));

      expect(screen.queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();
      expect(screen.getByTestId('placeholder-coin-year')).toHaveTextContent('2001');
    });

    it('has no row-specific image or numeral markup any more', () => {
      render(<CatalogResultsList coins={[makeCoin()]} isLoading={false} />);

      expect(screen.queryByTestId('catalog-item-image')).not.toBeInTheDocument();
      expect(screen.queryByTestId('catalog-item-numeral')).not.toBeInTheDocument();
    });
  });

  describe('ownership badges (run_20261019_221037 criteria #7, #8, #9, #10)', () => {
    it('showOwnership with owned: true shows the Owned badge (criterion #7)', () => {
      render(<CatalogResultsList coins={[makeCoin({ owned: true, inSetsCount: 0 })]} isLoading={false} showOwnership />);

      const wrapper = screen.getByTestId('catalog-item-ownership');
      const badges = within(wrapper).getAllByTestId('badge');
      expect(badges).toHaveLength(1);
      expect(badges[0]).toHaveAttribute('data-variant', 'owned');
      expect(badges[0]).toHaveTextContent('✓ Owned');
    });

    it('inSetsCount 1 shows "In 1 set" (singular)', () => {
      render(<CatalogResultsList coins={[makeCoin({ owned: false, inSetsCount: 1 })]} isLoading={false} showOwnership />);

      const badges = within(screen.getByTestId('catalog-item-ownership')).getAllByTestId('badge');
      expect(badges).toHaveLength(1);
      expect(badges[0]).toHaveAttribute('data-variant', 'in-set');
      expect(badges[0]).toHaveTextContent('In 1 set');
      expect(badges[0]).not.toHaveTextContent('In 1 sets');
    });

    it('inSetsCount 3 shows "In 3 sets" (plural), and 2 shows "In 2 sets"', () => {
      render(
        <CatalogResultsList
          coins={[makeCoin({ id: 'a', inSetsCount: 3 }), makeCoin({ id: 'b', inSetsCount: 2 })]}
          isLoading={false}
          showOwnership
        />,
      );

      const wrappers = screen.getAllByTestId('catalog-item-ownership');
      expect(wrappers[0]).toHaveTextContent('In 3 sets');
      expect(wrappers[1]).toHaveTextContent('In 2 sets');
    });

    it('shows both badges at once, Owned first', () => {
      render(<CatalogResultsList coins={[makeCoin({ owned: true, inSetsCount: 3 })]} isLoading={false} showOwnership />);

      const badges = within(screen.getByTestId('catalog-item-ownership')).getAllByTestId('badge');
      expect(badges.map((badge) => badge.getAttribute('data-variant'))).toEqual(['owned', 'in-set']);
      expect(badges[1]).toHaveTextContent('In 3 sets');
    });

    it('puts the badges inside the row, next to the name', () => {
      render(<CatalogResultsList coins={[makeCoin({ owned: true, inSetsCount: 1 })]} isLoading={false} showOwnership />);

      const row = screen.getByTestId('catalog-item');
      expect(within(row).getByTestId('catalog-item-ownership')).toBeInTheDocument();
    });

    it('owned: false and inSetsCount: 0 shows no ownership wrapper and no badge (criterion #8)', () => {
      render(<CatalogResultsList coins={[makeCoin({ owned: false, inSetsCount: 0 })]} isLoading={false} showOwnership />);

      expect(screen.queryByTestId('catalog-item-ownership')).not.toBeInTheDocument();
      expect(screen.queryByTestId('badge')).not.toBeInTheDocument();
    });

    it('absent owned / inSetsCount fields show no badges, even with showOwnership (criterion #8)', () => {
      render(<CatalogResultsList coins={[makeCoin()]} isLoading={false} showOwnership />);

      expect(screen.queryByTestId('catalog-item-ownership')).not.toBeInTheDocument();
      expect(screen.queryByTestId('badge')).not.toBeInTheDocument();
    });

    it('showOwnership false shows no badges even with owned: true and inSetsCount: 2', () => {
      render(
        <CatalogResultsList
          coins={[makeCoin({ owned: true, inSetsCount: 2 })]}
          isLoading={false}
          showOwnership={false}
        />,
      );

      expect(screen.queryByTestId('catalog-item-ownership')).not.toBeInTheDocument();
      expect(screen.queryByTestId('badge')).not.toBeInTheDocument();
    });

    it('showOwnership omitted shows no badges even with owned: true and inSetsCount: 2', () => {
      render(<CatalogResultsList coins={[makeCoin({ owned: true, inSetsCount: 2 })]} isLoading={false} />);

      expect(screen.queryByTestId('catalog-item-ownership')).not.toBeInTheDocument();
      expect(screen.queryByTestId('badge')).not.toBeInTheDocument();
    });

    it('renders badges per row: only the rows that have something to show', () => {
      render(
        <CatalogResultsList
          coins={[
            makeCoin({ id: 'a', owned: true, inSetsCount: 0 }),
            makeCoin({ id: 'b', owned: false, inSetsCount: 0 }),
            makeCoin({ id: 'c', owned: false, inSetsCount: 2 }),
          ]}
          isLoading={false}
          showOwnership
        />,
      );

      const rows = screen.getAllByTestId('catalog-item');
      expect(within(rows[0]).getByTestId('catalog-item-ownership')).toHaveTextContent('✓ Owned');
      expect(within(rows[1]).queryByTestId('catalog-item-ownership')).not.toBeInTheDocument();
      expect(within(rows[2]).getByTestId('catalog-item-ownership')).toHaveTextContent('In 2 sets');
      expect(within(rows[2]).getByTestId('catalog-item-ownership')).not.toHaveTextContent('Owned');
    });

    it('the key-date pill still renders alongside the ownership badges', () => {
      render(
        <CatalogResultsList
          coins={[makeCoin({ isKeyDate: true, owned: true, inSetsCount: 1 })]}
          isLoading={false}
          showOwnership
        />,
      );

      const row = screen.getByTestId('catalog-item');
      expect(within(row).getByTestId('catalog-item-key-date')).toBeInTheDocument();
      expect(within(row).getByTestId('catalog-item-ownership')).toBeInTheDocument();
    });

    it('a key-date coin with no ownership data still shows the key-date pill and no ownership wrapper', () => {
      render(<CatalogResultsList coins={[makeCoin({ isKeyDate: true })]} isLoading={false} showOwnership />);

      expect(screen.getByTestId('catalog-item-key-date')).toBeInTheDocument();
      expect(screen.queryByTestId('catalog-item-ownership')).not.toBeInTheDocument();
    });

    it('rows contain no button and no [aria-pressed] control, with badges shown (criterion #10)', () => {
      render(
        <CatalogResultsList
          coins={[makeCoin({ id: 'a', owned: true, inSetsCount: 2 }), makeCoin({ id: 'b', owned: false, inSetsCount: 0 })]}
          isLoading={false}
          showOwnership
        />,
      );

      for (const row of screen.getAllByTestId('catalog-item')) {
        expect(within(row).queryByRole('button')).not.toBeInTheDocument();
        expect(row.querySelector('[aria-pressed]')).toBeNull();
        expect(row.querySelector('button')).toBeNull();
      }
    });

    it('keeps the row link, country and denomination cells when badges show (criterion #9)', () => {
      render(
        <CatalogResultsList
          coins={[makeCoin({ id: 'coin-7', year: 1909, denomination: 'Cent', name: 'Cent', owned: true, inSetsCount: 4 })]}
          isLoading={false}
          showOwnership
        />,
      );

      const row = screen.getByTestId('catalog-item');
      expect(within(row).getByTestId('catalog-item-link')).toHaveAttribute('href', '/catalog/coin-7');
      expect(within(row).getByTestId('catalog-item-link').textContent).toBe('Cent, 1909');
      expect(within(row).getByTestId('catalog-item-country')).toHaveTextContent('Ukraine');
      expect(within(row).getByTestId('catalog-item-denomination')).toHaveTextContent('Cent');
    });
  });
});

describe('CatalogPagination', () => {
  function pageNumbers() {
    return screen.getAllByTestId('catalog-pagination-page').map((page) => page.textContent);
  }

  it('shows the "Page X of Y" summary', () => {
    render(<CatalogPagination page={5} totalPages={9} onPageChange={vi.fn()} />);

    expect(screen.getByTestId('catalog-pagination-summary')).toHaveTextContent('Page 5 of 9');
  });

  it('the summary follows the props', () => {
    render(<CatalogPagination page={2} totalPages={3} onPageChange={vi.fn()} />);

    expect(screen.getByTestId('catalog-pagination-summary')).toHaveTextContent('Page 2 of 3');
  });

  it('collapses the middle of a long range: 1 2 3 ... 9 on page 1', () => {
    render(<CatalogPagination page={1} totalPages={9} onPageChange={vi.fn()} />);

    expect(pageNumbers()).toEqual(['1', '2', '3', '9']);
    expect(screen.getAllByTestId('catalog-pagination-ellipsis')).toHaveLength(1);
  });

  it('shows ellipses on both sides when the current page is in the middle', () => {
    render(<CatalogPagination page={5} totalPages={9} onPageChange={vi.fn()} />);

    expect(pageNumbers()).toEqual(['1', '4', '5', '6', '9']);
    expect(screen.getAllByTestId('catalog-pagination-ellipsis')).toHaveLength(2);
  });

  it('shows every page and no ellipsis for a short range', () => {
    render(<CatalogPagination page={2} totalPages={3} onPageChange={vi.fn()} />);

    expect(pageNumbers()).toEqual(['1', '2', '3']);
    expect(screen.queryByTestId('catalog-pagination-ellipsis')).not.toBeInTheDocument();
  });

  it('marks only the current page with aria-current="page"', () => {
    render(<CatalogPagination page={5} totalPages={9} onPageChange={vi.fn()} />);

    const pages = screen.getAllByTestId('catalog-pagination-page');
    const current = pages.filter((page) => page.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent('5');
  });

  it('is a navigation landmark labelled Pagination', () => {
    render(<CatalogPagination page={1} totalPages={3} onPageChange={vi.fn()} />);

    expect(screen.getByTestId('catalog-pagination')).toHaveAttribute('aria-label', 'Pagination');
  });

  it('disables prev on the first page and leaves next enabled', () => {
    render(<CatalogPagination page={1} totalPages={3} onPageChange={vi.fn()} />);

    expect(screen.getByTestId('catalog-pagination-prev')).toBeDisabled();
    expect(screen.getByTestId('catalog-pagination-next')).toBeEnabled();
  });

  it('disables next on the last page and leaves prev enabled', () => {
    render(<CatalogPagination page={3} totalPages={3} onPageChange={vi.fn()} />);

    expect(screen.getByTestId('catalog-pagination-next')).toBeDisabled();
    expect(screen.getByTestId('catalog-pagination-prev')).toBeEnabled();
  });

  it('clicking next asks for page + 1', async () => {
    const onPageChange = vi.fn();
    const user = userEvent.setup();
    render(<CatalogPagination page={4} totalPages={9} onPageChange={onPageChange} />);

    await user.click(screen.getByTestId('catalog-pagination-next'));

    expect(onPageChange).toHaveBeenCalledWith(5);
  });

  it('clicking prev asks for page - 1', async () => {
    const onPageChange = vi.fn();
    const user = userEvent.setup();
    render(<CatalogPagination page={4} totalPages={9} onPageChange={onPageChange} />);

    await user.click(screen.getByTestId('catalog-pagination-prev'));

    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('clicking another page number asks for that page', async () => {
    const onPageChange = vi.fn();
    const user = userEvent.setup();
    render(<CatalogPagination page={1} totalPages={9} onPageChange={onPageChange} />);

    await user.click(screen.getAllByTestId('catalog-pagination-page')[3]);

    expect(onPageChange).toHaveBeenCalledWith(9);
  });

  it('clicking the current page does nothing', async () => {
    const onPageChange = vi.fn();
    const user = userEvent.setup();
    render(<CatalogPagination page={2} totalPages={3} onPageChange={onPageChange} />);

    await user.click(screen.getAllByTestId('catalog-pagination-page')[1]);

    expect(onPageChange).not.toHaveBeenCalled();
  });

  it('clicking a disabled prev does nothing', async () => {
    const onPageChange = vi.fn();
    const user = userEvent.setup();
    render(<CatalogPagination page={1} totalPages={3} onPageChange={onPageChange} />);

    await user.click(screen.getByTestId('catalog-pagination-prev'));

    expect(onPageChange).not.toHaveBeenCalled();
  });
});
