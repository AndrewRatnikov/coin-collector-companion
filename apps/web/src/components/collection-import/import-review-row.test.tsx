/**
 * Tests for: ImportReviewRow (the row behaviour moved from ImportPreviewTable; its row tests moved here)
 * Contract source: runs/run_20261225_123215/plan.md § Approach §6 and § Interface Contract
 *                  (Component: ImportReviewRow)
 * Covers criteria: #24, #41
 *
 * CONTRACT_GAP: none.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ImportCoinSummary,
  ImportPreviewRow,
  ImportPreviewWarning,
  ImportRowDetails,
  OwnershipCurrency,
} from '@coin-collector/shared';
import { ImportReviewRow } from '@/components/collection-import/import-review-row';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/types';
import type { RowDecision } from '@/lib/import-selection';

const COIN: ImportCoinSummary = {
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

function row(overrides: Partial<ImportPreviewRow> = {}): ImportPreviewRow {
  return {
    line: 2,
    values: ['1950', 'USA', 'Cent'],
    status: 'matched',
    reason: null,
    coin: COIN,
    candidates: [],
    alreadyOwned: false,
    duplicateOfLine: null,
    grade: null,
    parsed: null,
    ...overrides,
  };
}

const unmatched = (overrides: Partial<ImportPreviewRow> = {}) =>
  row({ status: 'unmatched', reason: 'no_such_coin', coin: null, ...overrides });
const invalid = (overrides: Partial<ImportPreviewRow> = {}) =>
  row({ status: 'invalid', reason: 'year_missing', coin: null, ...overrides });

interface Options {
  decision?: RowDecision;
  hasGradeWarning?: boolean;
  detailWarnings?: ImportPreviewWarning[];
  fallbackCurrency?: OwnershipCurrency;
  willChange?: boolean;
}

function element(value: ImportPreviewRow, options: Options, onDecisionChange: (line: number, d: RowDecision) => void) {
  return (
    <ImportReviewRow
      row={value}
      decision={options.decision ?? { kind: 'auto' }}
      onDecisionChange={onDecisionChange}
      hasGradeWarning={options.hasGradeWarning ?? false}
      detailWarnings={options.detailWarnings ?? []}
      fallbackCurrency={options.fallbackCurrency ?? 'USD'}
      willChange={options.willChange ?? false}
    />
  );
}

function renderRow(value: ImportPreviewRow, options: Options = {}) {
  const onDecisionChange = vi.fn<(line: number, decision: RowDecision) => void>();
  const view = render(element(value, options, onDecisionChange));
  return { ...view, onDecisionChange, user: userEvent.setup() };
}

const get = (testId: string) => screen.getByTestId(testId);
const query = (testId: string) => screen.queryByTestId(testId);

beforeEach(() => {
  localStorage.clear();
});

describe('ImportReviewRow basics', () => {
  it('shows line, status word, values and coin, with data attributes', () => {
    renderRow(row({ line: 7 }));

    expect(get('import-row')).toHaveAttribute('data-line', '7');
    expect(get('import-row')).toHaveAttribute('data-status', 'matched');
    expect(get('import-row')).toHaveAttribute('data-decision', 'auto');
    expect(get('import-row')).toHaveTextContent('7');
    expect(get('import-row-status')).toHaveTextContent('Matched');
    expect(get('import-row-values')).toHaveTextContent('1950 · USA · Cent');
    expect(get('import-row-coin')).toHaveTextContent('USA Cent (1950 D)');
    expect(query('import-row-search-toggle')).not.toBeInTheDocument();
    expect(query('import-row-reset')).not.toBeInTheDocument();
  });

  it('shows the already owned and duplicate flags', () => {
    renderRow(row({ coin: { ...COIN, owned: true }, alreadyOwned: true, duplicateOfLine: 9 }));

    expect(get('import-row-flag-owned')).toBeInTheDocument();
    expect(get('import-row-flag-duplicate')).toHaveTextContent('Duplicate in file (9)');
  });

  it('replaces the reason with the step 2 hint on unmatched rows, keeping it on invalid ones', () => {
    const first = renderRow(unmatched());
    expect(get('import-row-add-in-step2')).toHaveTextContent('Add it in step 2');
    expect(query('import-row-reason')).not.toBeInTheDocument();
    expect(get('import-row-search-toggle')).toBeInTheDocument();
    first.unmount();

    renderRow(invalid());
    expect(get('import-row-reason')).toHaveTextContent('Year is missing');
    expect(query('import-row-add-in-step2')).not.toBeInTheDocument();
    expect(get('import-row-search-toggle')).toBeInTheDocument();
  });

  it('flags a pending own submission, and not an approved coin', () => {
    const first = renderRow(row({ coin: { ...COIN, status: 'pending' } }));
    expect(get('import-row-flag-own-submission')).toHaveTextContent('Your submission, waiting for review');
    first.unmount();
    renderRow(row());
    expect(query('import-row-flag-own-submission')).not.toBeInTheDocument();
  });

  it.each(['VF', 'AU'] as const)('shows the grade chip %s', (grade) => {
    renderRow(row({ grade }));

    expect(get('import-row-grade')).toHaveTextContent(new RegExp(`^${grade}$`));
    expect(get('import-row-grade')).toHaveAttribute('data-grade', grade);
  });

  it('shows the grade warning only when told to', () => {
    const first = renderRow(row(), { hasGradeWarning: true });
    expect(get('import-row-grade-warning')).toHaveTextContent('Grade not recognised');
    expect(query('import-row-grade')).not.toBeInTheDocument();
    first.unmount();
    renderRow(row());
    expect(query('import-row-grade-warning')).not.toBeInTheDocument();
  });

  it('marks Will change only when told to', () => {
    const first = renderRow(row(), { willChange: true });
    expect(get('import-row-flag-will-change')).toHaveTextContent('Will change');
    first.unmount();
    renderRow(row());
    expect(query('import-row-flag-will-change')).not.toBeInTheDocument();
  });

  it('names each detail warning', () => {
    renderRow(row(), {
      detailWarnings: [
        { line: 2, code: 'copies_not_recognised', value: 'two' },
        { line: 2, code: 'note_too_long', value: '' },
      ],
    });

    const marks = screen.getAllByTestId('import-row-detail-warning');
    expect(marks).toHaveLength(2);
    expect(marks[0]).toHaveTextContent('Copies not recognised');
    expect(marks[1]).toHaveTextContent('Note longer than 1,000 characters');
  });
});

describe('ImportReviewRow details', () => {
  const details = (value: Partial<ImportRowDetails>) => ({
    details: { quantity: null, pricePaid: null, currency: null, note: null, ...value },
  });

  it.each([3, 1])('shows ×%i copies', (quantity) => {
    renderRow(row(details({ quantity })));
    expect(get('import-row-copies')).toHaveTextContent(`×${quantity}`);
  });

  it.each<[string | null, OwnershipCurrency | null, OwnershipCurrency, string]>([
    ['1450.00', 'EUR', 'USD', '€1,450.00'],
    ['5.00', null, 'USD', '$5.00'],
    ['5.00', null, 'GBP', '£5.00'],
    ['5.00', 'EUR', 'GBP', '€5.00'],
  ])('formats price %s %s with fallback %s', (pricePaid, currency, fallbackCurrency, expected) => {
    renderRow(row(details({ pricePaid, currency })), { fallbackCurrency });
    expect(get('import-row-price')).toHaveTextContent(expected);
  });

  it('shows a note mark, never the note text', () => {
    renderRow(row(details({ note: 'secret words' })));

    expect(get('import-row-note')).toHaveAttribute('aria-label', 'Has a note');
    expect(get('import-row').textContent).not.toContain('secret words');
  });

  it('shows none of them without details', () => {
    renderRow(row());

    expect(query('import-row-copies')).not.toBeInTheDocument();
    expect(query('import-row-price')).not.toBeInTheDocument();
    expect(query('import-row-note')).not.toBeInTheDocument();
  });
});

describe('ImportReviewRow decisions', () => {
  it('skips', async () => {
    const { user, onDecisionChange } = renderRow(row({ line: 4 }));

    await user.click(get('import-row-skip'));

    expect(onDecisionChange).toHaveBeenCalledWith(4, { kind: 'skip' });
  });

  it('a skipped row says Skipped, hides coin and flags, and undoes to auto', async () => {
    const { user, onDecisionChange } = renderRow(row({ line: 4, duplicateOfLine: 2, grade: 'F' }), {
      decision: { kind: 'skip' },
    });

    expect(get('import-row-status')).toHaveTextContent('Skipped');
    expect(query('import-row-coin')).not.toBeInTheDocument();
    expect(query('import-row-flag-duplicate')).not.toBeInTheDocument();
    expect(query('import-row-skip')).not.toBeInTheDocument();
    expect(get('import-row-grade')).toHaveTextContent(/^F$/);
    await user.click(get('import-row-reset'));

    expect(onDecisionChange).toHaveBeenCalledWith(4, { kind: 'auto' });
  });

  it('a picked row says Resolved, shows the coin and keeps Skip and Undo', () => {
    renderRow(unmatched(), { decision: { kind: 'pick', coin: COIN } });

    expect(get('import-row-status')).toHaveTextContent('Resolved');
    expect(get('import-row-coin')).toHaveTextContent('USA Cent (1950 D)');
    expect(query('import-row-add-in-step2')).not.toBeInTheDocument();
    expect(query('import-row-search-toggle')).not.toBeInTheDocument();
    expect(get('import-row-skip')).toBeInTheDocument();
    expect(get('import-row-reset')).toBeInTheDocument();
  });

  it('opens Find in catalog prefilled with the year from the values, and cancels', async () => {
    const { user } = renderRow(unmatched({ values: ['1960', 'USA', 'Cent'] }));

    await user.click(get('import-row-search-toggle'));
    expect(get('import-row-search-toggle')).toHaveAttribute('aria-expanded', 'true');
    expect(get('coin-search-year')).toHaveValue('1960');
    await user.click(get('coin-search-cancel'));

    expect(query('coin-search-picker')).not.toBeInTheDocument();
  });
});

describe('ImportReviewRow in Spanish', () => {
  it('translates the flags and grade', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
    render(
      <I18nProvider>
        {element(row({ grade: 'VF', coin: { ...COIN, status: 'pending' } }), { hasGradeWarning: true, willChange: true }, vi.fn())}
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(get('import-row-flag-will-change')).toHaveTextContent('Cambiará');
    });
    expect(get('import-row-grade')).toHaveTextContent(/^MBC$/);
    expect(get('import-row-grade-warning')).toHaveTextContent('Conservación no reconocida');
    expect(get('import-row-flag-own-submission')).toHaveTextContent('Tu envío, pendiente de revisión');
  });
});
