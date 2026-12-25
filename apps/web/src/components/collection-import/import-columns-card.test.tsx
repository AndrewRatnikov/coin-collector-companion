/**
 * Tests for: ImportColumnsCard (replaces ImportMappingForm; its tests moved here)
 * Contract source: runs/run_20261225_123215/plan.md § Approach §6 and § Interface Contract (Component: ImportColumnsCard)
 * Covers criteria: #15, #16, #17, #18, #37, #41
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ImportColumnMapping, ImportPreviewRow, OwnershipCurrency } from '@coin-collector/shared';
import { ImportColumnsCard } from '@/components/collection-import/import-columns-card';
import type { MessageKey } from '@/lib/i18n/locales/en';

const HEADERS = ['Year', 'Country', 'Denomination', 'Mint', 'Notes'];
const COMPLETE: ImportColumnMapping = { year: 0, country: 1, denomination: 2 };

function row(line: number, values: string[]): ImportPreviewRow {
  return {
    line,
    values,
    status: 'matched',
    reason: null,
    coin: null,
    candidates: [],
    alreadyOwned: false,
    duplicateOfLine: null,
    grade: null,
    parsed: null,
  };
}

const ROWS = [
  row(2, ['1950', 'USA', 'Cent', '', 'first note']),
  row(3, ['1951', 'Peru', 'Sol', '', 'second note']),
  row(4, ['1952', 'Chile', 'Peso', '', 'third note']),
  row(5, ['1953', 'Cuba', 'Dime', '', 'fourth note']),
];

interface Options {
  mapping?: ImportColumnMapping;
  headers?: string[];
  rows?: ImportPreviewRow[];
  isDesktop?: boolean;
  applying?: boolean;
  error?: MessageKey | null;
  defaultCurrency?: OwnershipCurrency;
  onDefaultCurrencyChange?: (currency: OwnershipCurrency) => void;
}

function element({ mapping = COMPLETE, headers = HEADERS, rows = ROWS, isDesktop = true, applying = false, error = null, ...currency }: Options, onApply: (mapping: ImportColumnMapping) => void) {
  return (
    <ImportColumnsCard
      headers={headers}
      rows={rows}
      mapping={mapping}
      onApply={onApply}
      applying={applying}
      error={error}
      isDesktop={isDesktop}
      {...currency}
    />
  );
}

function renderCard(options: Options = {}) {
  const onApply = vi.fn<(mapping: ImportColumnMapping) => void>();
  const view = render(element(options, onApply));
  return { ...view, onApply, user: userEvent.setup() };
}

type User = ReturnType<typeof userEvent.setup>;

function selectOf(testId: string): HTMLSelectElement {
  const found = screen.getByTestId(testId);
  if (!(found instanceof HTMLSelectElement)) throw new Error(`${testId} is not a select`);
  return found;
}

/** Opens a closed (complete) card and reveals the unmapped optional fields. */
async function openAll(user: User) {
  const toggle = screen.queryByTestId('import-columns-toggle');
  if (toggle && toggle.getAttribute('aria-expanded') === 'false') await user.click(toggle);
  const more = screen.queryByTestId('import-columns-more-fields');
  if (more) await user.click(more);
}

const fieldRows = () => screen.getAllByTestId('import-columns-field').map((el) => el.getAttribute('data-field'));

function fieldRow(field: string): HTMLElement {
  const found = screen.getAllByTestId('import-columns-field').find((el) => el.getAttribute('data-field') === field);
  if (!found) throw new Error(`no field row ${field}`);
  return found;
}

