/**
 * Tests for: ImportReviewSections
 * Contract source: runs/run_20261225_123215/plan.md § Approach §6 and § Interface Contract
 *                  (Component: ImportReviewSections)
 * Covers criteria: #19, #20, #21, #22, #23, #25, #26, #37, #40, #41
 *
 * CONTRACT_GAP: none.
 */

import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ImportCoinSummary, ImportColumnMapping, ImportPreviewRow } from '@coin-collector/shared';
import { ImportReviewSections } from '@/components/collection-import/import-review-sections';
import type { ImportDecisions } from '@/lib/import-selection';

const MAPPING: ImportColumnMapping = { country: 0, denomination: 1, year: 2 };

function coin(id: string, owned = false): ImportCoinSummary {
  return {
    id,
    country: 'USA',
    denomination: 'Cent',
    year: 1922,
    mintMark: '',
    variety: '',
    name: id,
    owned,
    status: 'approved',
  };
}

function row(line: number, overrides: Partial<ImportPreviewRow> = {}): ImportPreviewRow {
  return {
    line,
    values: ['USA', 'Cent', String(1800 + line)],
    status: 'matched',
    reason: null,
    coin: coin(`coin-${line}`),
    candidates: [],
    alreadyOwned: false,
    duplicateOfLine: null,
    grade: null,
    parsed: null,
    ...overrides,
  };
}

const ambiguous = (line: number, values = ['USA', 'Cent', String(1800 + line)]) =>
  row(line, {
    status: 'ambiguous',
    reason: 'multiple_matches',
    coin: null,
    values,
    candidates: [coin('cand-1'), coin('cand-2')],
  });
const unmatched = (line: number) => row(line, { status: 'unmatched', reason: 'no_such_coin', coin: null });
const invalid = (line: number) => row(line, { status: 'invalid', reason: 'year_missing', coin: null });
const owned = (line: number) => row(line, { coin: coin(`owned-${line}`, true), alreadyOwned: true });

const MIXED = [row(2), owned(3), ambiguous(5), unmatched(6), invalid(7)];

interface Options {
  isDesktop?: boolean;
  willChangeCount?: number | null;
  focusFirstHeading?: boolean;
}

function Harness({ rows, isDesktop = false, willChangeCount = null, focusFirstHeading }: Options & { rows: ImportPreviewRow[] }) {
  const [decisions, setDecisions] = useState<ImportDecisions>({});
  return (
    <ImportReviewSections
      rows={rows}
      mapping={MAPPING}
      decisions={decisions}
      onDecisionsChange={(changes) => setDecisions((current) => ({ ...current, ...changes }))}
      warnings={[]}
      fallbackCurrency="USD"
      willChangeCoinIds={new Set()}
      willChangeCount={willChangeCount}
      isDesktop={isDesktop}
      focusFirstHeading={focusFirstHeading}
    />
  );
}

function renderSections(rows: ImportPreviewRow[], options: Options = {}) {
  render(<Harness rows={rows} {...options} />);
  return userEvent.setup();
}

type Name = 'decisions' | 'unreadable' | 'not-in-catalog' | 'ready' | 'owned';
const section = (name: Name) => screen.getByTestId(`import-section-${name}`);
const toggle = (name: Name) => within(section(name)).getByTestId('import-section-toggle');
const count = (name: Name) =>
  Number((within(section(name)).getByTestId('import-section-count').textContent ?? '').replace(/\D/g, ''));
const rowsIn = (name: Name) => [
  ...within(section(name)).queryAllByTestId('import-row'),
  ...within(section(name)).queryAllByTestId('import-decision-row'),
];
const linesIn = (name: Name) => rowsIn(name).map((el) => Number(el.getAttribute('data-line')));
const showMore = (name: Name) => within(section(name)).queryByTestId('import-section-show-more');
const find = (name: Name) => within(section(name)).getByTestId('import-section-find');

