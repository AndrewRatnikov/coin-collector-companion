/**
 * Tests for: YourCoinCard (card, in-place form on desktop, bottom sheet on phone, saving, errors)
 * Contract source: plan.md § Interface Contract → Component: YourCoinCard, coin details form
 * Covers criteria: #7, #8, #10, #11, #13, #14, #25 (from prd.md)
 *
 * Desktop is useMediaQuery('(min-width: 900px)'), false in jsdom: without a matchMedia stub the
 * component renders the sheet. `desktop()` stubs window.matchMedia to match.
 *
 * CONTRACT_GAPS: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OwnershipValues } from '@coin-collector/shared';
import { YourCoinCard, type YourCoinCardProps } from '@/components/catalog/your-coin-card';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/types';

const EMPTY: OwnershipValues = { grade: null, quantity: 1, pricePaid: null, currency: null, note: null };
const FILLED: OwnershipValues = {
  grade: 'VF',
  quantity: 3,
  pricePaid: '1450.00',
  currency: 'EUR',
  note: 'Bought at a fair.\nSecond line',
};
const OWNED_AT = '2026-03-04T12:00:00.000Z';

function desktop(matches = true) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    })),
  );
}

function setup(over: Partial<YourCoinCardProps> = {}) {
  const onSave = vi.fn<(patch: unknown) => Promise<unknown>>().mockResolvedValue(undefined);
  const props: YourCoinCardProps = {
    coinTitle: 'Lincoln Wheat Cent 1909',
    values: FILLED,
    ownedAt: OWNED_AT,
    fallbackCurrency: 'USD',
    saving: false,
    onSave,
    ...over,
  };
  const utils = render(<YourCoinCard {...props} />);
  return { ...utils, onSave, props };
}

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('YourCoinCard: showing values', () => {
  it('is a region named "Your coin"', () => {
    setup();
    expect(screen.getByRole('region', { name: 'Your coin' })).toBe(screen.getByTestId('your-coin-card'));
  });

  it('shows grade, copies, total paid and the full note', () => {
    setup();
    expect(screen.getByTestId('your-coin-grade')).toHaveTextContent('VF');
    expect(screen.getByTestId('your-coin-copies')).toHaveTextContent('3');
    expect(screen.getByTestId('your-coin-paid')).toHaveTextContent('€1,450.00');
    const note = screen.getByTestId('your-coin-note');
    expect(note.textContent).toBe('Bought at a fair.\nSecond line');
    expect(note).toHaveClass('whitespace-pre-wrap');
    expect(screen.queryByTestId('your-coin-empty')).not.toBeInTheDocument();
  });

  it('shows another price in another currency', () => {
    setup({ values: { ...FILLED, pricePaid: '12.50', currency: 'USD' } });
    expect(screen.getByTestId('your-coin-paid')).toHaveTextContent('$12.50');
  });

  it('shows a price of zero as $0.00', () => {
    setup({ values: { ...EMPTY, pricePaid: '0.00', currency: 'USD' } });
    expect(screen.getByTestId('your-coin-paid')).toHaveTextContent('$0.00');
  });

  it('uses the singular labels at 1 copy and the "best copy" and "all copies" labels at 2 or more', () => {
    const { rerender, props } = setup({ values: { ...EMPTY, grade: 'F' } });
    expect(screen.getByTestId('your-coin-grade-label')).toHaveTextContent(/^Grade$/);
    expect(screen.getByTestId('your-coin-paid-label')).toHaveTextContent(/^Total paid$/);

    rerender(<YourCoinCard {...props} values={FILLED} />);
    expect(screen.getByTestId('your-coin-grade-label')).toHaveTextContent('Grade, best copy');
    expect(screen.getByTestId('your-coin-paid-label')).toHaveTextContent('Total paid, all copies');
  });

  it('shows "Not set" for a missing grade or price when there are other details, and no note block', () => {
    setup({ values: { ...EMPTY, quantity: 2 } });
    expect(screen.getByTestId('your-coin-grade')).toHaveTextContent('Not set');
    expect(screen.getByTestId('your-coin-paid')).toHaveTextContent('Not set');
    expect(screen.getByTestId('your-coin-copies')).toHaveTextContent('2');
    expect(screen.queryByTestId('your-coin-note')).not.toBeInTheDocument();
    expect(screen.queryByTestId('your-coin-empty')).not.toBeInTheDocument();
  });

  it('a grade alone is not the empty state: the values show', () => {
    setup({ values: { ...EMPTY, grade: 'XF' } });
    expect(screen.queryByTestId('your-coin-empty')).not.toBeInTheDocument();
    expect(screen.getByTestId('your-coin-grade')).toHaveTextContent('XF');
    expect(screen.getByTestId('your-coin-edit')).toHaveTextContent('Edit details');
  });

  it('shows the empty state with the help line, "Add details" and "Owned since"', () => {
    setup({ values: EMPTY });
    expect(screen.getByTestId('your-coin-empty')).toHaveTextContent(
      'Keep the grade, how many copies you have, what you paid and a private note here.',
    );
    expect(screen.getByTestId('your-coin-edit')).toHaveTextContent('Add details');
    expect(screen.getByTestId('your-coin-owned-since')).toHaveTextContent('Owned since');
    expect(screen.queryByTestId('your-coin-grade')).not.toBeInTheDocument();
    expect(screen.queryByTestId('your-coin-paid')).not.toBeInTheDocument();
  });

  it('shows "Edit details" when there are values', () => {
    setup();
    expect(screen.getByTestId('your-coin-edit')).toHaveTextContent('Edit details');
  });

  it('shows the owned-since date in the page language, medium style', () => {
    setup();
    expect(screen.getByTestId('your-coin-owned-since')).toHaveTextContent('Owned since Mar 4, 2026');
  });

  it('accepts ownedAt as a Date too', () => {
    setup({ ownedAt: new Date('2025-12-25T12:00:00.000Z') });
    expect(screen.getByTestId('your-coin-owned-since')).toHaveTextContent('Dec 25, 2025');
  });

  it('renders the note as text, never as markup or links', () => {
    setup({ values: { ...FILLED, note: '<b>bold</b> https://example.com' } });
    const note = screen.getByTestId('your-coin-note');
    expect(note.querySelector('b')).toBeNull();
    expect(note.querySelector('a')).toBeNull();
    expect(note.textContent).toBe('<b>bold</b> https://example.com');
  });

  it('shows Spanish copy and format', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
    render(
      <I18nProvider>
        <YourCoinCard
          coinTitle="Centavo"
          values={FILLED}
          ownedAt={OWNED_AT}
          fallbackCurrency="EUR"
          saving={false}
          onSave={vi.fn()}
        />
      </I18nProvider>,
    );
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Tu moneda' })).toBeInTheDocument();
    });
    expect(screen.getByTestId('your-coin-paid').textContent?.replace(/\s/g, ' ')).toContain('1450,00 €');
    expect(screen.getByTestId('your-coin-paid-label')).toHaveTextContent('Total pagado, todos los ejemplares');
    expect(screen.getByTestId('your-coin-edit')).toHaveTextContent('Editar detalles');
  });
});

describe('YourCoinCard: editing on desktop', () => {
  beforeEach(() => desktop());

  it('turns the card into the form and focuses Grade', async () => {
    const user = userEvent.setup();
    setup();

    await user.click(screen.getByTestId('your-coin-edit'));

    expect(screen.getByTestId('coin-details-form')).toBeInTheDocument();
    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-detail-grade-select')).toHaveFocus();
    expect(screen.queryByTestId('your-coin-edit')).not.toBeInTheDocument();
  });

  it('prefills the fields from the stored values, with the amount formatted and no symbol', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByTestId('your-coin-edit'));

    expect(screen.getByTestId('coin-detail-grade-select')).toHaveValue('VF');
    expect(screen.getByTestId('coin-details-copies')).toHaveValue('3');
    expect(screen.getByTestId('coin-details-amount')).toHaveValue('1,450.00');
    expect(screen.getByTestId('coin-details-currency')).toHaveValue('EUR');
    expect(screen.getByTestId('coin-details-note')).toHaveValue('Bought at a fair.\nSecond line');
    expect(screen.getByTestId('coin-details-note-counter')).toHaveTextContent('29 / 1,000');
  });

  it('uses the fallback currency for a coin without a price', async () => {
    const user = userEvent.setup();
    setup({ values: EMPTY, fallbackCurrency: 'GBP' });
    await user.click(screen.getByTestId('your-coin-edit'));

    expect(screen.getByTestId('coin-details-currency')).toHaveValue('GBP');
    expect(screen.getByTestId('coin-details-amount')).toHaveValue('');
  });

  it('lists the ten currencies in order', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByTestId('your-coin-edit'));

    const options = within(screen.getByTestId('coin-details-currency')).getAllByRole('option');
    expect(options.map((o) => o.getAttribute('value'))).toEqual([
      'USD',
      'EUR',
      'GBP',
      'UAH',
      'CAD',
      'AUD',
      'CHF',
      'MXN',
      'PLN',
      'SEK',
    ]);
  });

  it('Cancel discards at once without calling onSave', async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    await user.click(screen.getByTestId('your-coin-edit'));
    fireEvent.change(screen.getByTestId('coin-details-note'), { target: { value: 'changed' } });

    await user.click(screen.getByTestId('coin-details-cancel'));

    expect(screen.queryByTestId('coin-details-form')).not.toBeInTheDocument();
    expect(screen.getByTestId('your-coin-note')).toHaveTextContent('Bought at a fair.');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByTestId('coin-details-discard')).not.toBeInTheDocument();
  });

  it('labels follow the typed number of copies', async () => {
    const user = userEvent.setup();
    setup({ values: EMPTY });
    await user.click(screen.getByTestId('your-coin-edit'));

    expect(screen.getByLabelText('Grade')).toBe(screen.getByTestId('coin-detail-grade-select'));
    expect(screen.getByLabelText('Total paid')).toBe(screen.getByTestId('coin-details-amount'));

    fireEvent.change(screen.getByTestId('coin-details-copies'), { target: { value: '4' } });

    expect(screen.getByLabelText('Grade, best copy')).toBe(screen.getByTestId('coin-detail-grade-select'));
    expect(screen.getByLabelText('Total paid, all copies')).toBe(screen.getByTestId('coin-details-amount'));
  });

  it('keeps only digits typed into copies, and uses a numeric keypad; the amount uses a decimal keypad', async () => {
    const user = userEvent.setup();
    setup({ values: EMPTY });
    await user.click(screen.getByTestId('your-coin-edit'));

    const copies = screen.getByTestId('coin-details-copies');
    expect(copies).toHaveAttribute('inputmode', 'numeric');
    expect(copies).toHaveAttribute('type', 'text');
    expect(screen.getByTestId('coin-details-amount')).toHaveAttribute('inputmode', 'decimal');
    fireEvent.change(copies, { target: { value: '1a2b' } });
    expect(copies).toHaveValue('12');
  });

  describe('stepper', () => {
    it('− and + work on the current number, and the names are as in the brief', async () => {
      const user = userEvent.setup();
      setup({ values: { ...EMPTY, quantity: 5 } });
      await user.click(screen.getByTestId('your-coin-edit'));

      expect(screen.getByTestId('coin-details-copies-fewer')).toHaveAccessibleName('One copy fewer');
      expect(screen.getByTestId('coin-details-copies-more')).toHaveAccessibleName('One copy more');
      await user.click(screen.getByTestId('coin-details-copies-more'));
      expect(screen.getByTestId('coin-details-copies')).toHaveValue('6');
      await user.click(screen.getByTestId('coin-details-copies-fewer'));
      await user.click(screen.getByTestId('coin-details-copies-fewer'));
      expect(screen.getByTestId('coin-details-copies')).toHaveValue('4');
    });

    it('− is disabled at 1 and + at 9,999', async () => {
      const user = userEvent.setup();
      setup({ values: EMPTY });
      await user.click(screen.getByTestId('your-coin-edit'));

      expect(screen.getByTestId('coin-details-copies-fewer')).toBeDisabled();
      expect(screen.getByTestId('coin-details-copies-more')).toBeEnabled();
      fireEvent.change(screen.getByTestId('coin-details-copies'), { target: { value: '9999' } });
      expect(screen.getByTestId('coin-details-copies-more')).toBeDisabled();
      expect(screen.getByTestId('coin-details-copies-fewer')).toBeEnabled();
    });

    it('with an empty number − is disabled and + sets 1', async () => {
      const user = userEvent.setup();
      setup({ values: EMPTY });
      await user.click(screen.getByTestId('your-coin-edit'));
      fireEvent.change(screen.getByTestId('coin-details-copies'), { target: { value: '' } });

      expect(screen.getByTestId('coin-details-copies-fewer')).toBeDisabled();
      await user.click(screen.getByTestId('coin-details-copies-more'));
      expect(screen.getByTestId('coin-details-copies')).toHaveValue('1');
    });
  });

  describe('note counter', () => {
    it('shows the cleaned length and turns text-danger over the limit, without cutting the text', async () => {
      const user = userEvent.setup();
      setup({ values: EMPTY });
      await user.click(screen.getByTestId('your-coin-edit'));
      const note = screen.getByTestId('coin-details-note');

      fireEvent.change(note, { target: { value: 'x'.repeat(1000) } });
      expect(screen.getByTestId('coin-details-note-counter')).toHaveTextContent('1,000 / 1,000');
      expect(screen.getByTestId('coin-details-note-counter')).not.toHaveClass('text-danger');

      fireEvent.change(note, { target: { value: 'x'.repeat(1001) } });
      expect(screen.getByTestId('coin-details-note-counter')).toHaveTextContent('1,001 / 1,000');
      expect(screen.getByTestId('coin-details-note-counter')).toHaveClass('text-danger');
      expect(note).toHaveValue('x'.repeat(1001));
      expect(note).not.toHaveAttribute('maxlength');
    });

    it('says the note is private', async () => {
      const user = userEvent.setup();
      setup({ values: EMPTY });
      await user.click(screen.getByTestId('your-coin-edit'));
      expect(screen.getByTestId('coin-details-form')).toHaveTextContent('Only you can see this.');
    });
  });

  describe('validation', () => {
    it('validates the amount on blur, and rewrites a valid one with two decimals', async () => {
      const user = userEvent.setup();
      setup({ values: EMPTY });
      await user.click(screen.getByTestId('your-coin-edit'));
      const amount = screen.getByTestId('coin-details-amount');

      await user.type(amount, '12,3456');
      await user.tab();
      expect(screen.getByTestId('coin-details-amount-error')).toHaveTextContent(
        'Enter an amount with at most 2 decimals, for example 1,450.00.',
      );
      expect(screen.getByTestId('coin-details-amount-error')).toHaveAttribute('role', 'alert');
      expect(amount).toHaveAttribute('aria-invalid', 'true');
      expect(amount.getAttribute('aria-describedby')).toContain(
        screen.getByTestId('coin-details-amount-error').id,
      );

      fireEvent.change(amount, { target: { value: '1,450' } });
      expect(screen.queryByTestId('coin-details-amount-error')).not.toBeInTheDocument();
      fireEvent.blur(amount);
      expect(amount).toHaveValue('1,450.00');
      expect(amount).not.toHaveAttribute('aria-invalid', 'true');
    });

    it('reads 1.450 and 1,45 differently', async () => {
      setup({ values: EMPTY });
      await userEvent.setup().click(screen.getByTestId('your-coin-edit'));
      const amount = screen.getByTestId('coin-details-amount');

      fireEvent.change(amount, { target: { value: '1.450' } });
      fireEvent.blur(amount);
      expect(amount).toHaveValue('1,450.00');
      fireEvent.change(amount, { target: { value: '1,45' } });
      fireEvent.blur(amount);
      expect(amount).toHaveValue('1.45');
    });

    it('shows the max error for an amount of 100,000,000 or more', async () => {
      setup({ values: EMPTY });
      await userEvent.setup().click(screen.getByTestId('your-coin-edit'));
      const amount = screen.getByTestId('coin-details-amount');

      fireEvent.change(amount, { target: { value: '100000000' } });
      fireEvent.blur(amount);

      expect(screen.getByTestId('coin-details-amount-error')).toHaveTextContent(
        'Enter an amount under 100,000,000.',
      );
    });

    it('validates copies on blur', async () => {
      setup({ values: EMPTY });
      await userEvent.setup().click(screen.getByTestId('your-coin-edit'));
      const copies = screen.getByTestId('coin-details-copies');

      fireEvent.change(copies, { target: { value: '0' } });
      fireEvent.blur(copies);

      expect(screen.getByTestId('coin-details-copies-error')).toHaveTextContent('Enter a number from 1 to 9,999.');
      expect(copies).toHaveAttribute('aria-invalid', 'true');
    });

    it('Save with errors sends nothing and focuses the first field with an error', async () => {
      const user = userEvent.setup();
      const { onSave } = setup({ values: EMPTY });
      await user.click(screen.getByTestId('your-coin-edit'));
      fireEvent.change(screen.getByTestId('coin-details-amount'), { target: { value: 'abc' } });
      fireEvent.change(screen.getByTestId('coin-details-note'), { target: { value: 'x'.repeat(1001) } });

      await user.click(screen.getByTestId('coin-details-save'));

      expect(onSave).not.toHaveBeenCalled();
      expect(screen.getByTestId('coin-details-amount')).toHaveFocus();
      expect(screen.getByTestId('coin-details-note-error')).toHaveTextContent(
        'The note is too long. Shorten it to 1,000 characters.',
      );

      fireEvent.change(screen.getByTestId('coin-details-copies'), { target: { value: '0' } });
      await user.click(screen.getByTestId('coin-details-save'));
      expect(screen.getByTestId('coin-details-copies')).toHaveFocus();
    });
  });

  describe('saving', () => {
    it('sends only the changed fields and closes on success, focusing "Edit details"', async () => {
      const user = userEvent.setup();
      const { onSave } = setup();
      await user.click(screen.getByTestId('your-coin-edit'));
      fireEvent.change(screen.getByTestId('coin-details-copies'), { target: { value: '4' } });

      await user.click(screen.getByTestId('coin-details-save'));

      expect(onSave).toHaveBeenCalledTimes(1);
      expect(onSave).toHaveBeenCalledWith({ quantity: 4 });
      await waitFor(() => expect(screen.queryByTestId('coin-details-form')).not.toBeInTheDocument());
      expect(screen.getByTestId('your-coin-edit')).toHaveFocus();
    });

    it('sends a different patch for different edits', async () => {
      const user = userEvent.setup();
      const { onSave } = setup({ values: EMPTY, fallbackCurrency: 'CHF' });
      await user.click(screen.getByTestId('your-coin-edit'));
      await user.selectOptions(screen.getByTestId('coin-detail-grade-select'), 'AU');
      fireEvent.change(screen.getByTestId('coin-details-amount'), { target: { value: '99,5' } });
      fireEvent.change(screen.getByTestId('coin-details-note'), { target: { value: '  hello \r\n' } });

      await user.click(screen.getByTestId('coin-details-save'));

      expect(onSave).toHaveBeenCalledWith({ grade: 'AU', pricePaid: '99.50', currency: 'CHF', note: 'hello' });
    });

    it('clearing the amount clears the price', async () => {
      const user = userEvent.setup();
      const { onSave } = setup();
      await user.click(screen.getByTestId('your-coin-edit'));
      fireEvent.change(screen.getByTestId('coin-details-amount'), { target: { value: '' } });

      await user.click(screen.getByTestId('coin-details-save'));

      expect(onSave).toHaveBeenCalledWith({ pricePaid: null });
    });

    it('closes without a request when nothing changed', async () => {
      const user = userEvent.setup();
      const { onSave } = setup();
      await user.click(screen.getByTestId('your-coin-edit'));

      await user.click(screen.getByTestId('coin-details-save'));

      expect(onSave).not.toHaveBeenCalled();
      expect(screen.queryByTestId('coin-details-form')).not.toBeInTheDocument();
    });

    it('changing only the currency of a coin without an amount saves nothing', async () => {
      const user = userEvent.setup();
      const { onSave } = setup({ values: EMPTY });
      await user.click(screen.getByTestId('your-coin-edit'));
      await user.selectOptions(screen.getByTestId('coin-details-currency'), 'EUR');

      await user.click(screen.getByTestId('coin-details-save'));

      expect(onSave).not.toHaveBeenCalled();
    });

    it('stays open with the values and shows the alert and "Try again" when the save is rejected', async () => {
      const user = userEvent.setup();
      const onSave = vi.fn().mockRejectedValue(new Error('boom'));
      setup({ onSave });
      await user.click(screen.getByTestId('your-coin-edit'));
      fireEvent.change(screen.getByTestId('coin-details-note'), { target: { value: 'typed text' } });

      await user.click(screen.getByTestId('coin-details-save'));

      const failed = await screen.findByTestId('coin-details-failed');
      expect(failed).toHaveAttribute('role', 'alert');
      expect(failed).toHaveTextContent('Couldn’t save. Your changes are still here.');
      expect(screen.getByTestId('coin-details-note')).toHaveValue('typed text');
      expect(screen.getByTestId('coin-details-save')).toHaveTextContent('Try again');
    });

    it('does not show the failure before any failed save', async () => {
      const user = userEvent.setup();
      setup();
      await user.click(screen.getByTestId('your-coin-edit'));
      expect(screen.queryByTestId('coin-details-failed')).not.toBeInTheDocument();
      expect(screen.getByTestId('coin-details-save')).toHaveTextContent(/^Save$/);
    });

    it('disables fields and buttons while saving, and shows Saving…', async () => {
      const user = userEvent.setup();
      const { rerender, props } = setup();
      await user.click(screen.getByTestId('your-coin-edit'));

      rerender(<YourCoinCard {...props} saving />);

      for (const id of [
        'coin-detail-grade-select',
        'coin-details-copies',
        'coin-details-copies-fewer',
        'coin-details-copies-more',
        'coin-details-amount',
        'coin-details-currency',
        'coin-details-note',
        'coin-details-save',
        'coin-details-cancel',
      ]) {
        expect(screen.getByTestId(id)).toBeDisabled();
      }
      expect(screen.getByTestId('coin-details-save')).toHaveTextContent('Saving…');
    });

    it('shows the waking-server notice after 3 seconds of saving', async () => {
      vi.useFakeTimers();
      try {
        const { rerender, props } = setup();
        fireEvent.click(screen.getByTestId('your-coin-edit'));
        rerender(<YourCoinCard {...props} saving />);
        expect(screen.queryByTestId('server-waking-notice')).not.toBeInTheDocument();

        await act(async () => {
          await vi.advanceTimersByTimeAsync(3100);
        });

        expect(screen.getByTestId('server-waking-notice')).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it('disables Edit details and an open form while an ownership change runs', async () => {
      const user = userEvent.setup();
      const { rerender, props } = setup({ disabled: true });
      expect(screen.getByTestId('your-coin-edit')).toBeDisabled();

      rerender(<YourCoinCard {...props} disabled={false} />);
      await user.click(screen.getByTestId('your-coin-edit'));
      rerender(<YourCoinCard {...props} disabled />);
      expect(screen.getByTestId('coin-details-save')).toBeDisabled();
      expect(screen.getByTestId('coin-details-note')).toBeDisabled();
    });
  });
});

describe('YourCoinCard: editing on phone (sheet)', () => {
  it('opens a bottom sheet titled "Your {title}" with the form and its actions, without Cancel', async () => {
    const user = userEvent.setup();
    setup();

    await user.click(screen.getByTestId('your-coin-edit'));

    expect(screen.getByTestId('sheet')).toBeInTheDocument();
    expect(screen.getByTestId('coin-details-sheet-title')).toHaveTextContent('Your Lincoln Wheat Cent 1909');
    expect(within(screen.getByTestId('sheet-panel')).getByTestId('coin-details-form')).toBeInTheDocument();
    expect(screen.getByTestId('coin-details-save')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-details-cancel')).not.toBeInTheDocument();
  });

  it('closes without asking when nothing changed', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByTestId('your-coin-edit'));

    await user.click(screen.getByTestId('sheet-close'));

    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-details-discard')).not.toBeInTheDocument();
  });

  it.each(['close button', 'scrim', 'Escape'])(
    'asks "Discard your changes?" when closing with unsaved changes via the %s',
    async (how) => {
      const user = userEvent.setup();
      setup();
      await user.click(screen.getByTestId('your-coin-edit'));
      fireEvent.change(screen.getByTestId('coin-details-note'), { target: { value: 'changed' } });

      if (how === 'close button') await user.click(screen.getByTestId('sheet-close'));
      else if (how === 'scrim') await user.click(screen.getByTestId('sheet-overlay'));
      else await user.keyboard('{Escape}');

      const dialog = screen.getByTestId('coin-details-discard');
      expect(dialog).toHaveTextContent('Discard your changes?');
      expect(screen.getByTestId('coin-details-discard-confirm')).toHaveTextContent('Discard');
      expect(screen.getByTestId('coin-details-discard-cancel')).toHaveTextContent('Keep editing');
      expect(screen.getByTestId('sheet')).toBeInTheDocument();
    },
  );

  it('"Keep editing" returns to the form with the values, and "Discard" closes the sheet', async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    await user.click(screen.getByTestId('your-coin-edit'));
    fireEvent.change(screen.getByTestId('coin-details-note'), { target: { value: 'changed' } });
    await user.click(screen.getByTestId('sheet-close'));

    await user.click(screen.getByTestId('coin-details-discard-cancel'));
    expect(screen.queryByTestId('coin-details-discard')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-details-note')).toHaveValue('changed');

    await user.click(screen.getByTestId('sheet-close'));
    await user.click(screen.getByTestId('coin-details-discard-confirm'));
    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-details-discard')).not.toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByTestId('your-coin-note')).toHaveTextContent('Bought at a fair.');
  });

  it('Escape on the discard dialog does not also close the sheet', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByTestId('your-coin-edit'));
    fireEvent.change(screen.getByTestId('coin-details-note'), { target: { value: 'changed' } });
    await user.keyboard('{Escape}');
    expect(screen.getByTestId('coin-details-discard')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByTestId('coin-details-discard')).not.toBeInTheDocument();
    expect(screen.getByTestId('sheet')).toBeInTheDocument();
  });

  it('saves from the sheet and closes it on success', async () => {
    const user = userEvent.setup();
    const { onSave } = setup();
    await user.click(screen.getByTestId('your-coin-edit'));
    fireEvent.change(screen.getByTestId('coin-details-copies'), { target: { value: '8' } });

    await user.click(screen.getByTestId('coin-details-save'));

    expect(onSave).toHaveBeenCalledWith({ quantity: 8 });
    await waitFor(() => expect(screen.queryByTestId('sheet')).not.toBeInTheDocument());
  });

  it('cannot be closed while saving', async () => {
    const user = userEvent.setup();
    const { rerender, props } = setup();
    await user.click(screen.getByTestId('your-coin-edit'));

    rerender(<YourCoinCard {...props} saving />);

    expect(screen.getByTestId('sheet-close')).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByTestId('sheet')).toBeInTheDocument();
  });
});

describe('YourCoinCard: crossing 900px while editing', () => {
  it('keeps the form open with the typed values in the new layout', async () => {
    const user = userEvent.setup();
    const listeners: Array<() => void> = [];
    let matches = false;
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        get matches() {
          return matches;
        },
        media: query,
        addEventListener: (_: string, cb: () => void) => listeners.push(cb),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        onchange: null,
        dispatchEvent: vi.fn(),
      })),
    );
    setup();
    await user.click(screen.getByTestId('your-coin-edit'));
    fireEvent.change(screen.getByTestId('coin-details-note'), { target: { value: 'half typed' } });
    expect(screen.getByTestId('sheet')).toBeInTheDocument();

    matches = true;
    listeners.forEach((cb) => cb());

    await waitFor(() => expect(screen.queryByTestId('sheet')).not.toBeInTheDocument());
    expect(screen.getByTestId('coin-details-form')).toBeInTheDocument();
    expect(screen.getByTestId('coin-details-note')).toHaveValue('half typed');
  });
});