describe('complete mapping: the short line', () => {
  it('shows the status, a closed Change columns button and no selects', () => {
    renderCard();

    expect(screen.getByTestId('import-columns-status')).toHaveTextContent('✓ All needed columns found');
    const toggle = screen.getByTestId('import-columns-toggle');
    expect(toggle).toHaveTextContent('Change columns');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('heading', { name: /Columns/ })).toContainElement(toggle);
    expect(screen.queryByTestId('import-mapping-year')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-columns-missing-alert')).not.toBeInTheDocument();
  });

  it('lists the mapped fields in field order with two values each', () => {
    renderCard({ mapping: { note: 4, denomination: 2, country: 1, year: 0 } });

    const fields = screen.getAllByTestId('import-columns-summary-field');
    expect(fields.map((el) => el.getAttribute('data-field'))).toEqual(['year', 'country', 'denomination', 'note']);
    expect(fields[1]).toHaveTextContent('Country');
    expect(fields[1]).toHaveTextContent('USA');
    expect(fields[1]).toHaveTextContent('Peru');
    expect(fields[1]).not.toHaveTextContent('Chile');
    expect(screen.queryByTestId('import-columns-more-optional')).not.toBeInTheDocument();
  });

  it('shows four fields on a phone, then "+{n} optional", with the short labels', () => {
    renderCard({ isDesktop: false, mapping: { ...COMPLETE, mintMark: 3, note: 4 } });

    expect(screen.getAllByTestId('import-columns-summary-field')).toHaveLength(4);
    expect(screen.getByTestId('import-columns-more-optional')).toHaveTextContent('+1 optional');
    expect(screen.getByTestId('import-columns-status')).toHaveTextContent('All needed found');
    expect(screen.getByTestId('import-columns-toggle')).toHaveTextContent(/^Change$/);
  });

  it('opens with Change columns and closes without applying, dropping the draft', async () => {
    const { user, onApply } = renderCard();
    const toggle = screen.getByTestId('import-columns-toggle');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.selectOptions(selectOf('import-mapping-year'), '4');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);

    expect(selectOf('import-mapping-year').value).toBe('0');
    expect(onApply).not.toHaveBeenCalled();
  });
});

describe('open card: selects', () => {
  it('has one select per field once the optional ones are shown', async () => {
    const { user } = renderCard();
    await openAll(user);

    expect(fieldRows()).toHaveLength(11);
    for (const slug of ['year', 'country', 'denomination', 'mint-mark', 'variety', 'combined', 'grade', 'copies', 'total-paid', 'currency', 'note']) {
      const options = within(selectOf(`import-mapping-${slug}`)).getAllByRole('option');
      expect(options.map((o) => o.getAttribute('value'))).toEqual(['', '0', '1', '2', '3', '4']);
      expect(options[0]).toHaveTextContent('Not mapped');
      expect(options.slice(1).map((o) => o.textContent)).toEqual(HEADERS);
    }
    expect(screen.getByLabelText('Grade (optional)')).toBe(selectOf('import-mapping-grade'));
    expect(screen.getByLabelText('Private note (optional)')).toBe(selectOf('import-mapping-note'));
  });

  it('selects the mapped column of each field', async () => {
    const { user } = renderCard({ mapping: { combined: 4, country: 0, denomination: 1, variety: 2, grade: 3 } });
    await openAll(user);

    expect(selectOf('import-mapping-combined').value).toBe('4');
    expect(selectOf('import-mapping-country').value).toBe('0');
    expect(selectOf('import-mapping-variety').value).toBe('2');
    expect(selectOf('import-mapping-grade').value).toBe('3');
    expect(selectOf('import-mapping-year').value).toBe('');
  });

  it('hides unmapped optional fields behind "Show {n} more fields"', async () => {
    const { user } = renderCard({ mapping: { ...COMPLETE, note: 4 } });
    await user.click(screen.getByTestId('import-columns-toggle'));

    expect(fieldRows()).toEqual(['year', 'country', 'denomination', 'note']);
    const more = screen.getByTestId('import-columns-more-fields');
    expect(more).toHaveTextContent('Show 7 more fields');
    await user.click(more);

    expect(fieldRows()).toHaveLength(11);
  });

  it('uses the singular when one field is hidden', async () => {
    const all: ImportColumnMapping = {
      year: 0, country: 1, denomination: 2, mintMark: 3, variety: 4, combined: 5,
      grade: 6, copies: 7, totalPaid: 8, currency: 9,
    };
    const { user } = renderCard({ mapping: all, headers: Array.from({ length: 11 }, (_, i) => `H${i}`) });
    await user.click(screen.getByTestId('import-columns-toggle'));

    expect(screen.getByTestId('import-columns-more-fields')).toHaveTextContent('Show 1 more field');
  });

  it('lists unused columns with three values each', async () => {
    const { user } = renderCard();
    await user.click(screen.getByTestId('import-columns-toggle'));

    expect(screen.getByTestId('import-columns-unused')).toHaveTextContent('Also in your file, not used:');
    const unused = screen.getAllByTestId('import-columns-unused-column');
    expect(unused).toHaveLength(2);
    expect(unused[0]).toHaveTextContent('Mint');
    expect(unused[0]).toHaveTextContent('(blank)');
    expect(unused[1]).toHaveTextContent('Notes');
    expect(unused[1]).toHaveTextContent('third note');
    expect(unused[1]).not.toHaveTextContent('fourth note');
  });
});

