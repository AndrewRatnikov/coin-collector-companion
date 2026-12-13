/**
 * Tests for: ImportPreviewTable (grade chip, grade-warning flag, own-submission flag, step 2 hint)
 * Contract source: runs/run_20261104_064643/plan.md § Interface Contract (Component: ImportPreviewTable)
 *                   and runs/run_20261211_063437/plan.md § Interface Contract (ImportPreviewTable)
 *                   and runs/run_20261212_220243/plan.md § Interface Contract → Components: import
 * Covers criteria: #6, #7 (from runs/run_20261104_064643/prd.md); #13 (from runs/run_20261211_063437/prd.md);
 *                  #21, #23 (from runs/run_20261212_220243/prd.md)
 *
 * run_20261212_220243: new optional props `fallbackCurrency` (default 'USD') and `willChangeCoinIds`; new row ids
 * `import-row-copies`, `import-row-price`, `import-row-note`, `import-row-flag-will-change` and one
 * `import-row-detail-warning` per detail warning of the line; `import-row-grade-warning` only for
 * `grade_not_recognised`. All earlier tests are unchanged.
 *
 * CONTRACT_GAP: none.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import type {
  ImportCoinSummary,
  ImportPreviewRow,
  ImportPreviewWarning,
  ImportRowDetails,
  OwnershipCurrency,
} from '@coin-collector/shared';
import { ImportPreviewTable } from '@/components/collection-import/import-preview-table';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/types';
import type { ImportDecisions } from '@/lib/import-selection';

const COIN_A: ImportCoinSummary = {
  id: 'coin-a',
  country: 'USA',
  denomination: 'Cent',
  year: 1950,
  mintMark: 'D',
  variety: '',
  name: 'Coin A',
  owned: false,
  status: 'approved',
};

function row(overrides: Partial<ImportPreviewRow> & Pick<ImportPreviewRow, 'line'>): ImportPreviewRow {
  return {
    values: ['1950', 'USA', 'Cent'],
    status: 'matched',
    reason: null,
    coin: COIN_A,
    candidates: [],
    alreadyOwned: false,
    duplicateOfLine: null,
    grade: null,
    parsed: null,
    ...overrides,
  };
}

function unmatchedRow(line: number): ImportPreviewRow {
  return row({
    line,
    status: 'unmatched',
    reason: 'no_such_coin',
    coin: null,
    parsed: {
      country: 'USA',
      countryRaw: 'USA',
      denomination: 'Cent',
      denominationRaw: 'Cent',
      year: 1960,
      mintMark: '',
      variety: '',
    },
  });
}

function warning(line: number, value: string): ImportPreviewWarning {
  return { line, code: 'grade_not_recognised', value };
}

function renderTable(
  rows: ImportPreviewRow[],
  options: {
    warnings?: ImportPreviewWarning[];
    decisions?: ImportDecisions;
    fallbackCurrency?: OwnershipCurrency;
    willChangeCoinIds?: ReadonlySet<string>;
  } = {},
) {
  return render(
    <ImportPreviewTable
      rows={rows}
      decisions={options.decisions ?? {}}
      onDecisionChange={vi.fn()}
      warnings={options.warnings}
      fallbackCurrency={options.fallbackCurrency}
      willChangeCoinIds={options.willChangeCoinIds}
    />,
  );
}

function rowEl(line: number): HTMLElement {
  return screen.getByTestId(`import-row-${line}`);
}

beforeEach(() => {
  localStorage.clear();
});

describe('ImportPreviewTable grade chip', () => {
  it('shows a chip with the grade code only on rows that have a grade', () => {
    renderTable([row({ line: 2, grade: 'VF' }), row({ line: 3, grade: null }), row({ line: 4, grade: 'AU' })]);

    const chip2 = within(rowEl(2)).getByTestId('import-row-grade');
    expect(chip2).toHaveTextContent(/^VF$/);
    expect(chip2).toHaveAttribute('data-grade', 'VF');
    expect(within(rowEl(3)).queryByTestId('import-row-grade')).not.toBeInTheDocument();
    const chip4 = within(rowEl(4)).getByTestId('import-row-grade');
    expect(chip4).toHaveTextContent(/^AU$/);
    expect(chip4).toHaveAttribute('data-grade', 'AU');
  });

  it('shows no chip at all when no row has a grade', () => {
    renderTable([row({ line: 2 }), row({ line: 3 })]);
    expect(screen.queryByTestId('import-row-grade')).not.toBeInTheDocument();
  });

  it('shows the chip whatever the row status (unmatched, invalid) and after a skip decision', () => {
    renderTable(
      [
        row({ line: 2, status: 'unmatched', reason: 'no_such_coin', coin: null, grade: 'G' }),
        row({ line: 3, status: 'invalid', reason: 'year_missing', coin: null, grade: 'UNC' }),
        row({ line: 4, grade: 'F' }),
      ],
      { decisions: { 4: { kind: 'skip' } } },
    );

    expect(within(rowEl(2)).getByTestId('import-row-grade')).toHaveTextContent(/^G$/);
    expect(within(rowEl(3)).getByTestId('import-row-grade')).toHaveTextContent(/^UNC$/);
    expect(within(rowEl(4)).getByTestId('import-row-grade')).toHaveTextContent(/^F$/);
  });

  it('shows the Spanish abbreviation when the language is Spanish', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
    render(
      <I18nProvider>
        <ImportPreviewTable
          rows={[row({ line: 2, grade: 'VF' }), row({ line: 3, grade: 'UNC' })]}
          decisions={{}}
          onDecisionChange={vi.fn()}
        />
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(within(rowEl(2)).getByTestId('import-row-grade')).toHaveTextContent(/^MBC$/);
    });
    expect(within(rowEl(2)).getByTestId('import-row-grade')).toHaveAttribute('data-grade', 'VF');
    expect(within(rowEl(3)).getByTestId('import-row-grade')).toHaveTextContent(/^SC$/);
  });
});

describe('ImportPreviewTable grade warning flag', () => {
  it('shows the flag only on the rows whose line has a warning', () => {
    renderTable([row({ line: 2 }), row({ line: 3 }), row({ line: 4 })], { warnings: [warning(3, 'shiny')] });

    expect(within(rowEl(2)).queryByTestId('import-row-grade-warning')).not.toBeInTheDocument();
    expect(within(rowEl(3)).getByTestId('import-row-grade-warning')).toHaveTextContent('Grade not recognised');
    expect(within(rowEl(4)).queryByTestId('import-row-grade-warning')).not.toBeInTheDocument();
  });

  it('flags every line that has a warning', () => {
    renderTable([row({ line: 2 }), row({ line: 3 }), row({ line: 4 })], {
      warnings: [warning(2, 'AG'), warning(4, 'MS-65')],
    });

    expect(within(rowEl(2)).getByTestId('import-row-grade-warning')).toBeInTheDocument();
    expect(within(rowEl(3)).queryByTestId('import-row-grade-warning')).not.toBeInTheDocument();
    expect(within(rowEl(4)).getByTestId('import-row-grade-warning')).toBeInTheDocument();
  });

  it('shows no flag when warnings is omitted or empty', () => {
    const { unmount } = renderTable([row({ line: 2 })]);
    expect(screen.queryByTestId('import-row-grade-warning')).not.toBeInTheDocument();
    unmount();
    renderTable([row({ line: 2 })], { warnings: [] });
    expect(screen.queryByTestId('import-row-grade-warning')).not.toBeInTheDocument();
  });

  it('does not change the status text or data-status of a warned row', () => {
    renderTable([row({ line: 2, grade: null }), row({ line: 3, grade: null })], { warnings: [warning(3, 'shiny')] });

    expect(rowEl(3)).toHaveAttribute('data-status', 'matched');
    expect(within(rowEl(3)).getByTestId('import-row-status')).toHaveTextContent('Matched');
    expect(within(rowEl(3)).getByTestId('import-row-status').textContent).toBe(
      within(rowEl(2)).getByTestId('import-row-status').textContent,
    );
    // an unrecognised value has no grade, so no chip next to the flag
    expect(within(rowEl(3)).queryByTestId('import-row-grade')).not.toBeInTheDocument();
  });

  it('shows the flag on unmatched rows and on rows the user skipped', () => {
    renderTable(
      [
        row({ line: 2, status: 'unmatched', reason: 'no_such_coin', coin: null }),
        row({ line: 3 }),
      ],
      { warnings: [warning(2, 'AG'), warning(3, 'Proof')], decisions: { 3: { kind: 'skip' } } },
    );

    expect(within(rowEl(2)).getByTestId('import-row-grade-warning')).toBeInTheDocument();
    expect(rowEl(2)).toHaveAttribute('data-status', 'unmatched');
    expect(within(rowEl(3)).getByTestId('import-row-grade-warning')).toBeInTheDocument();
    expect(rowEl(3)).toHaveAttribute('data-decision', 'skip');
  });

  it('shows the Spanish text when the language is Spanish', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
    render(
      <I18nProvider>
        <ImportPreviewTable
          rows={[row({ line: 2 })]}
          decisions={{}}
          onDecisionChange={vi.fn()}
          warnings={[warning(2, 'shiny')]}
        />
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(within(rowEl(2)).getByTestId('import-row-grade-warning')).toHaveTextContent('Conservación no reconocida');
    });
  });
});

describe('ImportPreviewTable rows not in the catalog', () => {
  it('replaces the reason with the step 2 hint and keeps Find in catalog and Skip', () => {
    renderTable([unmatchedRow(2), row({ line: 3, status: 'invalid', reason: 'year_missing', coin: null })]);

    expect(within(rowEl(2)).getByTestId('import-row-status')).toHaveTextContent('Not in catalog');
    expect(within(rowEl(2)).getByTestId('import-row-add-in-step2')).toHaveTextContent('Add it in step 2');
    expect(within(rowEl(2)).queryByTestId('import-row-reason')).not.toBeInTheDocument();
    expect(within(rowEl(2)).getByTestId('import-row-search-toggle')).toBeInTheDocument();
    expect(within(rowEl(2)).getByTestId('import-row-skip')).toBeInTheDocument();
    expect(within(rowEl(3)).getByTestId('import-row-reason')).toBeInTheDocument();
    expect(within(rowEl(3)).queryByTestId('import-row-add-in-step2')).not.toBeInTheDocument();
  });

  it('drops the hint once the row is skipped or resolved', () => {
    renderTable([unmatchedRow(2), unmatchedRow(3)], {
      decisions: { 2: { kind: 'skip' }, 3: { kind: 'pick', coin: COIN_A } },
    });

    expect(screen.queryByTestId('import-row-add-in-step2')).not.toBeInTheDocument();
  });
});

describe('ImportPreviewTable own submission flag', () => {
  const PENDING: ImportCoinSummary = { ...COIN_A, id: 'coin-pending', status: 'pending' };

  it('flags a matched or picked pending coin, and no approved one', () => {
    renderTable([row({ line: 2, coin: PENDING }), row({ line: 3 }), unmatchedRow(4)], {
      decisions: { 4: { kind: 'pick', coin: PENDING } },
    });

    expect(within(rowEl(2)).getByTestId('import-row-flag-own-submission')).toHaveTextContent(
      'Your submission, waiting for review',
    );
    expect(within(rowEl(4)).getByTestId('import-row-flag-own-submission')).toBeInTheDocument();
    expect(within(rowEl(3)).queryByTestId('import-row-flag-own-submission')).not.toBeInTheDocument();
  });

  it('shows no flag on a skipped row and the Spanish text in Spanish', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
    render(
      <I18nProvider>
        <ImportPreviewTable
          rows={[row({ line: 2, coin: PENDING }), row({ line: 3, coin: PENDING })]}
          decisions={{ 3: { kind: 'skip' } }}
          onDecisionChange={vi.fn()}
        />
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(within(rowEl(2)).getByTestId('import-row-flag-own-submission')).toHaveTextContent(
        'Tu envío, pendiente de revisión',
      );
    });
    expect(within(rowEl(3)).queryByTestId('import-row-flag-own-submission')).not.toBeInTheDocument();
  });
});

describe('ImportPreviewTable details (run_20261212_220243, criteria 21 and 23)', () => {
  const NONE: ImportRowDetails = { quantity: null, pricePaid: null, currency: null, note: null };
  const withDetails = (line: number, details: Partial<ImportRowDetails>, over: Partial<ImportPreviewRow> = {}) =>
    row({ line, details: { ...NONE, ...details }, ...over });

  it('shows ×N for copies, also ×1, and nothing for a blank cell', () => {
    renderTable([
      withDetails(2, { quantity: 3 }),
      withDetails(3, { quantity: 1 }),
      withDetails(4, { quantity: null }),
    ]);

    expect(within(rowEl(2)).getByTestId('import-row-copies')).toHaveTextContent('×3');
    expect(within(rowEl(3)).getByTestId('import-row-copies')).toHaveTextContent('×1');
    expect(within(rowEl(4)).queryByTestId('import-row-copies')).not.toBeInTheDocument();
  });

  it('shows the price formatted with its currency', () => {
    renderTable([
      withDetails(2, { pricePaid: '1450.00', currency: 'EUR' }),
      withDetails(3, { pricePaid: '12.50', currency: 'GBP' }),
    ]);

    expect(within(rowEl(2)).getByTestId('import-row-price')).toHaveTextContent('€1,450.00');
    expect(within(rowEl(3)).getByTestId('import-row-price')).toHaveTextContent('£12.50');
  });

  it('formats a price with no currency in the fallback currency, USD by default', () => {
    const { unmount } = renderTable([withDetails(2, { pricePaid: '5.00', currency: null })]);
    expect(within(rowEl(2)).getByTestId('import-row-price')).toHaveTextContent('$5.00');
    unmount();

    renderTable([withDetails(2, { pricePaid: '5.00', currency: null })], { fallbackCurrency: 'GBP' });
    expect(within(rowEl(2)).getByTestId('import-row-price')).toHaveTextContent('£5.00');
  });

  it('a price in the file wins over the fallback currency', () => {
    renderTable([withDetails(2, { pricePaid: '5.00', currency: 'EUR' })], { fallbackCurrency: 'GBP' });
    expect(within(rowEl(2)).getByTestId('import-row-price')).toHaveTextContent('€5.00');
  });

  it('shows a note mark for a note, never the note text', () => {
    renderTable([withDetails(2, { note: 'secret words' }), withDetails(3, { note: null })]);

    expect(within(rowEl(2)).getByTestId('import-row-note')).toBeInTheDocument();
    expect(within(rowEl(2)).getByTestId('import-row-note')).toHaveAttribute('aria-label', 'Has a note');
    expect(rowEl(2).textContent).not.toContain('secret words');
    expect(within(rowEl(3)).queryByTestId('import-row-note')).not.toBeInTheDocument();
  });

  it('shows no values for rows without a details key (no detail column mapped)', () => {
    renderTable([row({ line: 2 }), row({ line: 3 })]);

    expect(screen.queryByTestId('import-row-copies')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-row-price')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-row-note')).not.toBeInTheDocument();
  });

  it('shows the values on unmatched and skipped rows too', () => {
    renderTable([{ ...unmatchedRow(2), details: { ...NONE, quantity: 2 } }, withDetails(3, { quantity: 4 })], {
      decisions: { 3: { kind: 'skip' } },
    });

    expect(within(rowEl(2)).getByTestId('import-row-copies')).toHaveTextContent('×2');
    expect(within(rowEl(3)).getByTestId('import-row-copies')).toHaveTextContent('×4');
  });

  describe('Will change flag', () => {
    it('shows it on rows whose effective coin is in the set, and only those', () => {
      const other: ImportCoinSummary = { ...COIN_A, id: 'coin-b' };
      renderTable([row({ line: 2 }), row({ line: 3, coin: other })], { willChangeCoinIds: new Set(['coin-a']) });

      expect(within(rowEl(2)).getByTestId('import-row-flag-will-change')).toHaveTextContent('Will change');
      expect(within(rowEl(3)).queryByTestId('import-row-flag-will-change')).not.toBeInTheDocument();
    });

    it('follows the row choices: a picked coin counts, a skipped row does not', () => {
      const picked: ImportCoinSummary = { ...COIN_A, id: 'coin-picked' };
      renderTable([unmatchedRow(2), row({ line: 3 })], {
        decisions: { 2: { kind: 'pick', coin: picked }, 3: { kind: 'skip' } },
        willChangeCoinIds: new Set(['coin-picked', 'coin-a']),
      });

      expect(within(rowEl(2)).getByTestId('import-row-flag-will-change')).toBeInTheDocument();
      expect(within(rowEl(3)).queryByTestId('import-row-flag-will-change')).not.toBeInTheDocument();
    });

    it('shows no flag without the prop, or with an empty set', () => {
      const { unmount } = renderTable([row({ line: 2 })]);
      expect(screen.queryByTestId('import-row-flag-will-change')).not.toBeInTheDocument();
      unmount();

      renderTable([row({ line: 2 })], { willChangeCoinIds: new Set() });
      expect(screen.queryByTestId('import-row-flag-will-change')).not.toBeInTheDocument();
    });

    it('is Spanish in Spanish', async () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
      render(
        <I18nProvider>
          <ImportPreviewTable
            rows={[row({ line: 2 })]}
            decisions={{}}
            onDecisionChange={vi.fn()}
            willChangeCoinIds={new Set(['coin-a'])}
          />
        </I18nProvider>,
      );
      await waitFor(() => {
        expect(within(rowEl(2)).getByTestId('import-row-flag-will-change')).toHaveTextContent('Cambiará');
      });
    });
  });

  describe('warnings by code', () => {
    const detail = (line: number, code: ImportPreviewWarning['code'], value: string): ImportPreviewWarning => ({
      line,
      code,
      value,
    });

    it('shows one detail-warning mark per detail warning of the line, and none on other lines', () => {
      renderTable([row({ line: 2 }), row({ line: 3 })], {
        warnings: [detail(2, 'copies_not_recognised', 'two'), detail(2, 'price_not_recognised', 'zł 5')],
      });

      expect(within(rowEl(2)).getAllByTestId('import-row-detail-warning')).toHaveLength(2);
      expect(within(rowEl(3)).queryByTestId('import-row-detail-warning')).not.toBeInTheDocument();
    });

    it('names the reason of each detail warning', () => {
      renderTable([row({ line: 2 })], {
        warnings: [detail(2, 'copies_not_recognised', 'two'), detail(2, 'note_too_long', '')],
      });
      const marks = within(rowEl(2)).getAllByTestId('import-row-detail-warning');

      expect(marks[0]).toHaveTextContent('Copies not recognised');
      expect(marks[1]).toHaveTextContent('Note longer than 1,000 characters');
    });

    it('keeps the grade flag for grade warnings only, and the detail mark for detail warnings only', () => {
      renderTable([row({ line: 2 }), row({ line: 3 })], {
        warnings: [warning(2, 'shiny'), detail(3, 'currency_not_recognised', 'euro')],
      });

      expect(within(rowEl(2)).getByTestId('import-row-grade-warning')).toBeInTheDocument();
      expect(within(rowEl(2)).queryByTestId('import-row-detail-warning')).not.toBeInTheDocument();
      expect(within(rowEl(3)).queryByTestId('import-row-grade-warning')).not.toBeInTheDocument();
      expect(within(rowEl(3)).getByTestId('import-row-detail-warning')).toHaveTextContent('Currency not recognised');
    });
  });
});
