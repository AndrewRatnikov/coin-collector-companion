/**
 * Tests for: SearchField, FilterChipGroup, FilterChip, SortSelect (components/ui/list-toolbar)
 * Contract source: runs/run_20261130_224602/plan.md § Interface Contract → Component group: list-toolbar.tsx
 * Covers criteria: #9, #17, #28 (from prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Every testid comes in as a prop, so the test-only ids test-search, test-filter, test-chip, test-chip-count
 * and test-sort are used here.
 */

import { createRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FilterChip, FilterChipGroup, SearchField, SortSelect } from '@/components/ui/list-toolbar';

describe('SearchField', () => {
  it('renders an input of type search with the label as its accessible name', () => {
    render(<SearchField label="Search public sets" value="" onChange={() => {}} testId="test-search" />);

    const input = screen.getByTestId('test-search');
    expect(input).toHaveAttribute('type', 'search');
    expect(screen.getByRole('searchbox', { name: 'Search public sets' })).toBe(input);
    expect(screen.getByLabelText('Search public sets')).toBe(input);
  });

  it('shows the value and the placeholder', () => {
    const { rerender } = render(
      <SearchField label="Search" value="morgan" placeholder="Search by name" onChange={() => {}} testId="test-search" />,
    );
    expect(screen.getByTestId('test-search')).toHaveValue('morgan');
    expect(screen.getByTestId('test-search')).toHaveAttribute('placeholder', 'Search by name');

    rerender(<SearchField label="Search" value="peace" placeholder="Search by name" onChange={() => {}} testId="test-search" />);
    expect(screen.getByTestId('test-search')).toHaveValue('peace');
  });

  it('calls onChange with the typed string, not the event', () => {
    const onChange = vi.fn();
    render(<SearchField label="Search" value="" onChange={onChange} testId="test-search" />);

    fireEvent.change(screen.getByTestId('test-search'), { target: { value: 'wheat' } });
    expect(onChange).toHaveBeenLastCalledWith('wheat');

    fireEvent.change(screen.getByTestId('test-search'), { target: { value: 'cents' } });
    expect(onChange).toHaveBeenLastCalledWith('cents');
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('works as a controlled field when typing', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = useState('');
      return <SearchField label="Search" value={value} onChange={setValue} testId="test-search" />;
    }
    render(<Harness />);

    await user.type(screen.getByTestId('test-search'), 'abc');
    expect(screen.getByTestId('test-search')).toHaveValue('abc');
  });

  it('forwards inputRef to the input', () => {
    const ref = createRef<HTMLInputElement>();
    render(<SearchField label="Search" value="" onChange={() => {}} testId="test-search" inputRef={ref} />);

    expect(ref.current).toBe(screen.getByTestId('test-search'));
  });

  it('renders the lg size with the same input and label', () => {
    render(<SearchField label="Search lg" value="" onChange={() => {}} testId="test-search" size="lg" />);

    expect(screen.getByRole('searchbox', { name: 'Search lg' })).toBe(screen.getByTestId('test-search'));
  });
});

describe('FilterChipGroup', () => {
  it('renders a group with its aria-label and its children', () => {
    render(
      <FilterChipGroup label="Filter by origin" testId="test-filter">
        <button type="button">One</button>
        <button type="button">Two</button>
      </FilterChipGroup>,
    );

    const group = screen.getByRole('group', { name: 'Filter by origin' });
    expect(group).toBe(screen.getByTestId('test-filter'));
    expect(group.querySelectorAll('button')).toHaveLength(2);
  });

  it('accepts the wrap flag', () => {
    render(
      <FilterChipGroup label="Wrapping" testId="test-filter" wrap>
        <button type="button">One</button>
      </FilterChipGroup>,
    );

    expect(screen.getByRole('group', { name: 'Wrapping' })).toBeInTheDocument();
  });
});

