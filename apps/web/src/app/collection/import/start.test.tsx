/**
 * Tests for: CollectionImportPage, Start step
 * Contract source: runs/run_20261225_123215/plan.md § Approach §7 and § Interface Contract (Page)
 * Covers criteria: #4, #5, #7, #8, #9, #10, #14 (source kept), #40
 *
 * CONTRACT_GAP: none.
 *
 * collection-import-api, collection-api, user-sets-api, analytics and next/navigation are mocked; the auth token
 * is real (a fake JWT in localStorage) so the remembered source is per account. No network.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { IMPORT_MAX_FILE_BYTES, type ImportPreviewResponse } from '@coin-collector/shared';
import CollectionImportPage from '@/app/collection/import/page';
import { ApiError } from '@/lib/api-client';
import { setStoredToken } from '@/lib/auth-token';
import { getCollection } from '@/lib/collection-api';
import { confirmImport, previewImport } from '@/lib/collection-import-api';
import { readImportSource, saveImportSource } from '@/lib/import-source';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/lib/analytics', () => ({ track: vi.fn() }));
vi.mock('@/lib/collection-api', () => ({ getCollection: vi.fn() }));
vi.mock('@/lib/collection-import-api', () => ({ previewImport: vi.fn(), confirmImport: vi.fn() }));
vi.mock('@/lib/user-sets-api', () => ({ getChecklistProgress: vi.fn(async () => []), createSet: vi.fn() }));

const previewMock = vi.mocked(previewImport);
const confirmMock = vi.mocked(confirmImport);

const RESPONSE: ImportPreviewResponse = {
  headers: ['Year', 'Country', 'Denomination'],
  delimiter: ',',
  mapping: { year: 0, country: 1, denomination: 2 },
  rows: [
    {
      line: 2,
      values: ['1950', 'USA', 'Cent'],
      status: 'matched',
      reason: null,
      coin: {
        id: 'coin-a',
        country: 'USA',
        denomination: 'Cent',
        year: 1950,
        mintMark: '',
        variety: '',
        name: 'Cent',
        owned: false,
        status: 'approved',
      },
      candidates: [],
      alreadyOwned: false,
      duplicateOfLine: null,
      grade: null,
      parsed: null,
    },
  ],
  summary: { total: 1, matched: 1, alreadyOwned: 0, duplicateInFile: 0, ambiguous: 0, unmatched: 0, invalid: 0, toImport: 1 },
  warnings: [],
};

function signIn(sub: string) {
  const payload = btoa(JSON.stringify({ sub })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
}

function stubDesktop(matches: boolean) {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches,
    media,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <CollectionImportPage />
    </QueryClientProvider>,
  );
  return { ...view, user: userEvent.setup({ applyAccept: false }) };
}

type User = ReturnType<typeof userEvent.setup>;

const csv = (name = 'coins.csv') => new File(['Year,Country,Denomination\n'], name, { type: 'text/csv' });
const input = () => screen.getByTestId('import-file-input');
const read = () => screen.getByTestId('import-upload-submit');

async function choose(user: User, file: File = csv()) {
  await user.upload(await screen.findByTestId('import-file-input'), file);
}

async function readFile(user: User) {
  await choose(user);
  await user.click(read());
}

beforeEach(() => {
  localStorage.clear();
  signIn('user-1');
  previewMock.mockReset();
  previewMock.mockResolvedValue(RESPONSE);
  confirmMock.mockReset();
  confirmMock.mockResolvedValue({ requested: 1, created: 1, alreadyOwned: 0, submitted: 0, ownedExisting: 0, skipped: [] });
  vi.mocked(getCollection).mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('first visit', () => {
  it('has the source picker and the file field, spreadsheet selected, Read my file disabled', async () => {
    renderPage();

    expect(await screen.findByTestId('import-start')).toContainElement(screen.getByTestId('import-source-picker'));
    expect(screen.getByTestId('import-start')).toContainElement(input());
    expect(screen.getByTestId('import-source-spreadsheet')).toBeChecked();
    expect(read()).toBeDisabled();
    expect(previewMock).not.toHaveBeenCalled();
  });

  it.each([
    [true, 'true'],
    [false, 'false'],
  ])('opens the how-to on desktop only (desktop: %s)', async (desktop, expanded) => {
    stubDesktop(desktop);
    renderPage();

    expect(await screen.findByTestId('import-howto-toggle')).toHaveAttribute('aria-expanded', expanded);
  });

  it('follows the selected source in the how-to title', async () => {
    const { user } = renderPage();

    await user.click(await screen.findByTestId('import-source-colnect'));

    expect(screen.getByTestId('import-howto-toggle')).toHaveTextContent('How do I get a CSV from Colnect?');
  });
});

describe('remembered source', () => {
  it('preselects what this account used, not another account', async () => {
    saveImportSource('user-1', 'ucoin');
    saveImportSource('user-2', 'colnect');
    renderPage();

    expect(await screen.findByTestId('import-source-ucoin')).toBeChecked();
  });

  it('is saved after a confirmed import, not after reading', async () => {
    const { user } = renderPage();
    await user.click(await screen.findByTestId('import-source-colnect'));
    await readFile(user);
    const confirm = await screen.findByTestId('import-confirm');
    expect(readImportSource('user-1')).toBe('spreadsheet');

    await user.click(confirm);
    await screen.findByTestId('import-result');

    expect(readImportSource('user-1')).toBe('colnect');
    expect(readImportSource('user-2')).toBe('spreadsheet');
  });

  it('is not saved when the confirm fails', async () => {
    confirmMock.mockRejectedValue(new ApiError(500, 'boom'));
    const { user } = renderPage();
    await user.click(await screen.findByTestId('import-source-colnect'));
    await readFile(user);

    await user.click(await screen.findByTestId('import-confirm'));
    await screen.findByTestId('import-confirm-error');

    expect(readImportSource('user-1')).toBe('spreadsheet');
  });

  it.each(['import-choose-another', 'import-start-over'])('keeps the source and drops the file after %s', async (testId) => {
    const { user } = renderPage();
    await user.click(await screen.findByTestId('import-source-open-numismat'));
    await readFile(user);
    expect(previewMock.mock.calls[0][2]).toBe('openNumismat');

    await user.click(await screen.findByTestId(testId));

    expect(screen.getByTestId('import-source-open-numismat')).toBeChecked();
    expect(read()).toBeDisabled();
    expect(screen.queryByTestId('import-file-line')).not.toBeInTheDocument();
  });
});

describe('file checks without a request', () => {
  it.each<[string, File, string, string]>([
    ['a .xlsx file', csv('coins.xlsx'), "This file doesn't look like a CSV file.", 'Save it as CSV from your spreadsheet or app'],
    [
      'a file over 5 MB',
      new File([new Uint8Array(IMPORT_MAX_FILE_BYTES + 1)], 'big.csv', { type: 'text/csv' }),
      'The file is larger than 5 MB.',
      'Remove columns you don’t need',
    ],
  ])('rejects %s', async (_name, file, message, hint) => {
    const { user } = renderPage();

    await choose(user, file);

    expect(screen.getByTestId('import-upload-error')).toHaveTextContent(message);
    expect(screen.getByTestId('import-upload-error-hint')).toHaveTextContent(hint);
    expect(read()).toBeDisabled();
    expect(previewMock).not.toHaveBeenCalled();
  });

  it('clears the error when another file is chosen, and accepts .CSV', async () => {
    const { user } = renderPage();
    await choose(user, csv('coins.xlsx'));

    await choose(user, csv('COINS.CSV'));

    expect(screen.queryByTestId('import-upload-error')).not.toBeInTheDocument();
    expect(read()).toBeEnabled();
  });
});

describe('server file errors', () => {
  it.each(['import-source-spreadsheet', 'import-source-colnect'])(
    'adds the too-many-rows hint and keeps the source %s',
    async (sourceId) => {
      previewMock.mockRejectedValue(new ApiError(400, 'IMPORT_TOO_MANY_ROWS'));
      const { user } = renderPage();
      await user.click(await screen.findByTestId(sourceId));
      await readFile(user);

      expect(await screen.findByTestId('import-upload-error')).toHaveTextContent('The file has more than 2,000 rows.');
      expect(screen.getByTestId('import-upload-error-hint')).toHaveTextContent('Split it into files of up to 2,000 rows');
      expect(screen.getByTestId(sourceId)).toBeChecked();

      await choose(user, csv('other.csv'));
      expect(screen.queryByTestId('import-upload-error')).not.toBeInTheDocument();
    },
  );

  it.each([
    ['IMPORT_NOT_UTF8', 400],
    ['IMPORT_EMPTY', 400],
    ['IMPORT_NO_DATA_ROWS', 400],
    ['Too Many Requests', 429],
  ])('shows %s with no hint, for an app source too', async (code, status) => {
    previewMock.mockRejectedValue(new ApiError(status, code));
    const { user } = renderPage();
    await user.click(await screen.findByTestId('import-source-ucoin'));
    await readFile(user);

    expect(await screen.findByTestId('import-upload-error')).toHaveAttribute('role', 'alert');
    expect(screen.queryByTestId('import-upload-error-hint')).not.toBeInTheDocument();
  });
});

describe('reading', () => {
  it('shows the status line, no enabled primary, and the waking notice after 3 seconds', async () => {
    previewMock.mockReturnValue(new Promise(() => undefined));
    vi.useFakeTimers();
    renderPage();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    fireEvent.change(input(), { target: { files: [csv()] } });
    fireEvent.click(read());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2900);
    });

    expect(screen.getByTestId('import-loading')).toHaveAttribute('role', 'status');
    expect(screen.getByTestId('import-loading-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('server-waking-notice')).not.toBeInTheDocument();
    for (const testId of ['import-upload-submit', 'import-confirm', 'import-next']) {
      const button = screen.queryByTestId(testId);
      if (button && button.closest('[hidden]') === null) expect(button).toBeDisabled();
    }

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(screen.getByTestId('server-waking-notice')).toBeInTheDocument();
  });

  it('shows the waking notice while a slow confirm runs', async () => {
    confirmMock.mockReturnValue(new Promise(() => undefined));
    const { user } = renderPage();
    await readFile(user);
    await user.click(await screen.findByTestId('import-confirm'));

    await waitFor(
      () => {
        expect(screen.getByTestId('server-waking-notice')).toBeInTheDocument();
      },
      { timeout: 4500 },
    );
  }, 10000);
});