describe('sections', () => {
  it('come in order, with a focusable level 3 heading around each disclosure button', () => {
    renderSections(MIXED);

    const all = ['decisions', 'unreadable', 'not-in-catalog', 'ready', 'owned'] as const;
    for (let i = 1; i < all.length; i += 1) {
      expect(section(all[i - 1]).compareDocumentPosition(section(all[i])) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    for (const name of all) {
      const heading = within(section(name)).getByTestId('import-section-heading');
      expect(heading.tagName).toBe('H3');
      expect(heading).toHaveAttribute('tabindex', '-1');
      expect(heading).toContainElement(toggle(name));
      expect(toggle(name)).toHaveAttribute('aria-controls');
    }
    expect(toggle('decisions')).toHaveTextContent('Needs your decision');
    expect(toggle('unreadable')).toHaveTextContent('Can’t be read');
    expect(toggle('not-in-catalog')).toHaveTextContent('Not in the catalog');
    expect(toggle('ready')).toHaveTextContent('Ready to import');
    expect(toggle('owned')).toHaveTextContent('Already owned');
  });

  it('opens only Needs your decision at load; the others show their rows and hint when opened', async () => {
    const user = renderSections(MIXED);

    expect(toggle('decisions')).toHaveAttribute('aria-expanded', 'true');
    expect(linesIn('decisions')).toEqual([5]);
    expect(section('decisions')).toHaveTextContent('Pick the coin each row means, or skip it.');
    const expected: Array<[Name, number, string | null]> = [
      ['unreadable', 7, 'Year missing or not a year.'],
      ['not-in-catalog', 6, 'You can add these as your own coins in the next step.'],
      ['ready', 2, 'Matched to one catalog coin.'],
      ['owned', 3, null],
    ];
    for (const [name, line, hint] of expected) {
      expect(toggle(name)).toHaveAttribute('aria-expanded', 'false');
      for (const element of rowsIn(name)) expect(element).not.toBeVisible();

      await user.click(toggle(name));

      expect(toggle(name)).toHaveAttribute('aria-expanded', 'true');
      expect(linesIn(name)).toEqual([line]);
      const controlled = document.getElementById(toggle(name).getAttribute('aria-controls') ?? '');
      expect(controlled).toContainElement(rowsIn(name)[0]);
      if (hint) expect(within(section(name)).getByTestId('import-section-hint')).toHaveTextContent(hint);
    }
  });

  it('shows no section without rows, and always Needs your decision when the file has an ambiguous row', async () => {
    const user = renderSections([row(2), ambiguous(5)]);

    expect(screen.queryByTestId('import-section-unreadable')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-section-not-in-catalog')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-section-owned')).not.toBeInTheDocument();
    expect(count('decisions')).toBe(1);
    expect(within(section('decisions')).queryByTestId('import-section-nothing-left')).not.toBeInTheDocument();

    await user.click(within(section('decisions')).getByTestId('import-row-skip'));

    expect(count('decisions')).toBe(0);
    expect(within(section('decisions')).getByTestId('import-section-nothing-left')).toHaveTextContent(
      'Nothing left to decide',
    );
    expect(linesIn('decisions')).toEqual([5]);
    expect(within(section('decisions')).getByTestId('import-row-reset')).toBeInTheDocument();
  });

  it('counts Ready with picks, Not in the catalog without skipped rows, and keeps rows in place', async () => {
    const user = renderSections(MIXED);
    expect(count('ready')).toBe(1);
    expect(count('not-in-catalog')).toBe(1);

    await user.click(within(section('decisions')).getAllByTestId('import-row-candidate')[0]);
    expect(count('ready')).toBe(2);

    await user.click(toggle('not-in-catalog'));
    await user.click(within(section('not-in-catalog')).getByTestId('import-row-skip'));
    expect(count('not-in-catalog')).toBe(0);
    expect(linesIn('not-in-catalog')).toEqual([6]);
    expect(toggle('not-in-catalog')).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('Needs your decision', () => {
  const many = (total: number) => Array.from({ length: total }, (_, i) => ambiguous(i + 2));

  it('shows 3 rows on a phone as cards, then up to 50 more', async () => {
    const user = renderSections(many(70));

    expect(rowsIn('decisions')).toHaveLength(3);
    expect(within(section('decisions')).queryByRole('table')).not.toBeInTheDocument();
    expect(showMore('decisions')).toHaveTextContent('Show 50 more');
    await user.click(within(section('decisions')).getByTestId('import-section-show-more'));
    expect(rowsIn('decisions')).toHaveLength(53);
    expect(showMore('decisions')).toHaveTextContent('Show 17 more');
    await user.click(within(section('decisions')).getByTestId('import-section-show-more'));
    expect(rowsIn('decisions')).toHaveLength(70);
    expect(showMore('decisions')).not.toBeInTheDocument();
  });

  it('shows 10 rows on desktop in a table', () => {
    renderSections(many(12), { isDesktop: true });

    expect(within(section('decisions')).getByRole('table')).toBeInTheDocument();
    expect(rowsIn('decisions')).toHaveLength(10);
    expect(showMore('decisions')).toHaveTextContent('Show 2 more');
  });

  it('gives one coin to all the rows like a picked one', async () => {
    const user = renderSections(Array.from({ length: 8 }, (_, i) => ambiguous(i + 2, ['USA', 'Cent', '1922'])));
    const first = () => rowsIn('decisions')[0];
    expect(within(first()).getByTestId('import-row-same')).toHaveTextContent('7 more rows say the same.');

    await user.click(within(first()).getAllByTestId('import-row-candidate')[1]);
    const useFor = within(first()).getByTestId('import-row-use-for');
    expect(useFor).toHaveTextContent('Use it for the 7 rows like this');
    await user.click(useFor);

    expect(count('decisions')).toBe(0);
    for (const element of rowsIn('decisions')) expect(element).toHaveAttribute('data-decision', 'pick');
    expect(screen.queryByTestId('import-row-use-for')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-row-same')).not.toBeInTheDocument();
  });

  it('leaves skipped and already picked rows alone', async () => {
    const user = renderSections(Array.from({ length: 3 }, (_, i) => ambiguous(i + 2, ['USA', 'Cent', '1922'])));
    const at = (index: number) => rowsIn('decisions')[index];

    await user.click(within(at(1)).getByTestId('import-row-skip'));
    await user.click(within(at(0)).getAllByTestId('import-row-candidate')[0]);
    expect(within(at(0)).getByTestId('import-row-use-for')).toHaveTextContent('Use it for the 1 row like this');
    await user.click(within(at(0)).getByTestId('import-row-use-for'));

    expect(at(1)).toHaveAttribute('data-decision', 'skip');
    expect(at(2)).toHaveAttribute('data-decision', 'pick');
  });
});

describe('closed sections: paging and find', () => {
  const big = Array.from({ length: 2000 }, (_, i) => row(i + 2, { values: ['USA', 'Cent', `item ${i + 2}`] }));

  it('renders only the paged rows of a 2,000-row file', async () => {
    const user = renderSections(big);
    expect(screen.queryAllByTestId('import-row').length).toBeLessThanOrEqual(50);

    await user.click(toggle('ready'));
    expect(count('ready')).toBe(2000);
    expect(screen.getAllByTestId('import-row')).toHaveLength(50);
    expect(showMore('ready')).toHaveTextContent('Show 50 more');
    await user.click(within(section('ready')).getByTestId('import-section-show-more'));
    expect(screen.getAllByTestId('import-row')).toHaveLength(100);
  });

  it('finds rows anywhere in the file, by text or line number', async () => {
    const user = renderSections(big);
    await user.click(toggle('ready'));
    expect(screen.getByLabelText('Find a row')).toBe(find('ready'));
    expect(find('ready')).toHaveAttribute('placeholder', '1943, Morgan or a line number');

    fireEvent.change(find('ready'), { target: { value: 'ITEM 1999' } });
    expect(linesIn('ready')).toEqual([1999]);
    expect(showMore('ready')).not.toBeInTheDocument();

    fireEvent.change(find('ready'), { target: { value: 'item 15' } });
    expect(linesIn('ready')).toHaveLength(50);
    expect(showMore('ready')).toBeInTheDocument();

    fireEvent.change(find('ready'), { target: { value: 'nothing like this' } });
    expect(linesIn('ready')).toEqual([]);
    expect(showMore('ready')).not.toBeInTheDocument();

    fireEvent.change(find('ready'), { target: { value: '' } });
    expect(linesIn('ready')).toHaveLength(50);
  });

  it('offers find on Ready and Already owned only', async () => {
    const user = renderSections(MIXED);
    for (const name of ['unreadable', 'not-in-catalog', 'ready', 'owned'] as const) await user.click(toggle(name));

    expect(find('ready')).toBeInTheDocument();
    expect(find('owned')).toBeInTheDocument();
    expect(within(section('unreadable')).queryByTestId('import-section-find')).not.toBeInTheDocument();
    expect(within(section('not-in-catalog')).queryByTestId('import-section-find')).not.toBeInTheDocument();
  });
});

describe('notes and focus', () => {
  it.each([
    [1, '1 will change'],
    [3, '3 will change'],
  ])('adds the will-change count %i to Already owned', (willChangeCount, text) => {
    renderSections(MIXED, { willChangeCount });

    expect(within(section('owned')).getByTestId('import-section-will-change')).toHaveTextContent(text);
  });

  it.each([0, null])('leaves it out for %s', (willChangeCount) => {
    renderSections(MIXED, { willChangeCount });

    expect(screen.queryByTestId('import-section-will-change')).not.toBeInTheDocument();
  });

  it('says when none of the rows matched, above the sections', () => {
    renderSections([unmatched(2), invalid(3)]);

    const note = screen.getByTestId('import-none-matched');
    expect(note).toHaveTextContent('None of your rows matched a catalog coin.');
    expect(note).toHaveTextContent('You can add up to 200 of them as your own coins in the next step');
    expect(note.compareDocumentPosition(section('unreadable')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each([[[invalid(2)]], [[unmatched(2), ambiguous(3)]], [[unmatched(2), row(3)]]])('has no note otherwise', (rows) => {
    renderSections(rows);

    expect(screen.queryByTestId('import-none-matched')).not.toBeInTheDocument();
  });

  it('focuses the first section heading when asked', () => {
    renderSections([unmatched(2), row(3)], { focusFirstHeading: true });

    expect(within(section('not-in-catalog')).getByTestId('import-section-heading')).toHaveFocus();
  });

  it('does not take focus otherwise', () => {
    renderSections([row(3)]);

    expect(document.body).toHaveFocus();
  });
});
