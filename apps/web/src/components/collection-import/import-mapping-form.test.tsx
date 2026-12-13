/**
 * Tests for: ImportMappingForm
 * Contract source: runs/run_20261005_212015/plan.md § Interface Contract (Component: ImportMappingForm)
 *                   and runs/run_20261104_064643/plan.md § Interface Contract (Component: ImportMappingForm)
 *                   and runs/run_20261212_220243/plan.md § Interface Contract → Components: import
 * Covers criteria: #13 (from runs/run_20261005_212015/prd.md); #1, #3 (grade field, from runs/run_20261104_064643/prd.md);
 *                  #21 (from runs/run_20261212_220243/prd.md)
 *
 * run_20261212_220243: four more selects (copies, total paid, currency, note), appended after Grade in that order, so
 * the "Grade last" assertion becomes "Note last"; plus the default currency select `import-default-currency`, shown
 * only when `defaultCurrency` and `onDefaultCurrencyChange` are given and the APPLIED mapping has totalPaid; it acts
 * at once, without Apply mapping.
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImportMappingForm } from '@/components/collection-import/import-mapping-form';

const HEADERS = ['Year', 'Country', 'Denomination', 'Mint', 'Notes'];

const FIELD_TESTIDS = [
  'import-mapping-year',
  'import-mapping-country',
  'import-mapping-denomination',
  'import-mapping-mint-mark',
  'import-mapping-variety',
  'import-mapping-combined',
  'import-mapping-grade',
  'import-mapping-copies',
  'import-mapping-total-paid',
  'import-mapping-currency',
  'import-mapping-note',
];

const CURRENCIES = ['USD', 'EUR', 'GBP', 'UAH', 'CAD', 'AUD', 'CHF', 'MXN', 'PLN', 'SEK'];

function selectOf(testId: string): HTMLSelectElement {
  const el = screen.getByTestId(testId);
  if (!(el instanceof HTMLSelectElement)) throw new Error(`${testId} is not a select`);
  return el;
}

describe('ImportMappingForm', () => {
  describe('structure', () => {
    it('renders a form with one select per field, in IMPORT_FIELDS order (Grade, then the four detail fields)', () => {
      render(<ImportMappingForm headers={HEADERS} mapping={{}} onApply={vi.fn()} />);
      const form = screen.getByTestId('import-mapping-form');
      const selects = within(form).getAllByRole('combobox');
      expect(selects.map((s) => s.getAttribute('data-testid'))).toEqual(FIELD_TESTIDS);
      expect(selects[selects.length - 1]).toHaveAttribute('data-testid', 'import-mapping-note');
    });

    it('offers "not mapped" (value "") plus one option per header with the column index as value', () => {
      render(<ImportMappingForm headers={HEADERS} mapping={{}} onApply={vi.fn()} />);
      for (const testId of FIELD_TESTIDS) {
        const options = within(selectOf(testId)).getAllByRole('option');
        expect(options.map((o) => o.getAttribute('value'))).toEqual(['', '0', '1', '2', '3', '4']);
        expect(options[0]).toHaveTextContent('Not mapped');
        expect(options.slice(1).map((o) => o.textContent)).toEqual(HEADERS);
      }
    });

    it('builds the options from the headers it is given', () => {
      render(<ImportMappingForm headers={['A', 'B']} mapping={{}} onApply={vi.fn()} />);
      const options = within(selectOf('import-mapping-year')).getAllByRole('option');
      expect(options.map((o) => o.getAttribute('value'))).toEqual(['', '0', '1']);
      const gradeOptions = within(selectOf('import-mapping-grade')).getAllByRole('option');
      expect(gradeOptions.map((o) => o.getAttribute('value'))).toEqual(['', '0', '1']);
    });

    it('labels the Grade select as optional', () => {
      render(<ImportMappingForm headers={HEADERS} mapping={{}} onApply={vi.fn()} />);
      expect(screen.getByText('Grade (optional)')).toBeInTheDocument();
    });

    it('labels the four detail selects as optional', () => {
      render(<ImportMappingForm headers={HEADERS} mapping={{}} onApply={vi.fn()} />);
      expect(screen.getByLabelText('Copies (optional)')).toBe(selectOf('import-mapping-copies'));
      expect(screen.getByLabelText('Total paid (optional)')).toBe(selectOf('import-mapping-total-paid'));
      expect(screen.getByLabelText('Currency (optional)')).toBe(selectOf('import-mapping-currency'));
      expect(screen.getByLabelText('Private note (optional)')).toBe(selectOf('import-mapping-note'));
    });
  });

  describe('initial draft', () => {
    it('selects the mapped column for each field and "not mapped" for the rest', () => {
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ year: 0, country: 1, denomination: 2, mintMark: 3 }}
          onApply={vi.fn()}
        />,
      );
      expect(selectOf('import-mapping-year').value).toBe('0');
      expect(selectOf('import-mapping-country').value).toBe('1');
      expect(selectOf('import-mapping-denomination').value).toBe('2');
      expect(selectOf('import-mapping-mint-mark').value).toBe('3');
      expect(selectOf('import-mapping-variety').value).toBe('');
      expect(selectOf('import-mapping-combined').value).toBe('');
      expect(selectOf('import-mapping-grade').value).toBe('');
      for (const id of ['copies', 'total-paid', 'currency', 'note']) {
        expect(selectOf(`import-mapping-${id}`).value).toBe('');
      }
    });

    it('reflects a different mapping prop with different selections', () => {
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ combined: 4, country: 0, denomination: 1, variety: 2 }}
          onApply={vi.fn()}
        />,
      );
      expect(selectOf('import-mapping-combined').value).toBe('4');
      expect(selectOf('import-mapping-country').value).toBe('0');
      expect(selectOf('import-mapping-variety').value).toBe('2');
      expect(selectOf('import-mapping-year').value).toBe('');
    });

    it('preselects the suggested Grade column from the mapping prop', () => {
      const { unmount } = render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ year: 0, country: 1, denomination: 2, grade: 4 }}
          onApply={vi.fn()}
        />,
      );
      expect(selectOf('import-mapping-grade').value).toBe('4');
      expect(selectOf('import-mapping-variety').value).toBe('');
      unmount();

      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ year: 0, country: 1, denomination: 2, grade: 3 }}
          onApply={vi.fn()}
        />,
      );
      expect(selectOf('import-mapping-grade').value).toBe('3');
    });

    it('preselects the suggested detail columns from the mapping prop', () => {
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ year: 0, country: 1, denomination: 2, copies: 3, totalPaid: 4 }}
          onApply={vi.fn()}
        />,
      );
      expect(selectOf('import-mapping-copies').value).toBe('3');
      expect(selectOf('import-mapping-total-paid').value).toBe('4');
      expect(selectOf('import-mapping-currency').value).toBe('');
      expect(selectOf('import-mapping-note').value).toBe('');
    });
  });

  describe('apply and the required-field rule', () => {
    it('enables Apply and hides the hint when year, country and denomination are mapped', () => {
      render(
        <ImportMappingForm headers={HEADERS} mapping={{ year: 0, country: 1, denomination: 2 }} onApply={vi.fn()} />,
      );
      expect(screen.getByTestId('import-mapping-apply')).toBeEnabled();
      expect(screen.queryByTestId('import-mapping-required-hint')).not.toBeInTheDocument();
    });

    it('accepts the combined field in place of year', () => {
      render(
        <ImportMappingForm headers={HEADERS} mapping={{ combined: 0, country: 1, denomination: 2 }} onApply={vi.fn()} />,
      );
      expect(screen.getByTestId('import-mapping-apply')).toBeEnabled();
      expect(screen.queryByTestId('import-mapping-required-hint')).not.toBeInTheDocument();
    });

    it('disables Apply and shows the hint while a required field is missing', () => {
      render(<ImportMappingForm headers={HEADERS} mapping={{ year: 0, country: 1 }} onApply={vi.fn()} />);
      expect(screen.getByTestId('import-mapping-apply')).toBeDisabled();
      expect(screen.getByTestId('import-mapping-required-hint')).toHaveTextContent(
        'Map Year (or Coin), Country and Denomination to continue.',
      );
    });

    it('disables Apply for an empty mapping and for a mapping without a year or combined column', () => {
      const { unmount } = render(<ImportMappingForm headers={HEADERS} mapping={{}} onApply={vi.fn()} />);
      expect(screen.getByTestId('import-mapping-apply')).toBeDisabled();
      unmount();
      render(<ImportMappingForm headers={HEADERS} mapping={{ country: 1, denomination: 2 }} onApply={vi.fn()} />);
      expect(screen.getByTestId('import-mapping-apply')).toBeDisabled();
    });

    it('enables Apply once the user completes the mapping and hides the hint', async () => {
      const user = userEvent.setup();
      render(<ImportMappingForm headers={HEADERS} mapping={{ year: 0 }} onApply={vi.fn()} />);
      expect(screen.getByTestId('import-mapping-apply')).toBeDisabled();

      await user.selectOptions(selectOf('import-mapping-country'), '1');
      expect(screen.getByTestId('import-mapping-apply')).toBeDisabled();

      await user.selectOptions(selectOf('import-mapping-denomination'), '2');
      expect(screen.getByTestId('import-mapping-apply')).toBeEnabled();
      expect(screen.queryByTestId('import-mapping-required-hint')).not.toBeInTheDocument();
    });

    it('disables Apply again when the user unmaps a required field', async () => {
      const user = userEvent.setup();
      render(
        <ImportMappingForm headers={HEADERS} mapping={{ year: 0, country: 1, denomination: 2 }} onApply={vi.fn()} />,
      );
      await user.selectOptions(selectOf('import-mapping-country'), '');
      expect(screen.getByTestId('import-mapping-apply')).toBeDisabled();
      expect(screen.getByTestId('import-mapping-required-hint')).toBeInTheDocument();
    });

    it('keeps Apply disabled when the disabled prop is set, even for a complete mapping', () => {
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ year: 0, country: 1, denomination: 2 }}
          onApply={vi.fn()}
          disabled
        />,
      );
      expect(screen.getByTestId('import-mapping-apply')).toBeDisabled();
    });

    it('keeps Apply enabled with Grade not mapped, and enabled with Grade mapped (Grade is optional)', () => {
      const { unmount } = render(
        <ImportMappingForm headers={HEADERS} mapping={{ year: 0, country: 1, denomination: 2 }} onApply={vi.fn()} />,
      );
      expect(selectOf('import-mapping-grade').value).toBe('');
      expect(screen.getByTestId('import-mapping-apply')).toBeEnabled();
      unmount();

      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ year: 0, country: 1, denomination: 2, grade: 4 }}
          onApply={vi.fn()}
        />,
      );
      expect(screen.getByTestId('import-mapping-apply')).toBeEnabled();
      expect(screen.queryByTestId('import-mapping-required-hint')).not.toBeInTheDocument();
    });

    it('does not make a Grade-only mapping complete', () => {
      render(<ImportMappingForm headers={HEADERS} mapping={{ grade: 4 }} onApply={vi.fn()} />);
      expect(screen.getByTestId('import-mapping-apply')).toBeDisabled();
      expect(screen.getByTestId('import-mapping-required-hint')).toBeInTheDocument();
    });

    it('does not make a detail-only mapping complete, and detail fields stay optional', () => {
      const { unmount } = render(
        <ImportMappingForm headers={HEADERS} mapping={{ copies: 3, note: 4 }} onApply={vi.fn()} />,
      );
      expect(screen.getByTestId('import-mapping-apply')).toBeDisabled();
      unmount();

      render(
        <ImportMappingForm headers={HEADERS} mapping={{ year: 0, country: 1, denomination: 2 }} onApply={vi.fn()} />,
      );
      expect(screen.getByTestId('import-mapping-apply')).toBeEnabled();
    });
  });

  describe('onApply', () => {
    it('calls onApply with only the mapped fields as numbers', async () => {
      const user = userEvent.setup();
      const onApply = vi.fn();
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ year: 0, country: 1, denomination: 2, mintMark: 3 }}
          onApply={onApply}
        />,
      );

      await user.click(screen.getByTestId('import-mapping-apply'));

      expect(onApply).toHaveBeenCalledTimes(1);
      expect(onApply).toHaveBeenCalledWith({ year: 0, country: 1, denomination: 2, mintMark: 3 });
      for (const key of ['variety', 'combined', 'grade', 'copies', 'totalPaid', 'currency', 'note']) {
        expect(onApply.mock.calls[0][0]).not.toHaveProperty(key);
      }
    });

    it('sends the edited draft, not the original mapping', async () => {
      const user = userEvent.setup();
      const onApply = vi.fn();
      render(
        <ImportMappingForm headers={HEADERS} mapping={{ year: 0, country: 1, denomination: 2 }} onApply={onApply} />,
      );

      await user.selectOptions(selectOf('import-mapping-year'), '4');
      await user.selectOptions(selectOf('import-mapping-mint-mark'), '3');
      await user.click(screen.getByTestId('import-mapping-apply'));

      expect(onApply).toHaveBeenCalledWith({ year: 4, country: 1, denomination: 2, mintMark: 3 });
    });

    it('omits a field the user set back to "not mapped"', async () => {
      const user = userEvent.setup();
      const onApply = vi.fn();
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ year: 0, country: 1, denomination: 2, variety: 4 }}
          onApply={onApply}
        />,
      );

      await user.selectOptions(selectOf('import-mapping-variety'), '');
      await user.click(screen.getByTestId('import-mapping-apply'));

      expect(onApply).toHaveBeenCalledWith({ year: 0, country: 1, denomination: 2 });
    });

    it('includes the Grade column the user picks', async () => {
      const user = userEvent.setup();
      const onApply = vi.fn();
      render(
        <ImportMappingForm headers={HEADERS} mapping={{ year: 0, country: 1, denomination: 2 }} onApply={onApply} />,
      );

      await user.selectOptions(selectOf('import-mapping-grade'), '4');
      await user.click(screen.getByTestId('import-mapping-apply'));

      expect(onApply).toHaveBeenCalledWith({ year: 0, country: 1, denomination: 2, grade: 4 });
    });

    it('includes the detail columns the user picks, under their field names', async () => {
      const user = userEvent.setup();
      const onApply = vi.fn();
      render(
        <ImportMappingForm headers={HEADERS} mapping={{ year: 0, country: 1, denomination: 2 }} onApply={onApply} />,
      );

      await user.selectOptions(selectOf('import-mapping-copies'), '3');
      await user.selectOptions(selectOf('import-mapping-total-paid'), '4');
      await user.click(screen.getByTestId('import-mapping-apply'));
      expect(onApply).toHaveBeenLastCalledWith({ year: 0, country: 1, denomination: 2, copies: 3, totalPaid: 4 });

      await user.selectOptions(selectOf('import-mapping-currency'), '3');
      await user.selectOptions(selectOf('import-mapping-note'), '4');
      await user.selectOptions(selectOf('import-mapping-total-paid'), '');
      await user.click(screen.getByTestId('import-mapping-apply'));
      expect(onApply).toHaveBeenLastCalledWith({ year: 0, country: 1, denomination: 2, copies: 3, currency: 3, note: 4 });
    });

    it('sends the suggested Grade column as a number, and omits it after being set to "not mapped"', async () => {
      const user = userEvent.setup();
      const onApply = vi.fn();
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ year: 0, country: 1, denomination: 2, grade: 3 }}
          onApply={onApply}
        />,
      );

      await user.click(screen.getByTestId('import-mapping-apply'));
      expect(onApply).toHaveBeenLastCalledWith({ year: 0, country: 1, denomination: 2, grade: 3 });

      await user.selectOptions(selectOf('import-mapping-grade'), '');
      await user.click(screen.getByTestId('import-mapping-apply'));
      expect(onApply).toHaveBeenLastCalledWith({ year: 0, country: 1, denomination: 2 });
      expect(onApply.mock.calls[1][0]).not.toHaveProperty('grade');
    });

    it('does not call onApply when Apply is disabled', async () => {
      const user = userEvent.setup();
      const onApply = vi.fn();
      render(<ImportMappingForm headers={HEADERS} mapping={{ year: 0 }} onApply={onApply} />);
      await user.click(screen.getByTestId('import-mapping-apply'));
      expect(onApply).not.toHaveBeenCalled();
    });
  });

  describe('default currency select (run_20261212_220243, criterion 21)', () => {
    const BASE = { year: 0, country: 1, denomination: 2 } as const;

    it('is not rendered without its two props', () => {
      render(<ImportMappingForm headers={HEADERS} mapping={{ ...BASE, totalPaid: 4 }} onApply={vi.fn()} />);
      expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();
    });

    it('is not rendered with only one of its props', () => {
      const { unmount } = render(
        <ImportMappingForm headers={HEADERS} mapping={{ ...BASE, totalPaid: 4 }} onApply={vi.fn()} defaultCurrency="USD" />,
      );
      expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();
      unmount();

      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ ...BASE, totalPaid: 4 }}
          onApply={vi.fn()}
          onDefaultCurrencyChange={vi.fn()}
        />,
      );
      expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();
    });

    it('is not rendered while the applied mapping has no totalPaid', () => {
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={BASE}
          onApply={vi.fn()}
          defaultCurrency="USD"
          onDefaultCurrencyChange={vi.fn()}
        />,
      );
      expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();
    });

    it('is rendered when the applied mapping has totalPaid, with the label and the ten codes in order', () => {
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ ...BASE, totalPaid: 4 }}
          onApply={vi.fn()}
          defaultCurrency="GBP"
          onDefaultCurrencyChange={vi.fn()}
        />,
      );
      const select = selectOf('import-default-currency');

      expect(screen.getByLabelText('Prices with no currency are in')).toBe(select);
      expect(select.value).toBe('GBP');
      expect(within(select).getAllByRole('option').map((o) => o.getAttribute('value'))).toEqual(CURRENCIES);
    });

    it('shows the value it is given', () => {
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ ...BASE, totalPaid: 4 }}
          onApply={vi.fn()}
          defaultCurrency="PLN"
          onDefaultCurrencyChange={vi.fn()}
        />,
      );
      expect(selectOf('import-default-currency').value).toBe('PLN');
    });

    it('looks at the applied mapping, not at the unapplied draft', async () => {
      const user = userEvent.setup();
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={BASE}
          onApply={vi.fn()}
          defaultCurrency="USD"
          onDefaultCurrencyChange={vi.fn()}
        />,
      );

      await user.selectOptions(selectOf('import-mapping-total-paid'), '4');

      expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();
    });

    it('appears once the mapping with totalPaid is applied (new mapping prop)', () => {
      const props = { headers: HEADERS, onApply: vi.fn(), defaultCurrency: 'USD' as const, onDefaultCurrencyChange: vi.fn() };
      const { rerender } = render(<ImportMappingForm {...props} mapping={BASE} />);
      expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();

      rerender(<ImportMappingForm {...props} mapping={{ ...BASE, totalPaid: 4 }} />);
      expect(screen.getByTestId('import-default-currency')).toBeInTheDocument();
    });

    it('calls onDefaultCurrencyChange at once with the code, without Apply mapping', async () => {
      const user = userEvent.setup();
      const onApply = vi.fn();
      const onDefaultCurrencyChange = vi.fn();
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ ...BASE, totalPaid: 4 }}
          onApply={onApply}
          defaultCurrency="USD"
          onDefaultCurrencyChange={onDefaultCurrencyChange}
        />,
      );

      await user.selectOptions(selectOf('import-default-currency'), 'EUR');
      expect(onDefaultCurrencyChange).toHaveBeenLastCalledWith('EUR');
      await user.selectOptions(selectOf('import-default-currency'), 'SEK');
      expect(onDefaultCurrencyChange).toHaveBeenLastCalledWith('SEK');
      expect(onDefaultCurrencyChange).toHaveBeenCalledTimes(2);
      expect(onApply).not.toHaveBeenCalled();
    });

    it('is not part of the applied mapping', async () => {
      const user = userEvent.setup();
      const onApply = vi.fn();
      render(
        <ImportMappingForm
          headers={HEADERS}
          mapping={{ ...BASE, totalPaid: 4 }}
          onApply={onApply}
          defaultCurrency="USD"
          onDefaultCurrencyChange={vi.fn()}
        />,
      );

      await user.click(screen.getByTestId('import-mapping-apply'));

      expect(onApply).toHaveBeenCalledWith({ ...BASE, totalPaid: 4 });
    });
  });
});
