/**
 * Tests for: CollectionImportPage step 2 (add unmatched rows as own coins), with UnmatchedGroups,
 *            UnmatchedGroupRows, CatalogValueCombobox, ImportStepper and ImportSelectionBar through the page
 * Contract source: runs/run_20261211_063437/plan.md § Interface Contract and § Approach 8
 *                  and runs/run_20261212_220243/plan.md § Interface Contract (import-own-coins.ts buildSubmissions, Page: /collection/import)
 * Covers criteria: #13, #14, #15, #16, #17, #18, #19, #20, #21, #24 (from runs/run_20261211_063437/prd.md);
 *                  R38, own coins carry copies, price and note (from runs/run_20261212_220243/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * run_20261225_123215: step 1 is the new Review page (rows live in sections that are closed at load).
 *
 * jsdom has no matchMedia, so the phone list renders: the comboboxes are inside an expanded group.
 * Mocks: collection-import-api, collection-api (getCollection), catalog-api (getCatalog, getCatalogFacets),
 * user-sets-api (the Done step's checklists), auth-token, next/navigation.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  IMPORT_MAX_SUBMISSIONS,
  type CoinGrade,
  type ImportConfirmResponse,
  type ImportPreviewResponse,
  type ImportPreviewRow,
  type ImportRowDetails,
} from '@coin-collector/shared';
import CollectionImportPage from '@/app/collection/import/page';
import { ApiError } from '@/lib/api-client';
import { getStoredToken } from '@/lib/auth-token';
import { getCatalogFacets } from '@/lib/catalog-api';
import { getCollection } from '@/lib/collection-api';
import { confirmImport, previewImport } from '@/lib/collection-import-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/lib/auth-token', () => ({
  getStoredToken: vi.fn(),
  setStoredToken: vi.fn(),
  clearStoredToken: vi.fn(),
}));

vi.mock('@/lib/collection-import-api', () => ({
  previewImport: vi.fn(),
  confirmImport: vi.fn(),
}));

vi.mock('@/lib/collection-api', () => ({
  getCollection: vi.fn(),
}));

vi.mock('@/lib/catalog-api', () => ({
  getCatalog: vi.fn(),
  getCatalogFacets: vi.fn(),
}));

vi.mock('@/lib/user-sets-api', () => ({
  getChecklistProgress: vi.fn(async () => []),
  createSet: vi.fn(),
}));

const previewImportMock = vi.mocked(previewImport);
const confirmImportMock = vi.mocked(confirmImport);

function unmatched(
  line: number,
  countryRaw: string,
  denominationRaw: string,
  year: number,
  prefill: { country?: string; denomination?: string } = {},
  grade: CoinGrade | null = null,
  details?: ImportRowDetails,
): ImportPreviewRow {
  return {
    line,
    values: [String(year), countryRaw, denominationRaw],
    status: 'unmatched',
    reason: 'country_not_recognised',
    coin: null,
    candidates: [],
    alreadyOwned: false,
    duplicateOfLine: null,
    grade,
    parsed: {
      country: prefill.country ?? null,
      countryRaw,
      denomination: prefill.denomination ?? null,
      denominationRaw,
      year,
      mintMark: '',
      variety: '',
    },
    ...(details ? { details } : {}),
  };
}

const MATCHED: ImportPreviewRow = {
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
    name: 'USA Cent',
    owned: false,
    status: 'approved',
  },
  candidates: [],
  alreadyOwned: false,
  duplicateOfLine: null,
  grade: null,
  parsed: null,
};

// Ready group (prefilled) of two rows, and a group of one row that still needs both values.
const USA_PREFILL = { country: 'USA', denomination: 'Cent' };
const READY_1 = unmatched(3, 'U.S.', 'penny', 1961, USA_PREFILL, 'VF');
const READY_2 = unmatched(4, 'U.S.', 'penny', 1962, USA_PREFILL);
const NOT_READY = unmatched(5, 'Kanada', '1c', 1967);

function previewResponse(rows: ImportPreviewRow[], mapping: ImportPreviewResponse['mapping'] = { year: 0, country: 1, denomination: 2 }): ImportPreviewResponse {
  return {
    headers: ['Year', 'Country', 'Denomination'],
    delimiter: ',',
    mapping,
    rows,
    summary: {
      total: rows.length,
      matched: 1,
      alreadyOwned: 0,
      duplicateInFile: 0,
      ambiguous: 0,
      unmatched: rows.length - 1,
      invalid: 0,
      toImport: 1,
    },
    warnings: [],
  };
}

function confirmResponse(overrides: Partial<ImportConfirmResponse> = {}): ImportConfirmResponse {
  return { requested: 1, created: 1, alreadyOwned: 0, submitted: 0, ownedExisting: 0, skipped: [], ...overrides };
}

type User = ReturnType<typeof userEvent.setup>;

async function reachStep2(
  rows: ImportPreviewRow[] = [MATCHED, READY_1, READY_2, NOT_READY],
  options: { mapping?: ImportPreviewResponse['mapping']; onStep1?: (user: User) => Promise<void> } = {},
): Promise<User> {
  previewImportMock.mockResolvedValue(previewResponse(rows, options.mapping));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <CollectionImportPage />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  const file = new File(['Year,Country,Denomination\n'], 'c.csv', { type: 'text/csv' });
  await user.upload(await screen.findByTestId('import-file-input'), file);
  await user.click(screen.getByTestId('import-upload-submit'));
  await screen.findByTestId('import-next');
  if (options.onStep1) await options.onStep1(user);
  await user.click(await screen.findByTestId('import-next'));
  await screen.findByTestId('import-own-step');
  return user;
}

const groups = () => screen.getAllByTestId('import-own-group');
const groupCheckbox = (index: number) => within(groups()[index]).getByTestId('import-own-group-checkbox');
const expand = (user: User, index: number) => user.click(within(groups()[index]).getByTestId('import-own-group-toggle'));
const rowByLine = (line: number) => {
  const found = screen.getAllByTestId('import-own-row').find((el) => el.getAttribute('data-line') === String(line));
  if (!found) throw new Error(`no step 2 row for line ${line}`);
  return found;
};
const rowCheckbox = (line: number) => within(rowByLine(line)).getByTestId('import-own-row-checkbox');

async function chooseNewValue(user: User, groupIndex: number, field: 'country' | 'denomination', text: string) {
  const testId = `import-own-group-${field}`;
  await user.type(within(groups()[groupIndex]).getByTestId(testId), text);
  await user.click(screen.getByTestId(`${testId}-add`));
}

const denominationOptions = () =>
  screen.queryAllByTestId('import-own-group-denomination-option').map((el) => el.getAttribute('data-value'));

function captureDownloads() {
  const blobs: Blob[] = [];
  const names: string[] = [];
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: (blob: Blob) => {
      blobs.push(blob);
      return 'blob:rows';
    },
  });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: () => undefined });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  return { blobs, names, restore: () => click.mockRestore() };
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
}

describe('CollectionImportPage step 2', () => {
  beforeEach(() => {
    previewImportMock.mockReset();
    confirmImportMock.mockReset();
    confirmImportMock.mockResolvedValue(confirmResponse());
    vi.mocked(getStoredToken).mockReturnValue('tok-abc');
    vi.mocked(getCatalogFacets).mockReset();
    vi.mocked(getCatalogFacets).mockResolvedValue({ countries: ['USA'], denominations: ['Cent'] });
    vi.mocked(getCollection).mockReset();
    vi.mocked(getCollection).mockResolvedValue([]);
  });

  it('shows the heading, the groups and nothing selected', async () => {
    await reachStep2();

    expect(screen.getByTestId('import-own-heading')).toHaveTextContent("3 rows aren't in the catalog");
    expect(screen.getByTestId('import-own-heading')).toHaveFocus();
    expect(screen.getByTestId('import-step-own')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByTestId('import-own-from-step1')).toHaveTextContent('From step 1: 1 matched coin will be added.');
    expect(screen.getByTestId('import-bar-status')).toHaveTextContent(`0 of ${IMPORT_MAX_SUBMISSIONS} selected`);

    expect(groups()).toHaveLength(2);
    expect(within(groups()[0]).getByTestId('import-own-group-label')).toHaveTextContent('U.S. · penny');
    expect(within(groups()[1]).getByTestId('import-own-group-label')).toHaveTextContent('Kanada · 1c');
    expect(groupCheckbox(0)).not.toBeChecked();
    expect(groupCheckbox(0)).toBeEnabled();
    expect(groupCheckbox(1)).toBeDisabled();
    expect(within(groups()[1]).getByTestId('import-own-group-hint')).toHaveTextContent(
      'Choose a country and denomination',
    );
    expect(within(groups()[0]).queryByTestId('import-own-group-hint')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-own-cap-notice')).not.toBeInTheDocument();
  });

  it('makes a group ready once both values are chosen', async () => {
    const user = await reachStep2();
    await expand(user, 1);

    await chooseNewValue(user, 1, 'country', 'Canada');
    expect(within(groups()[1]).getByTestId('import-own-group-hint')).toHaveTextContent('Choose a denomination');
    expect(groupCheckbox(1)).toBeDisabled();

    await chooseNewValue(user, 1, 'denomination', '1 Cent');
    expect(within(groups()[1]).queryByTestId('import-own-group-hint')).not.toBeInTheDocument();
    expect(groupCheckbox(1)).toBeEnabled();
  });

  it("lists the denominations of the group's catalog country, and all of them for a new country", async () => {
    vi.mocked(getCatalogFacets).mockImplementation(async (country?: string) => {
      if (!country) return { countries: ['USA'], denominations: ['Cent', 'Peso'] };
      return { countries: ['USA'], denominations: country === 'USA' ? ['Cent'] : [] };
    });
    // The first group has a catalog country and no denomination yet, so its input is empty.
    const user = await reachStep2([MATCHED, unmatched(3, 'U.S.', 'penny', 1961, { country: 'USA' }), NOT_READY]);

    await expand(user, 0);
    await user.click(within(groups()[0]).getByTestId('import-own-group-denomination'));
    await waitFor(() => {
      expect(denominationOptions()).toEqual(['Cent']);
    });
    await user.keyboard('{Escape}');

    await expand(user, 1);
    await chooseNewValue(user, 1, 'country', 'Canada');
    await user.click(within(groups()[1]).getByTestId('import-own-group-denomination'));
    await waitFor(() => {
      expect(denominationOptions()).toEqual(['Cent', 'Peso']);
    });
  });

  it('downloads the rows that are not selected from step 2', async () => {
    const user = await reachStep2();
    await expand(user, 0);
    await user.click(rowCheckbox(3));
    const downloads = captureDownloads();

    await user.click(screen.getByTestId('import-own-download'));

    expect(downloads.names).toEqual(['rows-not-imported.csv']);
    const text = await readBlob(downloads.blobs[0]);
    expect(text).toContain('Year,Country,Denomination,Reason');
    expect(text).not.toContain('1961');
    expect(text).toContain('1962,U.S.,penny,Not selected');
    expect(text).toContain('1967,Kanada,1c,Not selected');
    expect(confirmImportMock).not.toHaveBeenCalled();
    downloads.restore();
  });

  it('selects a group, shows a mixed state after unticking a row, and counts in the bar', async () => {
    const user = await reachStep2();

    await user.click(groupCheckbox(0));
    expect(groupCheckbox(0)).toBeChecked();
    expect(within(groups()[0]).getByTestId('import-own-group-selected')).toHaveTextContent('2 / 2');
    await waitFor(() => {
      expect(screen.getByTestId('import-bar-status')).toHaveTextContent(`2 of ${IMPORT_MAX_SUBMISSIONS} selected`);
    });

    await expand(user, 0);
    await user.click(rowCheckbox(4));

    expect(groupCheckbox(0)).not.toBeChecked();
    expect((groupCheckbox(0) as HTMLInputElement).indeterminate).toBe(true);
    expect(within(groups()[0]).getByTestId('import-own-group-selected')).toHaveTextContent('1 / 2');
  });

  it('ticks every ready group at once, leaving unready groups out', async () => {
    const user = await reachStep2();

    await user.click(screen.getByTestId('import-own-select-all'));

    expect(groupCheckbox(0)).toBeChecked();
    expect(groupCheckbox(1)).not.toBeChecked();
    await user.click(screen.getByTestId('import-confirm'));
    await waitFor(() => {
      expect(confirmImportMock).toHaveBeenCalledTimes(1);
    });
    expect(confirmImportMock.mock.calls[0][2]?.map((s) => s.line)).toEqual([3, 4]);
  });

  it('sends the matched ids and one submission per selected row with the edited values', async () => {
    const user = await reachStep2();
    await user.click(groupCheckbox(0));
    await expand(user, 0);
    fireEvent.change(within(rowByLine(4)).getByTestId('import-own-row-year'), { target: { value: '1963' } });
    fireEvent.change(within(rowByLine(4)).getByTestId('import-own-row-mint-mark'), { target: { value: 'D' } });
    fireEvent.change(within(rowByLine(4)).getByTestId('import-own-row-variety'), { target: { value: 'Proof' } });

    await user.click(screen.getByTestId('import-confirm'));

    await waitFor(() => {
      expect(confirmImportMock).toHaveBeenCalledTimes(1);
    });
    const [coinIds, , submissions] = confirmImportMock.mock.calls[0];
    expect(coinIds).toEqual(['coin-a']);
    expect(submissions).toStrictEqual([
      { line: 3, country: 'USA', denomination: 'Cent', year: 1961, mintMark: '', variety: '', grade: 'VF' },
      { line: 4, country: 'USA', denomination: 'Cent', year: 1963, mintMark: 'D', variety: 'Proof' },
    ]);
  });

  it('carries the copies, price with its currency and note of a selected row on its submission (R38)', async () => {
    const withDetails = unmatched(3, 'U.S.', 'penny', 1961, USA_PREFILL, null, {
      quantity: 3,
      pricePaid: '45.50',
      currency: 'GBP',
      note: 'from my grandfather',
    });
    const plain = unmatched(4, 'U.S.', 'penny', 1962, USA_PREFILL);
    const user = await reachStep2([MATCHED, withDetails, plain], {
      mapping: { year: 0, country: 1, denomination: 2, copies: 3, totalPaid: 4, note: 5 },
    });
    await user.click(groupCheckbox(0));

    await user.click(screen.getByTestId('import-confirm'));

    await waitFor(() => {
      expect(confirmImportMock).toHaveBeenCalledTimes(1);
    });
    const submissions = confirmImportMock.mock.calls[0][2];
    expect(submissions).toStrictEqual([
      {
        line: 3,
        country: 'USA',
        denomination: 'Cent',
        year: 1961,
        mintMark: '',
        variety: '',
        quantity: 3,
        pricePaid: '45.50',
        currency: 'GBP',
        note: 'from my grandfather',
      },
      { line: 4, country: 'USA', denomination: 'Cent', year: 1962, mintMark: '', variety: '' },
    ]);
  });

  it('gives a price with no currency the "Prices with no currency are in" select, and keeps a price that names its own', async () => {
    const noCurrency = unmatched(3, 'U.S.', 'penny', 1961, USA_PREFILL, null, {
      quantity: null,
      pricePaid: '10.00',
      currency: null,
      note: null,
    });
    const ownCurrency = unmatched(4, 'U.S.', 'penny', 1962, USA_PREFILL, null, {
      quantity: null,
      pricePaid: '20.00',
      currency: 'CHF',
      note: null,
    });
    const user = await reachStep2([MATCHED, noCurrency, ownCurrency], {
      mapping: { year: 0, country: 1, denomination: 2, totalPaid: 3 },
      onStep1: async (u) => {
        await u.selectOptions(screen.getByTestId('import-default-currency'), 'EUR');
      },
    });
    await user.click(groupCheckbox(0));

    await user.click(screen.getByTestId('import-confirm'));

    await waitFor(() => {
      expect(confirmImportMock).toHaveBeenCalledTimes(1);
    });
    const submissions = confirmImportMock.mock.calls[0][2];
    expect(submissions?.map((s) => [s.line, s.pricePaid, s.currency])).toEqual([
      [3, '10.00', 'EUR'],
      [4, '20.00', 'CHF'],
    ]);
  });

  it('flags a year out of range on blur, deselects the row and clears the error when fixed', async () => {
    const user = await reachStep2();
    await user.click(groupCheckbox(0));
    await expand(user, 0);
    const year = within(rowByLine(3)).getByTestId('import-own-row-year');

    fireEvent.change(year, { target: { value: '999' } });
    fireEvent.blur(year);

    expect(year).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('import-own-row-year-error')).toHaveTextContent(
      `Line 3: year must be between 1000 and ${new Date().getFullYear() + 1}.`,
    );
    expect(rowCheckbox(3)).not.toBeChecked();
    expect(rowCheckbox(3)).toBeDisabled();
    expect(rowCheckbox(4)).toBeChecked();
    expect(within(groups()[0]).getByTestId('import-own-group-fix-count')).toHaveTextContent('1 row needs a fix');

    fireEvent.change(year, { target: { value: '1970' } });
    fireEvent.blur(year);

    expect(screen.queryByTestId('import-own-row-year-error')).not.toBeInTheDocument();
    expect(rowCheckbox(3)).toBeEnabled();
  });

  it('checks selected years on confirm and sends nothing while one is empty', async () => {
    const user = await reachStep2();
    await user.click(groupCheckbox(0));
    await expand(user, 0);
    fireEvent.change(within(rowByLine(3)).getByTestId('import-own-row-year'), { target: { value: '' } });

    fireEvent.click(screen.getByTestId('import-confirm'));

    expect(await screen.findByTestId('import-own-row-year-error')).toHaveTextContent('Line 3: enter a year.');
    expect(confirmImportMock).not.toHaveBeenCalled();
    expect(rowCheckbox(3)).not.toBeChecked();
  });

  it('keeps choices and selection after going back to step 1 and returning', async () => {
    const user = await reachStep2();
    await user.click(groupCheckbox(0));

    await user.click(screen.getByTestId('import-back'));
    expect(screen.getByTestId('import-file-line')).toBeInTheDocument();
    await user.click(screen.getByTestId('import-next'));

    expect(groupCheckbox(0)).toBeChecked();

    await user.click(screen.getByTestId('import-step-matches-link'));
    expect(screen.queryByTestId('import-own-step')).not.toBeInTheDocument();
    expect(screen.getByTestId('import-title')).toHaveFocus();
  });

  it('drops a row skipped on step 1 from what is sent', async () => {
    const user = await reachStep2();
    await user.click(groupCheckbox(0));
    await user.click(screen.getByTestId('import-back'));
    const toggle = within(screen.getByTestId('import-section-not-in-catalog')).getByTestId('import-section-toggle');
    if (toggle.getAttribute('aria-expanded') === 'false') await user.click(toggle);
    const line4 = screen.getAllByTestId('import-row').find((el) => el.getAttribute('data-line') === '4');
    if (!line4) throw new Error('no review row for line 4');
    await user.click(within(line4).getByTestId('import-row-skip'));
    await user.click(screen.getByTestId('import-next'));

    await user.click(screen.getByTestId('import-confirm'));

    await waitFor(() => {
      expect(confirmImportMock).toHaveBeenCalledTimes(1);
    });
    expect(confirmImportMock.mock.calls[0][2]?.map((s) => s.line)).toEqual([3]);
  });

  it(`stops at ${IMPORT_MAX_SUBMISSIONS} selected rows and says so`, async () => {
    const many = Array.from({ length: IMPORT_MAX_SUBMISSIONS + 1 }, (_, i) =>
      unmatched(i + 3, 'U.S.', 'penny', 1961, USA_PREFILL),
    );
    const extra = unmatched(IMPORT_MAX_SUBMISSIONS + 4, 'Mex', 'Peso', 1970, USA_PREFILL);
    const user = await reachStep2([MATCHED, ...many, extra]);

    await user.click(screen.getByTestId('import-own-select-all'));

    expect(screen.getByTestId('import-own-cap-notice')).toHaveAttribute('role', 'status');
    await waitFor(() => {
      expect(screen.getByTestId('import-bar-status')).toHaveTextContent('the most for one import');
    });
    expect(groupCheckbox(1)).toBeDisabled();
    expect(within(groups()[1]).getByTestId('import-own-group-limit')).toHaveTextContent('limit reached');

    await user.click(screen.getByTestId('import-confirm'));
    await waitFor(() => {
      expect(confirmImportMock).toHaveBeenCalledTimes(1);
    });
    expect(confirmImportMock.mock.calls[0][2]).toHaveLength(IMPORT_MAX_SUBMISSIONS);
  }, 20000);

  it('shows ten groups, then the rest on request', async () => {
    const rows = Array.from({ length: 11 }, (_, i) => unmatched(i + 3, `Land ${i}`, 'Unit', 1960));
    const user = await reachStep2([MATCHED, ...rows]);

    expect(groups()).toHaveLength(10);
    await user.click(screen.getByTestId('import-own-show-more-groups'));
    expect(groups()).toHaveLength(11);
  });

  it('shows four rows of a group, then the rest on request', async () => {
    const rows = Array.from({ length: 6 }, (_, i) => unmatched(i + 3, 'U.S.', 'penny', 1961 + i, USA_PREFILL));
    const user = await reachStep2([MATCHED, ...rows]);

    await expand(user, 0);
    expect(within(groups()[0]).getByTestId('import-own-group-toggle')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByTestId('import-own-row')).toHaveLength(4);
    await user.click(screen.getByTestId('import-own-show-more-rows'));
    expect(screen.getAllByTestId('import-own-row')).toHaveLength(6);
  });

  it('disables Back and reads "Importing…" while confirm runs', async () => {
    const user = await reachStep2();
    let resolve: (value: ImportConfirmResponse) => void = () => undefined;
    confirmImportMock.mockReturnValue(new Promise((r) => (resolve = r)));

    await user.click(screen.getByTestId('import-confirm'));

    await waitFor(() => {
      expect(screen.getByTestId('import-confirm')).toHaveTextContent('Importing…');
    });
    expect(screen.getByTestId('import-confirm')).toBeDisabled();
    expect(screen.getByTestId('import-back')).toBeDisabled();
    resolve(confirmResponse());
    await screen.findByTestId('import-result');
  });

  it('keeps everything and links to My submissions when the pending cap rejects the import', async () => {
    const user = await reachStep2();
    await user.click(groupCheckbox(0));
    confirmImportMock.mockRejectedValue(new ApiError(400, 'IMPORT_TOO_MANY_PENDING'));

    await user.click(screen.getByTestId('import-confirm'));

    const alert = await screen.findByTestId('import-confirm-error');
    expect(alert).toHaveTextContent('You can have at most 1,000 coins waiting for review.');
    expect(alert).toHaveTextContent('Nothing was imported.');
    expect(screen.getByTestId('import-pending-cap-link')).toHaveAttribute('href', '/catalog/mine');
    expect(screen.getByTestId('import-own-step')).toBeInTheDocument();
    expect(groupCheckbox(0)).toBeChecked();
  });

  it('shows the submitted and skipped counts and lists the skipped rows on the done screen', async () => {
    const user = await reachStep2();
    await user.click(groupCheckbox(0));
    confirmImportMock.mockResolvedValue(
      confirmResponse({ submitted: 1, skipped: [{ line: 4, reason: 'already_submitted' }] }),
    );

    await user.click(screen.getByTestId('import-confirm'));

    await screen.findByTestId('import-result');
    expect(screen.getByTestId('import-result-title')).toHaveFocus();
    // CONTRACT_GAP: whether these testids wrap the number alone or "{label} {n}" is not specified.
    for (const testId of ['import-result-imported', 'import-result-submitted', 'import-result-skipped-others']) {
      expect(screen.getByTestId(testId).textContent?.match(/\d+/g)).toEqual(['1']);
    }
    expect(screen.getByTestId('import-result-skipped-text')).toHaveTextContent(
      '1 row was already submitted by someone else',
    );
    // line 4 (skipped by the server) and line 5 (never selected)
    expect(screen.getByTestId('import-result-not-imported-title')).toHaveTextContent('2 rows were not imported');
  });

  it('starts clean again after "Import another file"', async () => {
    const user = await reachStep2();
    await user.click(groupCheckbox(0));
    await user.click(screen.getByTestId('import-confirm'));
    await user.click(await screen.findByTestId('import-result-again'));

    const file = new File(['Year,Country,Denomination\n'], 'c.csv', { type: 'text/csv' });
    await user.upload(screen.getByTestId('import-file-input'), file);
    await user.click(screen.getByTestId('import-upload-submit'));
    await user.click(await screen.findByTestId('import-next'));

    expect(groupCheckbox(0)).not.toBeChecked();
  });
});
