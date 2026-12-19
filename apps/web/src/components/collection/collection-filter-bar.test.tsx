/**
 * Tests for: CollectionFilterBar (Spares chip, and the existing chips it must keep)
 * Contract source: plan.md § Interface Contract → Component: CollectionFilterBar
 *                   runs/run_20261219_180632/plan.md § Page: /collection (MODIFY), yearsInitiallyOpen
 * Covers criteria: #19 (from prd.md); #14 (run_20261219_180632: Years row open from a link)
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CollectionFilterBar,
  type CollectionFilterBarProps,
} from '@/components/collection/collection-filter-bar';
import { EMPTY_COLLECTION_FILTERS } from '@/lib/collection-view';

function setup(over: Partial<CollectionFilterBarProps> = {}) {
  const onChange = vi.fn();
  const onClear = vi.fn();
  const props: CollectionFilterBarProps = {
    filters: EMPTY_COLLECTION_FILTERS,
    onChange,
    chips: { allCount: 9, chips: [{ country: 'USA', count: 9 }] },
    onClear,
    sparesCount: 3,
    showSpares: true,
    ...over,
  };
  const utils = render(<CollectionFilterBar {...props} />);
  return { ...utils, onChange, onClear };
}

describe('CollectionFilterBar: Spares chip', () => {
  it('is not rendered when showSpares is false', () => {
    setup({ showSpares: false });
    expect(screen.queryByTestId('collection-spares-chip')).not.toBeInTheDocument();
  });

  it('shows the label and the count when showSpares is true', () => {
    setup({ sparesCount: 3 });
    const chip = screen.getByTestId('collection-spares-chip');
    expect(chip).toHaveTextContent('Spares');
    expect(within(chip).getByTestId('collection-spares-chip-count')).toHaveTextContent('3');
  });

  it('shows another count for another number', () => {
    setup({ sparesCount: 0 });
    expect(screen.getByTestId('collection-spares-chip-count')).toHaveTextContent('0');
  });

  it('is aria-pressed only when the filter is on', () => {
    const { rerender, onChange, onClear } = setup();
    expect(screen.getByTestId('collection-spares-chip')).toHaveAttribute('aria-pressed', 'false');

    rerender(
      <CollectionFilterBar
        filters={{ ...EMPTY_COLLECTION_FILTERS, sparesOnly: true }}
        onChange={onChange}
        chips={{ allCount: 9, chips: [] }}
        onClear={onClear}
        sparesCount={3}
        showSpares
      />,
    );
    expect(screen.getByTestId('collection-spares-chip')).toHaveAttribute('aria-pressed', 'true');
  });

  it('toggles sparesOnly on click, keeping the other filters', async () => {
    const user = userEvent.setup();
    const { onChange } = setup({ filters: { ...EMPTY_COLLECTION_FILTERS, query: 'cent', country: 'USA' } });

    await user.click(screen.getByTestId('collection-spares-chip'));

    expect(onChange).toHaveBeenCalledWith({
      ...EMPTY_COLLECTION_FILTERS,
      query: 'cent',
      country: 'USA',
      sparesOnly: true,
    });
  });

  it('turns it off when clicked while on', async () => {
    const user = userEvent.setup();
    const { onChange } = setup({ filters: { ...EMPTY_COLLECTION_FILTERS, sparesOnly: true } });

    await user.click(screen.getByTestId('collection-spares-chip'));

    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_COLLECTION_FILTERS, sparesOnly: false });
  });

  it('sits after the country chips', () => {
    setup();
    const spares = screen.getByTestId('collection-spares-chip');
    const lastCountry = screen.getAllByTestId('collection-country-chip').at(-1)!;
    expect(lastCountry.compareDocumentPosition(spares) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('is a single element (placed by CSS order, not duplicated per width)', () => {
    setup();
    expect(screen.getAllByTestId('collection-spares-chip')).toHaveLength(1);
  });
});

describe('CollectionFilterBar: Clear', () => {
  it('shows Clear when only Spares is on, and calls onClear', async () => {
    const user = userEvent.setup();
    const { onClear } = setup({ filters: { ...EMPTY_COLLECTION_FILTERS, sparesOnly: true } });

    await user.click(screen.getByTestId('collection-filter-clear'));

    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('does not show Clear with no active filter', () => {
    setup();
    expect(screen.queryByTestId('collection-filter-clear')).not.toBeInTheDocument();
  });
});

describe('CollectionFilterBar: existing controls', () => {
  it('still renders search and country chips with counts', () => {
    setup();
    expect(screen.getByTestId('collection-search')).toBeInTheDocument();
    expect(screen.getByTestId('collection-country-chip-all')).toHaveTextContent('9');
    expect(screen.getByTestId('collection-country-chip')).toHaveAttribute('data-country', 'USA');
  });
});

describe('CollectionFilterBar: yearsInitiallyOpen (run_20261219_180632)', () => {
  it('starts with the Years row closed by default', () => {
    setup();
    expect(screen.getByTestId('collection-years-toggle')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('collection-years').className).toContain('max-[899px]:hidden');
  });

  it('starts with the Years row open when yearsInitiallyOpen is true', () => {
    setup({ yearsInitiallyOpen: true });
    expect(screen.getByTestId('collection-years-toggle')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('collection-years').className).not.toContain('max-[899px]:hidden');
  });

  it('is only the initial value: the toggle still closes the row', async () => {
    const user = userEvent.setup();
    setup({ yearsInitiallyOpen: true });

    await user.click(screen.getByTestId('collection-years-toggle'));

    expect(screen.getByTestId('collection-years-toggle')).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows the filled-in years from the filters', () => {
    setup({
      yearsInitiallyOpen: true,
      filters: { ...EMPTY_COLLECTION_FILTERS, yearFrom: '1940', yearTo: '1949' },
    });
    expect(screen.getByTestId('collection-year-from')).toHaveValue('1940');
    expect(screen.getByTestId('collection-year-to')).toHaveValue('1949');
  });
});
