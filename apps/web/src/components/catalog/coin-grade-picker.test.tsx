/**
 * Tests for: CoinGradePicker
 * Contract source: runs/run_20261102_220909/plan.md § Interface Contract → Component: CoinGradePicker
 *                   runs/run_20261212_220243/plan.md § Interface Contract → Component: CoinGradePicker
 * Covers criteria: #1, #5, #9, #10 (run_20261102_220909); #24 (run_20261212_220243)
 *
 * run_20261212_220243: the picker becomes a plain form field: `{ grade, onChange, label, disabled?, selectRef? }`.
 * The layout prop, the bar testid, the save state and the error alert are gone (tests for them are removed;
 * the testids coin-detail-mobile-bar-grade-select, coin-detail-grade-error and coin-detail-mobile-bar-grade-error
 * must not exist any more).
 *
 * CONTRACT_GAPS: none
 */

import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CoinGradePicker, type CoinGradePickerProps } from '@/components/catalog/coin-grade-picker';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/types';

function renderPicker(over: Partial<CoinGradePickerProps> = {}) {
  const onChange = vi.fn();
  const utils = render(<CoinGradePicker grade={null} onChange={onChange} label="Grade" {...over} />);
  return { ...utils, onChange };
}

beforeEach(() => {
  localStorage.clear();
});

describe('CoinGradePicker: structure', () => {
  it('is a native select with a visible label', () => {
    renderPicker();
    const select = screen.getByLabelText('Grade');

    expect(select.tagName).toBe('SELECT');
    expect(select).toBe(screen.getByTestId('coin-detail-grade-select'));
    expect(screen.getByRole('combobox', { name: 'Grade' })).toBe(select);
    expect(screen.getByText('Grade', { selector: 'label' })).toBeVisible();
  });

  it('shows the label it is given', () => {
    renderPicker({ label: 'Grade, best copy' });
    expect(screen.getByLabelText('Grade, best copy')).toBe(screen.getByTestId('coin-detail-grade-select'));
    expect(screen.queryByLabelText('Grade')).not.toBeInTheDocument();
  });

  it('has exactly 8 options in order: Not set, then G to UNC with code and name', () => {
    renderPicker();
    const options = within(screen.getByTestId('coin-detail-grade-select')).getAllByRole('option');

    expect(options.map((o) => o.textContent)).toEqual([
      'Not set',
      'G · Good',
      'VG · Very Good',
      'F · Fine',
      'VF · Very Fine',
      'XF · Extremely Fine',
      'AU · About Uncirculated',
      'UNC · Uncirculated',
    ]);
    expect(options.map((o) => o.getAttribute('value'))).toEqual(['', 'G', 'VG', 'F', 'VF', 'XF', 'AU', 'UNC']);
  });

  it('reflects the grade given, and Not set for null', () => {
    const { rerender, onChange } = renderPicker({ grade: 'XF' });
    expect(screen.getByTestId('coin-detail-grade-select')).toHaveValue('XF');

    rerender(<CoinGradePicker grade="G" onChange={onChange} label="Grade" />);
    expect(screen.getByTestId('coin-detail-grade-select')).toHaveValue('G');

    rerender(<CoinGradePicker grade={null} onChange={onChange} label="Grade" />);
    expect(screen.getByTestId('coin-detail-grade-select')).toHaveValue('');
  });

  it('has no layout, state or error: no alert and no bar select', () => {
    renderPicker();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-mobile-bar-grade-select')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-grade-error')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-mobile-bar-grade-error')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-detail-grade-select')).not.toHaveAttribute('aria-busy');
  });

  it('forwards selectRef to the select', () => {
    const ref = createRef<HTMLSelectElement>();
    renderPicker({ selectRef: ref });
    expect(ref.current).toBe(screen.getByTestId('coin-detail-grade-select'));
  });
});

describe('CoinGradePicker: disabled', () => {
  it('disables the select when disabled', () => {
    renderPicker({ disabled: true });
    expect(screen.getByTestId('coin-detail-grade-select')).toBeDisabled();
  });

  it('is enabled by default', () => {
    renderPicker();
    expect(screen.getByTestId('coin-detail-grade-select')).toBeEnabled();
  });
});

describe('CoinGradePicker: onChange', () => {
  it('calls onChange with the grade code', async () => {
    const { onChange } = renderPicker();
    await userEvent.setup().selectOptions(screen.getByTestId('coin-detail-grade-select'), 'VF');

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('VF');
  });

  it('calls onChange with a different code for a different option', async () => {
    const { onChange } = renderPicker({ grade: 'VF' });
    await userEvent.setup().selectOptions(screen.getByTestId('coin-detail-grade-select'), 'UNC');

    expect(onChange).toHaveBeenLastCalledWith('UNC');
  });

  it('calls onChange with null when Not set is chosen', async () => {
    const { onChange } = renderPicker({ grade: 'VF' });
    await userEvent.setup().selectOptions(screen.getByTestId('coin-detail-grade-select'), '');

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(null);
  });
});

describe('CoinGradePicker: Spanish', () => {
  it('shows ES options under the label it is given', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
    render(
      <I18nProvider>
        <CoinGradePicker grade={null} onChange={vi.fn()} label="Conservación" />
      </I18nProvider>,
    );

    const select = await screen.findByLabelText('Conservación');
    expect(select).toBe(screen.getByTestId('coin-detail-grade-select'));
    const options = within(select).getAllByRole('option');
    expect(options).toHaveLength(8);
    expect(options[0]).toHaveTextContent('Sin indicar');
    expect(options[4]).toHaveTextContent('MBC · Muy bien conservada');
    expect(options[7]).toHaveTextContent('SC · Sin circular');
    expect(options.map((o) => o.getAttribute('value'))).toEqual(['', 'G', 'VG', 'F', 'VF', 'XF', 'AU', 'UNC']);
  });

  it('sends the neutral code, not the Spanish abbreviation', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
    const onChange = vi.fn();
    render(
      <I18nProvider>
        <CoinGradePicker grade={null} onChange={onChange} label="Conservación" />
      </I18nProvider>,
    );

    const select = await screen.findByLabelText('Conservación');
    await waitFor(() => expect(within(select).getAllByRole('option')[0]).toHaveTextContent('Sin indicar'));
    await userEvent.setup().selectOptions(select, 'VF');

    expect(onChange).toHaveBeenCalledWith('VF');
  });
});