describe('incomplete mapping', () => {
  it('is open by itself with no Change button and names the missing field', () => {
    renderCard({ mapping: { year: 0, country: 1 } });

    expect(screen.queryByTestId('import-columns-toggle')).not.toBeInTheDocument();
    expect(screen.getByTestId('import-columns-table')).toBeInTheDocument();
    expect(screen.getByTestId('import-columns-status')).toHaveTextContent('! 1 needed');
    const alert = screen.getByTestId('import-columns-missing-alert');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent(
      'Still needed: Denomination. Choose the column that holds it. Rows are matched once it is set.',
    );
    expect(screen.getByTestId('import-columns-rows-after')).toHaveTextContent(
      'Your rows show here once the needed columns are set.',
    );
  });

  it.each<[ImportColumnMapping, string, string]>([
    [{ year: 0 }, 'Still needed: Country and Denomination. Choose the columns that hold them.', '! 2 needed'],
    [{ country: 1, denomination: 2 }, 'Still needed: Year or Coin. Choose the column that holds it.', '! 1 needed'],
    [{}, 'Year or Coin', '! 3 needed'],
  ])('says what %j still needs', (mapping, message, status) => {
    renderCard({ mapping });

    expect(screen.getByTestId('import-columns-missing-alert')).toHaveTextContent(message);
    expect(screen.getByTestId('import-columns-status')).toHaveTextContent(status);
  });

  it('marks fields found or needed in words, listing both Year and Coin while neither is mapped', () => {
    renderCard({ mapping: { country: 1 } });

    expect(fieldRows()).toEqual(['year', 'country', 'denomination', 'combined']);
    const status = (field: string) => within(fieldRow(field)).getByTestId('import-columns-field-status');
    expect(status('country')).toHaveTextContent('✓ Found');
    for (const field of ['year', 'denomination', 'combined']) expect(status(field)).toHaveTextContent('! Needed');
    expect(selectOf('import-mapping-denomination').className).toMatch(/danger/);
    expect(selectOf('import-mapping-country').className).not.toMatch(/danger/);
  });

  it('shows up to three values of the selected column, following the select, "(blank)" when empty', async () => {
    const { user } = renderCard({ mapping: { country: 1 } });
    const values = () => within(fieldRow('denomination')).getByTestId('import-columns-field-values');

    await user.selectOptions(selectOf('import-mapping-denomination'), '2');
    expect(within(values()).getByText('Cent')).toBeInTheDocument();
    expect(within(values()).getByText('Sol')).toBeInTheDocument();
    expect(within(values()).getByText('Peso')).toBeInTheDocument();
    expect(within(values()).queryByText('Dime')).not.toBeInTheDocument();

    await user.selectOptions(selectOf('import-mapping-denomination'), '3');
    expect(values()).toHaveTextContent('(blank)');
  });

  it('cuts long values and renders markup as text', () => {
    const { container } = renderCard({
      mapping: { country: 0 },
      headers: ['a'],
      rows: [row(2, ['<b>bold</b>']), row(3, ['abcdefghijklmnopqrstuvwxyz'])],
    });

    const values = within(fieldRow('country')).getByTestId('import-columns-field-values');
    expect(values).toHaveTextContent('<b>bold</b>');
    expect(values).toHaveTextContent('abcdefghijklmnopqrstuvwx…');
    expect(container.querySelector('b')).toBeNull();
  });
});

