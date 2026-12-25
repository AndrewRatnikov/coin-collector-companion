/**
 * Tests for: ImportSourcePicker
 * Contract source: runs/run_20261225_123215/plan.md § Approach §6 and § Interface Contract (Component: ImportSourcePicker)
 * Covers criteria: #2, #4, #6 (example link), #37
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ImportSource } from '@coin-collector/shared';
import { ImportSourcePicker } from '@/components/collection-import/import-source-picker';

const IDS = [
  'import-source-spreadsheet',
  'import-source-open-numismat',
  'import-source-colnect',
  'import-source-ucoin',
];

function renderPicker(value: ImportSource = 'spreadsheet', howToOpen = true) {
  const onChange = vi.fn<(source: ImportSource) => void>();
  const onHowToOpenChange = vi.fn<(open: boolean) => void>();
  const view = render(
    <ImportSourcePicker
      value={value}
      onChange={onChange}
      howToOpen={howToOpen}
      onHowToOpenChange={onHowToOpenChange}
    />,
  );
  return { ...view, onChange, onHowToOpenChange, user: userEvent.setup() };
}

/** A closed panel is either not rendered or hidden. */
function expectClosed(testId: string) {
  const element = screen.queryByTestId(testId);
  if (element) expect(element).not.toBeVisible();
}

describe('ImportSourcePicker radios', () => {
  it('is a fieldset asking where the list is from, with four native radios in order', () => {
    renderPicker();

    const group = screen.getByRole('group', { name: /Where is your list from\?/ });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('data-testid'))).toEqual(IDS);
    for (const radio of radios) {
      expect(radio).toHaveAttribute('name', 'import-source');
      expect(radio).toHaveAttribute('type', 'radio');
    }
    expect(within(group).getByRole('radio', { name: /A spreadsheet/ })).toBe(radios[0]);
    expect(within(group).getByRole('radio', { name: 'OpenNumismat' })).toBe(radios[1]);
    expect(within(group).getByRole('radio', { name: 'Colnect' })).toBe(radios[2]);
    expect(within(group).getByRole('radio', { name: 'uCoin' })).toBe(radios[3]);
    expect(group).toHaveTextContent('Excel, Numbers, Google Sheets or any CSV');
    expect(screen.getByTestId('import-source-not-listed')).toHaveTextContent(
      'Not listed? Choose “A spreadsheet”: any CSV with a header row works.',
    );
    expect(screen.getByTestId('import-source-picker').textContent).not.toMatch(/numista/i);
  });

  it.each<[ImportSource, string]>([
    ['spreadsheet', 'import-source-spreadsheet'],
    ['colnect', 'import-source-colnect'],
    ['ucoin', 'import-source-ucoin'],
  ])('checks only the value %s', (value, checked) => {
    renderPicker(value);

    for (const id of IDS) {
      if (id === checked) expect(screen.getByTestId(id)).toBeChecked();
      else expect(screen.getByTestId(id)).not.toBeChecked();
    }
  });

  it('reports the chosen source', async () => {
    const { user, onChange } = renderPicker();

    await user.click(screen.getByTestId('import-source-open-numismat'));
    expect(onChange).toHaveBeenLastCalledWith('openNumismat');
    await user.click(screen.getByTestId('import-source-ucoin'));
    expect(onChange).toHaveBeenLastCalledWith('ucoin');
  });
});

describe('ImportSourcePicker how-to', () => {
  it('titles a spreadsheet how-to with its three steps inside a level 3 heading button', () => {
    renderPicker('spreadsheet', true);

    const heading = screen.getByRole('heading', { level: 3, name: 'How do I get a CSV from a spreadsheet?' });
    const toggle = screen.getByTestId('import-howto-toggle');
    expect(heading).toContainElement(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByTestId('import-howto-panel');
    expect(toggle).toHaveAttribute('aria-controls', panel.id);
    expect(panel).toHaveTextContent('One coin per row, with a header row on top.');
    expect(panel).toHaveTextContent('Country, denomination and year are needed.');
    expect(panel).toHaveTextContent('Excel: File › Save As › CSV UTF-8.');
    expect(screen.getByTestId('import-howto-sheet')).toBeVisible();
    expect(screen.queryByTestId('import-howto-app')).not.toBeInTheDocument();
  });

  it.each<[ImportSource, string]>([
    ['openNumismat', 'OpenNumismat'],
    ['colnect', 'Colnect'],
    ['ucoin', 'uCoin'],
  ])('shows the one generic sentence for %s', (value, name) => {
    renderPicker(value, true);

    expect(screen.getByRole('heading', { level: 3, name: `How do I get a CSV from ${name}?` })).toBeInTheDocument();
    expect(screen.getByTestId('import-howto-app')).toHaveTextContent(
      `If ${name} can save your list as CSV, choose that file here. If a column isn't recognized, you can match it on the next page.`,
    );
    expect(screen.queryByTestId('import-howto-sheet')).not.toBeInTheDocument();
  });

  it.each([true, false])('asks to flip the open state %s', async (open) => {
    const { user, onHowToOpenChange } = renderPicker('spreadsheet', open);
    const toggle = screen.getByTestId('import-howto-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', String(open));
    if (!open) expectClosed('import-howto-panel');

    await user.click(toggle);

    expect(onHowToOpenChange).toHaveBeenLastCalledWith(!open);
  });

  it('links to the example file', () => {
    renderPicker();

    const link = screen.getByTestId('import-example-link');
    expect(link).toHaveAttribute('href', '/example-collection.csv');
    expect(link).toHaveAttribute('download');
    expect(link).toHaveTextContent('Download an example file');
  });
});
