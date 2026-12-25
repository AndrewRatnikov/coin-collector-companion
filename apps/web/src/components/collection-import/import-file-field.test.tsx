/**
 * Tests for: ImportFileField
 * Contract source: runs/run_20261225_123215/plan.md § Approach §6 and § Interface Contract (Component: ImportFileField)
 * Covers criteria: #7, #9, #37
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImportFileField } from '@/components/collection-import/import-file-field';
import type { ImportFileError } from '@/lib/import-review';

const csv = (name = 'coins.csv') => new File(['Year\n'], name, { type: 'text/csv' });

function renderField(
  props: Partial<{ file: File | null; error: ImportFileError | null; reading: boolean; isDesktop: boolean }> = {},
) {
  const onFileChosen = vi.fn<(file: File) => void>();
  const onRead = vi.fn<() => void>();
  render(
    <ImportFileField
      file={null}
      error={null}
      reading={false}
      isDesktop={false}
      {...props}
      onFileChosen={onFileChosen}
      onRead={onRead}
    />,
  );
  return { onFileChosen, onRead, user: userEvent.setup() };
}

describe('ImportFileField', () => {
  it('has a labelled CSV file input, the title and the limits line', () => {
    renderField();

    const input = screen.getByTestId('import-file-input');
    expect(screen.getByLabelText('CSV file')).toBe(input);
    expect(input).toHaveAttribute('id', 'import-file');
    expect(input).toHaveAttribute('type', 'file');
    expect(input).toHaveAttribute('accept', '.csv,text/csv');
    expect(screen.getByText('Choose your file')).toBeInTheDocument();
    expect(screen.getByTestId('import-limits-hint')).toHaveTextContent('CSV only, up to 5 MB and 2,000 rows.');
  });

  it('passes the chosen file up', async () => {
    const { user, onFileChosen } = renderField();
    const file = csv('mine.csv');

    await user.upload(screen.getByTestId('import-file-input'), file);

    expect(onFileChosen).toHaveBeenCalledTimes(1);
    expect(onFileChosen).toHaveBeenCalledWith(file);
  });

  it.each([
    ['no file', null, false, true],
    ['a file', csv(), false, false],
    ['a file being read', csv(), true, true],
  ])('Read my file with %s is disabled: %s %s %s', async (_name, file, reading, disabled) => {
    const { user, onRead } = renderField({ file, reading });
    const read = screen.getByTestId('import-upload-submit');
    expect(read).toHaveTextContent('Read my file');
    expect(read).toHaveAttribute('type', 'button');

    await user.click(read);

    expect(read.hasAttribute('disabled')).toBe(disabled);
    expect(onRead).toHaveBeenCalledTimes(disabled ? 0 : 1);
  });

  it('shows the chosen file name', () => {
    renderField({ file: csv('my-list.csv') });

    expect(screen.getByTestId('import-file-chosen')).toHaveTextContent('my-list.csv');
  });

  it('takes only the first dropped file on desktop', () => {
    const { onFileChosen } = renderField({ isDesktop: true });
    const first = csv('first.csv');

    expect(screen.getByText('Drop a CSV file here, or choose one')).toBeInTheDocument();
    fireEvent.drop(screen.getByTestId('import-file-field'), {
      dataTransfer: { files: [first, csv('second.csv')], types: ['Files'] },
    });

    expect(onFileChosen).toHaveBeenCalledTimes(1);
    expect(onFileChosen).toHaveBeenCalledWith(first);
  });

  it('offers no drop text on a phone', () => {
    renderField({ isDesktop: false });

    expect(screen.queryByText('Drop a CSV file here, or choose one')).not.toBeInTheDocument();
  });

  it('shows an error as an alert with its hint, describing the input, with a danger border', () => {
    renderField({ error: { key: 'import.error.tooManyRows', hint: 'import.error.tooManyRowsHint' } });

    const alert = screen.getByTestId('import-upload-error');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent('! The file has more than 2,000 rows.');
    expect(screen.getByTestId('import-upload-error-hint')).toHaveTextContent(
      'Split it into files of up to 2,000 rows and import them one after another.',
    );
    expect(screen.getByTestId('import-file-input')).toHaveAccessibleDescription(/The file has more than 2,000 rows\./);
    expect(screen.getByTestId('import-file-field').className).toMatch(/danger/);
  });

  it('shows no hint for an error without one', () => {
    renderField({ error: { key: 'import.error.empty', hint: null } });

    expect(screen.getByTestId('import-upload-error')).toHaveTextContent('! The file is empty.');
    expect(screen.queryByTestId('import-upload-error-hint')).not.toBeInTheDocument();
  });

  it('has no alert, description or danger border without an error', () => {
    renderField();

    expect(screen.queryByTestId('import-upload-error')).not.toBeInTheDocument();
    expect(screen.getByTestId('import-file-input')).not.toHaveAttribute('aria-describedby');
    expect(screen.getByTestId('import-file-field').className).not.toMatch(/danger/);
  });
});