describe('Use these columns', () => {
  it.each<[ImportColumnMapping, boolean]>([
    [{ year: 0, country: 1 }, false],
    [{ country: 1, denomination: 2 }, false],
    [{ copies: 3, note: 4 }, false],
    [{ grade: 4 }, false],
  ])('is disabled for %j', (mapping, enabled) => {
    renderCard({ mapping });

    expect(screen.getByTestId('import-columns-use').hasAttribute('disabled')).toBe(!enabled);
  });

  it('accepts the combined column in place of the year', async () => {
    const { user, onApply } = renderCard({ mapping: { country: 1, denomination: 2 } });

    await user.selectOptions(selectOf('import-mapping-combined'), '0');
    await user.click(screen.getByTestId('import-columns-use'));

    expect(onApply).toHaveBeenCalledWith({ combined: 0, country: 1, denomination: 2 });
  });

  it('enables once the needed columns are set and sends only mapped fields as numbers', async () => {
    const { user, onApply } = renderCard({ mapping: { year: 0 } });
    const use = screen.getByTestId('import-columns-use');
    expect(use).toHaveTextContent('Use these columns');

    await user.selectOptions(selectOf('import-mapping-country'), '1');
    expect(use).toBeDisabled();
    await user.selectOptions(selectOf('import-mapping-denomination'), '2');
    await user.click(use);

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith({ year: 0, country: 1, denomination: 2 });
  });

  it('sends the edited draft, including optional columns and leaving out unmapped ones', async () => {
    const { user, onApply } = renderCard({ mapping: { ...COMPLETE, variety: 4 } });
    await openAll(user);

    await user.selectOptions(selectOf('import-mapping-variety'), '');
    await user.selectOptions(selectOf('import-mapping-year'), '4');
    await user.selectOptions(selectOf('import-mapping-grade'), '4');
    await user.selectOptions(selectOf('import-mapping-total-paid'), '3');
    await user.click(screen.getByTestId('import-columns-use'));

    expect(onApply).toHaveBeenCalledWith({ year: 4, country: 1, denomination: 2, grade: 4, totalPaid: 3 });
  });

  it('is disabled again when a needed column is unmapped', async () => {
    const { user } = renderCard();
    await openAll(user);

    await user.selectOptions(selectOf('import-mapping-country'), '');

    expect(screen.getByTestId('import-columns-use')).toBeDisabled();
  });

  it('is disabled while the file is being read again', async () => {
    const { user } = renderCard({ applying: true });
    await user.click(screen.getByTestId('import-columns-toggle'));

    expect(screen.getByTestId('import-columns-use')).toBeDisabled();
  });

  it('shows a re-read error as an alert', () => {
    renderCard({ error: 'import.error.invalidMapping' });

    const alert = screen.getByTestId('import-columns-error');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent('The column mapping is not valid.');
  });
});

describe('default currency select', () => {
  const PRICED: ImportColumnMapping = { ...COMPLETE, totalPaid: 4 };
  const CURRENCIES = ['USD', 'EUR', 'GBP', 'UAH', 'CAD', 'AUD', 'CHF', 'MXN', 'PLN', 'SEK'];

  it('is not rendered without both props, or without an applied price column', () => {
    const first = renderCard({ mapping: PRICED });
    expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();
    first.unmount();
    const second = renderCard({ mapping: PRICED, defaultCurrency: 'USD' });
    expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();
    second.unmount();
    renderCard({ defaultCurrency: 'USD', onDefaultCurrencyChange: vi.fn() });
    expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();
  });

  it('is in the short and the open card and acts at once, without applying', async () => {
    const onDefaultCurrencyChange = vi.fn<(currency: OwnershipCurrency) => void>();
    const { user, onApply } = renderCard({ mapping: PRICED, defaultCurrency: 'GBP', onDefaultCurrencyChange });
    const select = selectOf('import-default-currency');
    expect(screen.getByLabelText('Prices with no currency are in')).toBe(select);
    expect(select.value).toBe('GBP');
    expect(within(select).getAllByRole('option').map((o) => o.getAttribute('value'))).toEqual(CURRENCIES);

    await user.selectOptions(select, 'EUR');
    expect(onDefaultCurrencyChange).toHaveBeenLastCalledWith('EUR');
    await user.click(screen.getByTestId('import-columns-toggle'));
    await user.selectOptions(selectOf('import-default-currency'), 'SEK');

    expect(onDefaultCurrencyChange).toHaveBeenLastCalledWith('SEK');
    expect(onApply).not.toHaveBeenCalled();
  });

  it('looks at the applied mapping, not the draft', async () => {
    const { user } = renderCard({ defaultCurrency: 'USD', onDefaultCurrencyChange: vi.fn() });
    await openAll(user);

    await user.selectOptions(selectOf('import-mapping-total-paid'), '4');

    expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();
  });
});