describe('FilterChip', () => {
  it('shows the label and the count in its own element', () => {
    render(<FilterChip label="Started blank" count={12} active={false} onClick={() => {}} testId="test-chip" countTestId="test-chip-count" />);

    expect(screen.getByTestId('test-chip')).toHaveTextContent('Started blank');
    expect(screen.getByTestId('test-chip-count')).toHaveTextContent('12');
    expect(screen.getByTestId('test-chip')).toContainElement(screen.getByTestId('test-chip-count'));
  });

  it('shows a count of 0 rather than hiding it', () => {
    render(<FilterChip label="Empty" count={0} active={false} onClick={() => {}} testId="test-chip" countTestId="test-chip-count" />);

    expect(screen.getByTestId('test-chip-count')).toHaveTextContent('0');
  });

  it('sets aria-pressed from active', () => {
    const { rerender } = render(
      <FilterChip label="All" count={3} active onClick={() => {}} testId="test-chip" countTestId="test-chip-count" />,
    );
    expect(screen.getByTestId('test-chip')).toHaveAttribute('aria-pressed', 'true');

    rerender(<FilterChip label="All" count={3} active={false} onClick={() => {}} testId="test-chip" countTestId="test-chip-count" />);
    expect(screen.getByTestId('test-chip')).toHaveAttribute('aria-pressed', 'false');
  });

  it('calls onClick once per click', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<FilterChip label="All" count={3} active={false} onClick={onClick} testId="test-chip" countTestId="test-chip-count" />);

    await user.click(screen.getByTestId('test-chip'));
    expect(onClick).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId('test-chip'));
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('is a button and forwards buttonRef to it', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<FilterChip label="All" count={3} active onClick={() => {}} testId="test-chip" countTestId="test-chip-count" buttonRef={ref} />);

    expect(screen.getByTestId('test-chip').tagName).toBe('BUTTON');
    expect(ref.current).toBe(screen.getByTestId('test-chip'));
  });
});

describe('SortSelect', () => {
  const OPTIONS = [
    { value: 'newest', label: 'Newest first' },
    { value: 'coins_desc', label: 'Most coins' },
    { value: 'name_asc', label: 'Name A–Z' },
  ] as const;

  it('renders the options in the given order with their labels and values', () => {
    render(<SortSelect label="Sort" value="newest" options={OPTIONS} onChange={() => {}} testId="test-sort" />);

    const options = Array.from(screen.getByTestId('test-sort').querySelectorAll('option'));
    expect(options.map((o) => o.textContent)).toEqual(['Newest first', 'Most coins', 'Name A–Z']);
    expect(options.map((o) => o.value)).toEqual(['newest', 'coins_desc', 'name_asc']);
  });

  it('selects the option that matches value, and a different value selects another', () => {
    const { rerender } = render(<SortSelect label="Sort" value="coins_desc" options={OPTIONS} onChange={() => {}} testId="test-sort" />);
    expect(screen.getByTestId('test-sort')).toHaveValue('coins_desc');

    rerender(<SortSelect label="Sort" value="name_asc" options={OPTIONS} onChange={() => {}} testId="test-sort" />);
    expect(screen.getByTestId('test-sort')).toHaveValue('name_asc');
  });

  it('is labelled by its visible label text', () => {
    render(<SortSelect label="Sort" value="newest" options={OPTIONS} onChange={() => {}} testId="test-sort" />);

    expect(screen.getByLabelText('Sort')).toBe(screen.getByTestId('test-sort'));
    expect(screen.getByRole('combobox', { name: 'Sort' })).toBe(screen.getByTestId('test-sort'));
  });

  it('calls onChange with the option value, not its label', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<SortSelect label="Sort" value="newest" options={OPTIONS} onChange={onChange} testId="test-sort" />);

    await user.selectOptions(screen.getByTestId('test-sort'), 'name_asc');
    expect(onChange).toHaveBeenLastCalledWith('name_asc');

    await user.selectOptions(screen.getByTestId('test-sort'), 'coins_desc');
    expect(onChange).toHaveBeenLastCalledWith('coins_desc');
  });

  it('renders the lg size with the same options', () => {
    render(<SortSelect label="Sort" value="newest" options={OPTIONS} onChange={() => {}} testId="test-sort" size="lg" />);

    expect(screen.getByTestId('test-sort').querySelectorAll('option')).toHaveLength(3);
  });
});
