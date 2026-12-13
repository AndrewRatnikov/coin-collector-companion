/**
 * Tests for: ImportDetailWarnings
 * Contract source: plan.md § Interface Contract → Components: import (ImportDetailWarnings)
 * Covers criteria: #21 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import type { ImportPreviewWarning } from '@coin-collector/shared';
import { ImportDetailWarnings } from '@/components/collection-import/import-detail-warnings';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/types';

function w(line: number, code: ImportPreviewWarning['code'], value: string): ImportPreviewWarning {
  return { line, code, value };
}

beforeEach(() => {
  localStorage.clear();
});

describe('ImportDetailWarnings', () => {
  it('renders nothing when empty', () => {
    const { container } = render(<ImportDetailWarnings warnings={[]} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId('import-detail-warnings')).not.toBeInTheDocument();
  });

  it('shows the title and the intro', () => {
    render(<ImportDetailWarnings warnings={[w(4, 'price_not_recognised', 'zł 5')]} />);
    const root = screen.getByTestId('import-detail-warnings');
    expect(root).toHaveTextContent('Details not recognised');
    expect(root).toHaveTextContent('These coins are imported without the value shown.');
  });

  it('lists one item per warning in order, with the line, the reason and the cell text', () => {
    render(
      <ImportDetailWarnings
        warnings={[w(9, 'copies_not_recognised', 'two'), w(4, 'price_not_recognised', 'zł 5')]}
      />,
    );
    const items = screen.getAllByTestId('import-detail-warning-item');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveAttribute('data-line', '9');
    expect(items[0]).toHaveTextContent('Line 9');
    expect(items[0]).toHaveTextContent('Copies not recognised');
    expect(within(items[0]).getByTestId('import-detail-warning-value').textContent).toBe('two');
    expect(items[1]).toHaveAttribute('data-line', '4');
    expect(items[1]).toHaveTextContent('Price not recognised');
    expect(within(items[1]).getByTestId('import-detail-warning-value').textContent).toBe('zł 5');
  });

  it('shows the reason for each code', () => {
    render(
      <ImportDetailWarnings
        warnings={[w(2, 'currency_not_recognised', 'euro'), w(3, 'note_too_long', '')]}
      />,
    );
    const items = screen.getAllByTestId('import-detail-warning-item');
    expect(items[0]).toHaveTextContent('Currency not recognised');
    expect(items[1]).toHaveTextContent('Note longer than 1,000 characters');
  });

  it('leaves the value out when it is empty (a too-long note)', () => {
    render(<ImportDetailWarnings warnings={[w(3, 'note_too_long', '')]} />);
    expect(screen.queryByTestId('import-detail-warning-value')).not.toBeInTheDocument();
  });

  it('allows one line to appear more than once', () => {
    render(
      <ImportDetailWarnings
        warnings={[w(5, 'copies_not_recognised', 'x'), w(5, 'price_not_recognised', 'y')]}
      />,
    );
    const items = screen.getAllByTestId('import-detail-warning-item');
    expect(items).toHaveLength(2);
    expect(items.map((i) => i.getAttribute('data-line'))).toEqual(['5', '5']);
  });

  it('renders in Spanish', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
    render(
      <I18nProvider>
        <ImportDetailWarnings warnings={[w(4, 'copies_not_recognised', 'dos')]} />
      </I18nProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('import-detail-warnings')).toHaveTextContent('Detalles no reconocidos');
    });
    expect(screen.getByTestId('import-detail-warning-item')).toHaveTextContent('Ejemplares no reconocidos');
  });
});
