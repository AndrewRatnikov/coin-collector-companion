/**
 * Tests for: SetPrintButton, SetPrintList
 * Contract source: runs/run_20270101_192626/plan.md § Interface Contract → Components: SetPrintButton, SetPrintList
 * Covers criteria: #10, #11, #12 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NO_COIN_PHOTOS, type CatalogCoin } from '@coin-collector/shared';
import { SetPrintButton, SetPrintList, type SetPrintListProps } from '@/components/sets/set-print';
import { track } from '@/lib/analytics';
import { I18nProvider } from '@/lib/i18n/i18n-context';

vi.mock('@/lib/analytics', () => ({ track: vi.fn() }));

const trackMock = vi.mocked(track);

function coin(id: string, year: number, over: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year,
    mintMark: '',
    variety: '',
    name: 'Lincoln Wheat Cent',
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
    ...over,
  };
}

const COINS: SetPrintListProps['coins'] = [
  { id: 'usc-4', position: 3, coin: coin('c-1958', 1958) },
  { id: 'usc-1', position: 0, coin: coin('c-1909', 1909) },
  { id: 'usc-2', position: 1, coin: coin('c-1909d', 1909, { mintMark: 'D' }) },
  { id: 'usc-3', position: 2, coin: coin('c-1909s', 1909, { mintMark: 'S', isKeyDate: true }) },
];

let printSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  trackMock.mockReset();
  printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
});

afterEach(() => {
  printSpy.mockRestore();
  document.body.innerHTML = '';
});

describe('SetPrintButton', () => {
  it('is a plain button with the given label and test id', () => {
    render(<SetPrintButton testId="canonical-set-print-button" label="Print" />);

    const button = screen.getByTestId('canonical-set-print-button');
    expect(button.tagName).toBe('BUTTON');
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveTextContent(/^Print$/);
    expect(printSpy).not.toHaveBeenCalled();
    expect(trackMock).not.toHaveBeenCalled();
  });

  it('opens the print dialog and then sends the event once per press', () => {
    render(<SetPrintButton testId="public-set-print-button" label="Imprimir" />);
    const button = screen.getByTestId('public-set-print-button');
    expect(button).toHaveTextContent(/^Imprimir$/);

    fireEvent.click(button);

    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(trackMock).toHaveBeenCalledTimes(1);
    expect(trackMock).toHaveBeenCalledWith('want_list_exported', { format: 'print', scope: 'checklist' });
    expect(printSpy.mock.invocationCallOrder[0]).toBeLessThan(trackMock.mock.invocationCallOrder[0]);

    fireEvent.click(button);

    expect(printSpy).toHaveBeenCalledTimes(2);
    expect(trackMock).toHaveBeenCalledTimes(2);
  });

  it('sends nothing for the browser’s own print command', () => {
    render(<SetPrintButton testId="canonical-set-print-button" label="Print" />);

    window.dispatchEvent(new Event('beforeprint'));
    window.dispatchEvent(new Event('afterprint'));

    expect(trackMock).not.toHaveBeenCalled();
  });
});

describe('SetPrintList', () => {
  it('after mount shows the set name and every coin by year, with mints and key-date stars', () => {
    render(<SetPrintList name="Lincoln Wheat Cents" coins={COINS} />);

    const list = screen.getByTestId('set-print-list');
    expect(list).toHaveAttribute('data-print-region', '');
    expect(list).toHaveClass('hidden', 'print:block');
    expect(within(list).getByTestId('set-print-list-name')).toHaveTextContent(/^Lincoln Wheat Cents$/);
    const rows = within(list).getAllByTestId('want-list-row');
    expect(rows.map((row) => within(row).getByTestId('want-list-year').textContent)).toEqual(['1909', '1958']);
    expect(within(rows[0]).getByTestId('want-list-mints').textContent).toBe('(plain) · D · S ★');
    expect(within(rows[1]).getByTestId('want-list-mints').textContent).toBe('(plain)');
    expect(within(list).queryByTestId('want-list-mark-button')).not.toBeInTheDocument();
    expect(within(list).queryByTestId('coin-card')).not.toBeInTheDocument();
    expect(within(list).queryByTestId('placeholder-coin')).not.toBeInTheDocument();
    expect(within(list).queryByRole('button')).not.toBeInTheDocument();
  });

  it('follows its props (another name, other coins)', () => {
    render(<SetPrintList name="Bob Dimes" coins={[{ id: 'x', position: 0, coin: coin('c-1946', 1946, { mintMark: 'S' }) }]} />);

    expect(screen.getByTestId('set-print-list-name')).toHaveTextContent(/^Bob Dimes$/);
    expect(screen.getByTestId('want-list-mints').textContent).toBe('S');
  });

  it('renders nothing for a set with no coins', () => {
    const { container } = render(<SetPrintList name="Empty set" coins={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('is not in the server HTML, hydrates without a mismatch and appears after mount', async () => {
    const tree = (
      <I18nProvider>
        <SetPrintList name="Lincoln Wheat Cents" coins={COINS} />
      </I18nProvider>
    );
    const html = renderToString(tree);
    expect(html).not.toContain('set-print-list');
    expect(html).not.toContain('Lincoln Wheat Cents');

    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onRecoverableError = vi.fn();

    await act(async () => {
      hydrateRoot(container, tree, { onRecoverableError });
    });

    expect(consoleError).not.toHaveBeenCalled();
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(within(container).getByTestId('set-print-list')).toBeInTheDocument();
    consoleError.mockRestore();
  });
});
