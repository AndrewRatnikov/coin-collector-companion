/**
 * Tests for: ReportDrawer (with ReportCategoryFieldset, ReportSentView and ReportExistingView inside it)
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Web: the report drawer and § Interface Contract →
 *                  Component: ReportDrawer, ReportCategoryFieldset, ReportSentView, ReportExistingView
 * Covers criteria: #9, #10, #11, #12, #13, #14, #21 (from prd.md), R4 to R9, R13 to R16 of the brief
 *
 * CONTRACT_GAP: none.
 *
 * The API wrapper `createDataReport` and the analytics module are mocked (no network); the real
 * useCreateDataReport hook and the real Sheet and ConfirmDialog run. jsdom has no matchMedia, so the drawer is the
 * bottom sheet unless a test installs a matchMedia stub (`installViewport`). Radio test ids are listed as literals.
 * Fake timers are used only for the 3-second "Waking the server" test, and advanced inside act().
 */

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, DataReportCategory, MyDataReport } from '@coin-collector/shared';
import { ReportDrawer } from '@/components/reports/report-drawer';
import { track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';
import { createDataReport } from '@/lib/data-reports-api';
import { I18nProvider } from '@/lib/i18n/i18n-context';

vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
  getFirstTouchChannel: vi.fn(() => 'direct'),
}));

vi.mock('@/lib/data-reports-api', () => ({
  createDataReport: vi.fn(),
  getMyDataReports: vi.fn(),
  getAdminDataReports: vi.fn(),
  getAdminDataReportsOpenCount: vi.fn(),
  resolveDataReport: vi.fn(),
}));

const trackMock = vi.mocked(track);
const createMock = vi.mocked(createDataReport);

const RADIO = {
  photo: 'report-category-radio-photo',
  photo_licence: 'report-category-radio-photo_licence',
  mintage: 'report-category-radio-mintage',
  key_date: 'report-category-radio-key_date',
  year: 'report-category-radio-year',
  mint_mark: 'report-category-radio-mint_mark',
  specs: 'report-category-radio-specs',
  duplicate: 'report-category-radio-duplicate',
  other: 'report-category-radio-other',
} as const;

const RADIO_ORDER = Object.values(RADIO);
const ALL_CATEGORIES = Object.keys(RADIO) as DataReportCategory[];

const COIN: CatalogCoin = {
  id: '7e57c011-0000-4000-8000-000000000001',
  country: 'USA',
  denomination: '1 Cent',
  year: 1909,
  mintMark: 'S',
  variety: 'VDB',
  name: 'Lincoln Wheat Cent',
  ...NO_COIN_PHOTOS,
  diameterMm: 19.05,
  weightG: 3.11,
  thicknessMm: 1.55,
  material: 'Bronze',
  mintage: 484000,
  isKeyDate: true,
  status: 'approved',
  submittedAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

function makeReport(overrides: Partial<MyDataReport> = {}): MyDataReport {
  return {
    id: 'report-1',
    coinId: COIN.id,
    coin: { id: COIN.id, country: 'USA', denomination: '1 Cent', year: 1909, mintMark: 'S', variety: 'VDB', name: 'Lincoln Wheat Cent' },
    category: 'mintage',
    suggestedValue: '500000',
    shownValue: '484000',
    sourceUrl: null,
    note: null,
    status: 'open',
    reply: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    resolvedAt: null,
    ...overrides,
  };
}

interface DrawerProps {
  open?: boolean;
  coin?: CatalogCoin;
  initialCategory?: DataReportCategory | null;
  reports?: MyDataReport[] | undefined;
  reportsLoading?: boolean;
  reportsFailed?: boolean;
  onClose?: () => void;
}

let client: QueryClient;

function ui(props: DrawerProps = {}, locale: 'en' | 'es' = 'en') {
  const { reports = [] } = props;
  return (
    <QueryClientProvider client={client}>
      <I18nProvider initialLocale={locale}>
        <ReportDrawer
          open={props.open ?? true}
          coin={props.coin ?? COIN}
          initialCategory={props.initialCategory ?? null}
          reports={'reports' in props ? props.reports : reports}
          reportsLoading={props.reportsLoading ?? false}
          reportsFailed={props.reportsFailed ?? false}
          onClose={props.onClose ?? (() => {})}
        />
      </I18nProvider>
    </QueryClientProvider>
  );
}

function renderDrawer(props: DrawerProps = {}, locale: 'en' | 'es' = 'en') {
  const view = render(ui(props, locale));
  return {
    ...view,
    update: (next: DrawerProps, nextLocale: 'en' | 'es' = locale) => view.rerender(ui(next, nextLocale)),
  };
}

function installViewport(initialDesktop: boolean) {
  let desktop = initialDesktop;
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return desktop;
    },
    media: query,
    addEventListener: (_type: string, listener: () => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: () => void) => {
      listeners.delete(listener);
    },
  }));
  return {
    setDesktop(next: boolean) {
      desktop = next;
      act(() => {
        listeners.forEach((listener) => listener());
      });
    },
  };
}

const stubDesktop = () => installViewport(true);

function change(testId: string, value: string) {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

function pick(category: DataReportCategory) {
  fireEvent.click(screen.getByTestId(RADIO[category]));
}

function send() {
  fireEvent.click(screen.getByTestId('report-send'));
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  trackMock.mockClear();
  createMock.mockReset();
  createMock.mockResolvedValue(makeReport({ id: 'created' }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.style.overflow = '';
});

describe('ReportDrawer: layout (criteria #9, #10)', () => {
  it('is the bottom sheet under 900px, with the title and coin heading in the body and no title row', () => {
    renderDrawer();

    expect(screen.getByTestId('sheet').className).toContain('items-end');
    expect(screen.getByRole('dialog', { name: 'Report a data issue' })).toBe(screen.getByTestId('sheet-panel'));
    const heading = screen.getByTestId('report-drawer-heading');
    expect(heading).toHaveTextContent('Report a data issue');
    expect(heading).toHaveTextContent('Lincoln Wheat Cent');
    expect(screen.queryByTestId('sheet-description')).not.toBeInTheDocument();
  });

  it('is the right drawer from 900px, 480px wide, with the coin in the title row and no body heading', () => {
    stubDesktop();
    renderDrawer();

    expect(screen.getByTestId('sheet').className).toContain('justify-end');
    expect(screen.getByTestId('sheet-panel').className).toContain('max-w-[480px]');
    expect(screen.getByTestId('sheet-description')).toHaveTextContent('Lincoln Wheat Cent');
    expect(screen.queryByTestId('report-drawer-heading')).not.toBeInTheDocument();
  });

  it('renders nothing while closed', () => {
    renderDrawer({ open: false });

    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(screen.queryByTestId('report-drawer')).not.toBeInTheDocument();
  });

  it('shows a fieldset with the legend and nine radio rows in the brief order', () => {
    renderDrawer();

    const fieldset = screen.getByTestId('report-category-fieldset');
    expect(fieldset.tagName).toBe('FIELDSET');
    expect(within(fieldset).getByText('What looks wrong?')).toBeInTheDocument();
    const radios = within(fieldset).getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('data-testid'))).toEqual(RADIO_ORDER);
    for (const radio of radios) expect(radio).not.toBeChecked();
  });

  it('labels the rows with the short category names (specs reads "Specs")', () => {
    renderDrawer();

    expect(screen.getByTestId('report-category-photo')).toHaveTextContent('Wrong photo or wrong side');
    expect(screen.getByTestId('report-category-photo_licence')).toHaveTextContent('Photo licence or attribution');
    expect(screen.getByTestId('report-category-mint_mark')).toHaveTextContent('Mint mark or variety');
    expect(screen.getByTestId('report-category-specs')).toHaveTextContent('Specs');
    expect(screen.getByTestId('report-category-specs')).not.toHaveTextContent('diameter');
    expect(screen.getByTestId('report-category-other')).toHaveTextContent('Something else');
  });

  it('shows the current value beside each category that has one (R3)', () => {
    renderDrawer();

    expect(screen.getByTestId('report-category-now-mintage')).toHaveTextContent('now 484,000');
    expect(screen.getByTestId('report-category-now-key_date')).toHaveTextContent('now Yes');
    expect(screen.getByTestId('report-category-now-year')).toHaveTextContent('now 1909');
    expect(screen.getByTestId('report-category-now-mint_mark')).toHaveTextContent('now S · VDB');
    expect(screen.getByTestId('report-category-now-specs')).toHaveTextContent('now 19.05 mm · 3.11 g · 1.55 mm · Bronze');
    for (const id of ['report-category-photo', 'report-category-photo_licence', 'report-category-duplicate', 'report-category-other']) {
      expect(screen.getByTestId(id)).not.toHaveTextContent('now');
    }
  });

  it('follows another coin: not recorded, No and none', () => {
    renderDrawer({
      coin: { ...COIN, mintage: null, isKeyDate: false, mintMark: '', variety: '', diameterMm: null, weightG: null, thicknessMm: null, material: null },
    });

    expect(screen.getByTestId('report-category-now-mintage')).toHaveTextContent('now not recorded');
    expect(screen.getByTestId('report-category-now-key_date')).toHaveTextContent('now No');
    expect(screen.getByTestId('report-category-now-mint_mark')).toHaveTextContent('now none');
    expect(screen.getByTestId('report-category-now-specs')).toHaveTextContent('now not recorded');
  });

  it('shows the optional link input, the note, and the counter in the page number format', () => {
    renderDrawer();

    expect(screen.getByLabelText('Source link (optional)')).toBe(screen.getByTestId('report-source-input'));
    expect(screen.getByTestId('report-source-input')).toHaveAttribute('type', 'url');
    expect(screen.getByLabelText('Anything else we should know? (optional)')).toBe(screen.getByTestId('report-note-input'));
    expect(screen.getByTestId('report-note-input')).not.toHaveAttribute('maxlength');
    expect(screen.getByTestId('report-note-counter')).toHaveTextContent('0 / 1,000');
  });

  it('counts the trimmed note length as you type', () => {
    renderDrawer();

    change('report-note-input', '  abc  ');
    expect(screen.getByTestId('report-note-counter')).toHaveTextContent('3 / 1,000');

    change('report-note-input', 'abcdefgh');
    expect(screen.getByTestId('report-note-counter')).toHaveTextContent('8 / 1,000');
  });

  it('phone footer: the first sentence only, and a single Send button', () => {
    renderDrawer();

    const text = screen.getByTestId('report-footer-text');
    expect(text).toHaveTextContent('Only you and the catalog editors see this.');
    expect(text).not.toHaveTextContent("A report doesn't change the coin straight away");
    expect(screen.getByTestId('report-send')).toHaveTextContent('Send report');
    expect(screen.queryByTestId('report-cancel')).not.toBeInTheDocument();
    expect(screen.getByTestId('sheet-footer')).toContainElement(screen.getByTestId('report-send'));
  });

  it('desktop footer: both sentences, Cancel and Send', () => {
    stubDesktop();
    renderDrawer();

    const text = screen.getByTestId('report-footer-text');
    expect(text).toHaveTextContent(
      "Only you and the catalog editors see this. A report doesn't change the coin straight away: an editor checks it first.",
    );
    expect(screen.getByTestId('report-cancel')).toHaveTextContent('Cancel');
    expect(screen.getByTestId('report-send')).toHaveTextContent('Send report');
    expect(screen.getByTestId('sheet-footer')).toContainElement(screen.getByTestId('report-cancel'));
  });

  it('moves focus to the first radio on open on the phone sheet', () => {
    renderDrawer();
    expect(screen.getByTestId(RADIO.photo)).toHaveFocus();
  });

  it('moves focus to the first radio on open on the desktop drawer too', () => {
    stubDesktop();
    renderDrawer();
    expect(screen.getByTestId(RADIO.photo)).toHaveFocus();
  });

  it('is in Spanish with the Spanish dictionary, including the counter format', () => {
    renderDrawer({}, 'es');

    expect(screen.getByText('¿Qué parece incorrecto?')).toBeInTheDocument();
    expect(screen.getByTestId('report-send')).toHaveTextContent('Enviar informe');
    expect(screen.getByTestId('report-category-now-mintage')).toHaveTextContent('ahora 484.000');
    expect(screen.getByTestId('report-category-now-key_date')).toHaveTextContent('ahora Sí');
    expect(screen.getByTestId('report-note-counter')).toHaveTextContent('0 / 1.000');
  });
});

describe('ReportDrawer: the correct-value field (R4)', () => {
  it('shows no field until a category is chosen, and none for categories without one', () => {
    renderDrawer();
    expect(screen.queryByTestId('report-value-input')).not.toBeInTheDocument();
    expect(screen.queryByTestId('report-value-select')).not.toBeInTheDocument();

    pick('photo');
    expect(screen.queryByTestId('report-value-input')).not.toBeInTheDocument();
    expect(screen.queryByTestId('report-value-select')).not.toBeInTheDocument();

    pick('other');
    expect(screen.queryByTestId('report-value-input')).not.toBeInTheDocument();
  });

  it.each([
    ['mintage', 'Correct mintage (optional)', 'numeric'],
    ['year', 'Correct year (optional)', 'numeric'],
    ['mint_mark', 'Correct mint mark or variety (optional)', null],
    ['specs', 'Correct values (optional)', null],
    ['duplicate', 'Link to the other coin (optional)', null],
  ] as const)('%s shows a text field labelled "%s"', (category, label, inputMode) => {
    renderDrawer();

    pick(category);

    const input = screen.getByTestId('report-value-input');
    expect(screen.getByLabelText(label)).toBe(input);
    expect(input).toHaveAttribute('type', 'text');
    if (inputMode) expect(input).toHaveAttribute('inputmode', inputMode);
    else expect(input).not.toHaveAttribute('inputmode', 'numeric');
  });

  it('gives specs its placeholder', () => {
    renderDrawer();

    pick('specs');

    expect(screen.getByTestId('report-value-input')).toHaveAttribute('placeholder', 'for example 19.00 mm, 3.11 g');
  });

  it('shows a select for the key date, with an empty first option, then Yes and No', () => {
    renderDrawer();

    pick('key_date');

    const select = screen.getByTestId('report-value-select');
    expect(select.tagName).toBe('SELECT');
    expect(screen.getByLabelText('Should it be a key date? (optional)')).toBe(select);
    const options = within(select).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['', 'Yes', 'No']);
    expect(select).toHaveValue('');
  });

  it('clears the value when the category changes', () => {
    renderDrawer();
    pick('mintage');
    change('report-value-input', '484000');
    expect(screen.getByTestId('report-value-input')).toHaveValue('484000');

    pick('year');

    expect(screen.getByTestId('report-value-input')).toHaveValue('');
  });

  it('highlights only the chosen row', () => {
    renderDrawer();

    pick('mintage');
    expect(screen.getByTestId(RADIO.mintage)).toBeChecked();
    pick('year');

    expect(screen.getByTestId(RADIO.year)).toBeChecked();
    expect(screen.getByTestId(RADIO.mintage)).not.toBeChecked();
  });
});

describe('ReportDrawer: validation (criterion #11, R8, R13)', () => {
  it('sends nothing without a category, shows the message under the group and focuses the first radio', () => {
    renderDrawer();

    send();

    expect(createMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('report-category-error')).toHaveTextContent('Choose what looks wrong.');
    expect(screen.getByTestId(RADIO.photo)).toHaveFocus();
  });

  it('clears the category message once a category is chosen', () => {
    renderDrawer();
    send();
    expect(screen.getByTestId('report-category-error')).toBeInTheDocument();

    pick('year');

    expect(screen.queryByTestId('report-category-error')).not.toBeInTheDocument();
  });

  it('shows a mintage error on Send, marks the field invalid, ties it with aria-describedby and focuses it', () => {
    renderDrawer();
    pick('mintage');
    change('report-value-input', 'abc');

    send();

    expect(createMock).not.toHaveBeenCalled();
    const error = screen.getByTestId('report-value-error');
    expect(error).toHaveTextContent('Enter a whole number, for example 484,000.');
    const input = screen.getByTestId('report-value-input');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.getAttribute('aria-describedby')).toContain(error.id);
    expect(input).toHaveFocus();
  });

  it('shows the error when the field loses focus, before any Send, and clears it as soon as the value is valid', () => {
    renderDrawer();
    pick('mintage');
    change('report-value-input', 'abc');
    expect(screen.queryByTestId('report-value-error')).not.toBeInTheDocument();

    fireEvent.blur(screen.getByTestId('report-value-input'));
    expect(screen.getByTestId('report-value-error')).toBeInTheDocument();

    change('report-value-input', '484,000');
    expect(screen.queryByTestId('report-value-error')).not.toBeInTheDocument();
    expect(screen.getByTestId('report-value-input')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('names the year ceiling in the year message', () => {
    renderDrawer();
    pick('year');
    change('report-value-input', '1699');

    send();

    expect(screen.getByTestId('report-value-error')).toHaveTextContent(
      `Enter a year from 1700 to ${new Date().getFullYear() + 1}.`,
    );
  });

  it('names the limit in the too-long message for the value and for the link', () => {
    renderDrawer();
    pick('mint_mark');
    change('report-value-input', 'a'.repeat(61));
    change('report-source-input', `https://example.com/${'a'.repeat(490)}`);

    send();

    expect(screen.getByTestId('report-value-error')).toHaveTextContent('Shorten this to 60 characters.');
    expect(screen.getByTestId('report-source-error')).toHaveTextContent('Shorten this to 500 characters.');
  });

  it('shows the link error on blur and on Send', () => {
    renderDrawer();
    pick('photo');
    change('report-source-input', 'example.com');

    fireEvent.blur(screen.getByTestId('report-source-input'));
    expect(screen.getByTestId('report-source-error')).toHaveTextContent(
      'Enter a full link starting with https:// or http://.',
    );

    change('report-source-input', 'https://example.com/x');
    expect(screen.queryByTestId('report-source-error')).not.toBeInTheDocument();
  });

  it('requires a note for Something else', () => {
    renderDrawer();
    pick('other');

    send();

    expect(createMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('report-note-error')).toHaveTextContent("Tell us what's wrong.");
    expect(screen.getByTestId('report-note-input')).toHaveFocus();
  });

  it('never cuts a note over 1,000 characters: the counter turns danger and the error shows', () => {
    renderDrawer();
    pick('photo');
    const long = 'a'.repeat(1001);
    change('report-note-input', long);

    expect(screen.getByTestId('report-note-input')).toHaveValue(long);
    expect(screen.getByTestId('report-note-counter')).toHaveTextContent('1,001 / 1,000');
    expect(screen.getByTestId('report-note-counter').className).toContain('text-danger');

    send();

    expect(createMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('report-note-error')).toHaveTextContent('The text is too long. Shorten it to 1,000 characters.');
    expect(screen.getByTestId('report-note-input')).toHaveValue(long);
  });

  it('keeps the counter calm while the note is within the limit', () => {
    renderDrawer();

    change('report-note-input', 'a'.repeat(1000));

    expect(screen.getByTestId('report-note-counter').className).not.toContain('text-danger');
  });

  it('moves focus to the first field with an error in page order', () => {
    renderDrawer();
    pick('mintage');
    change('report-value-input', '484,000');
    change('report-source-input', 'nope');
    change('report-note-input', 'a'.repeat(1001));

    send();

    expect(screen.getByTestId('report-source-input')).toHaveFocus();
    expect(screen.getByTestId('report-source-error')).toBeInTheDocument();
    expect(screen.getByTestId('report-note-error')).toBeInTheDocument();
    expect(screen.queryByTestId('report-value-error')).not.toBeInTheDocument();
  });

  it('shows the messages in Spanish', () => {
    renderDrawer({}, 'es');

    send();

    expect(screen.getByTestId('report-category-error')).toHaveTextContent('Elige qué parece incorrecto.');
  });
});

describe('ReportDrawer: sending (criterion #12, R14)', () => {
  function fillValidDraft() {
    pick('mintage');
    change('report-value-input', '484 000');
    change('report-source-input', '  https://example.com/x  ');
    change('report-note-input', '  A note  ');
  }

  it('sends the coin id and the cleaned body: parsed digits, trimmed text', async () => {
    renderDrawer();
    fillValidDraft();

    send();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock).toHaveBeenCalledWith(COIN.id, {
      category: 'mintage',
      suggestedValue: '484000',
      sourceUrl: 'https://example.com/x',
      note: 'A note',
    });
  });

  it('sends only the category when nothing else is filled in, for another coin', async () => {
    renderDrawer({ coin: { ...COIN, id: '7e57c011-0000-4000-8000-000000000002' } });
    pick('photo');

    send();

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock).toHaveBeenCalledWith('7e57c011-0000-4000-8000-000000000002', { category: 'photo' });
  });

  it('while sending: fields and buttons are disabled, Send shows the spinner and "Sending…", closing does nothing', async () => {
    stubDesktop();
    const onClose = vi.fn();
    const gate = deferred<MyDataReport>();
    createMock.mockReturnValue(gate.promise);
    renderDrawer({ onClose });
    fillValidDraft();

    send();

    await waitFor(() => expect(screen.getByTestId('report-send')).toBeDisabled());
    expect(screen.getByTestId('report-send')).toHaveTextContent('Sending…');
    expect(screen.getByTestId('report-send-spinner')).toBeInTheDocument();
    expect(screen.getByTestId('report-cancel')).toBeDisabled();
    expect(screen.getByTestId('report-source-input')).toBeDisabled();
    expect(screen.getByTestId('report-note-input')).toBeDisabled();
    expect(screen.getByTestId('report-value-input')).toBeDisabled();
    for (const id of RADIO_ORDER) expect(screen.getByTestId(id)).toBeDisabled();
    expect(screen.getByTestId('sheet-close')).toBeDisabled();

    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByTestId('sheet-overlay'));
    fireEvent.click(screen.getByTestId('sheet-close'));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByTestId('report-discard')).not.toBeInTheDocument();

    await act(async () => {
      gate.resolve(makeReport({ id: 'created' }));
    });
  });

  it('shows "Waking the server" only after 3 seconds of sending', async () => {
    vi.useFakeTimers();
    const gate = deferred<MyDataReport>();
    createMock.mockReturnValue(gate.promise);
    renderDrawer();
    pick('photo');

    send();

    expect(screen.queryByTestId('server-waking-notice')).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2900);
    });
    expect(screen.queryByTestId('server-waking-notice')).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(screen.getByTestId('server-waking-notice')).toBeInTheDocument();

    await act(async () => {
      gate.resolve(makeReport({ id: 'created' }));
    });
    expect(screen.queryByTestId('server-waking-notice')).not.toBeInTheDocument();
  });

  describe('201: the sent view', () => {
    it('replaces the form with the summary, focuses the heading and tracks the category only', async () => {
      renderDrawer();
      fillValidDraft();
      createMock.mockResolvedValue(makeReport({ id: 'created', category: 'mintage', suggestedValue: '484000' }));

      send();

      const heading = await screen.findByTestId('report-sent-heading');
      expect(screen.getByTestId('report-drawer')).toHaveAttribute('data-view', 'sent');
      expect(heading).toHaveTextContent('Thanks, your report is in');
      await waitFor(() => expect(heading).toHaveFocus());
      expect(screen.getByTestId('report-sent-body')).toHaveTextContent(
        "An editor checks it against the sources. You'll see what happened to it under My submissions › Reports, and on this page.",
      );
      expect(screen.getByTestId('report-sent-category')).toHaveTextContent('Mintage');
      expect(screen.getByTestId('report-sent-suggested')).toHaveTextContent('You suggested 484,000');
      expect(screen.getByTestId('report-sent-summary')).toContainElement(screen.getByTestId('report-status-pill'));
      expect(screen.getByTestId('report-status-pill')).toHaveAttribute('data-status', 'open');
      expect(screen.queryByTestId('report-form')).not.toBeInTheDocument();
      expect(screen.queryByTestId('report-send')).not.toBeInTheDocument();
      expect(trackMock).toHaveBeenCalledTimes(1);
      expect(trackMock).toHaveBeenCalledWith('data_report_sent', { category: 'mintage' });
    });

    it('leaves out the suggestion line when the report has none', async () => {
      renderDrawer();
      pick('photo');
      createMock.mockResolvedValue(makeReport({ id: 'created', category: 'photo', suggestedValue: null }));

      send();

      expect(await screen.findByTestId('report-sent-category')).toHaveTextContent('Wrong photo or wrong side');
      expect(screen.queryByTestId('report-sent-suggested')).not.toBeInTheDocument();
      expect(trackMock).toHaveBeenCalledWith('data_report_sent', { category: 'photo' });
    });

    it('Done closes without asking, and the other button goes to My submissions › Reports', async () => {
      const onClose = vi.fn();
      renderDrawer({ onClose });
      pick('photo');
      send();
      await screen.findByTestId('report-sent-heading');

      expect(screen.getByTestId('report-sent-see-reports')).toHaveAttribute('href', '/catalog/mine/reports');
      expect(screen.getByTestId('report-sent-see-reports')).toHaveTextContent('See your reports');
      fireEvent.click(screen.getByTestId('report-sent-done'));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('report-discard')).not.toBeInTheDocument();
    });

    it('stays on the sent view when the refetched reports now include the new open report', async () => {
      const view = renderDrawer({ reports: [] });
      pick('mintage');
      createMock.mockResolvedValue(makeReport({ id: 'created' }));
      send();
      await screen.findByTestId('report-sent-heading');

      view.update({ reports: [makeReport({ id: 'created' })] });

      expect(screen.getByTestId('report-drawer')).toHaveAttribute('data-view', 'sent');
      expect(screen.getByTestId('report-sent-heading')).toBeInTheDocument();
      expect(screen.queryByTestId('report-existing')).not.toBeInTheDocument();
    });

    it('closes without asking from Escape on the sent view', async () => {
      const onClose = vi.fn();
      renderDrawer({ onClose });
      pick('photo');
      send();
      await screen.findByTestId('report-sent-heading');

      fireEvent.keyDown(document, { key: 'Escape' });

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('report-discard')).not.toBeInTheDocument();
    });
  });

  describe('failures', () => {
    it('409 shows the skeleton until the refetched list has the open report, then the already-reported view', async () => {
      createMock.mockRejectedValue(new ApiError(409, 'You already have an open report for this coin and category'));
      const view = renderDrawer({ reports: [] });
      pick('mintage');

      send();

      await waitFor(() => expect(screen.getByTestId('report-drawer')).toHaveAttribute('data-view', 'existing'));
      expect(screen.getByTestId('report-drawer-skeleton')).toBeInTheDocument();
      expect(screen.queryByTestId('report-existing')).not.toBeInTheDocument();
      expect(trackMock).not.toHaveBeenCalled();

      view.update({ reports: [makeReport({ id: 'older', category: 'year', createdAt: new Date('2026-11-01T00:00:00Z') }), makeReport()] });

      expect(screen.getByTestId('report-existing')).toBeInTheDocument();
      expect(screen.getByTestId('report-existing-category')).toHaveTextContent('Mintage');
      expect(screen.queryByTestId('report-drawer-skeleton')).not.toBeInTheDocument();
    });

    it('429 keeps the form and its values, shows the accent alert, and leaves Send enabled and reading "Send report"', async () => {
      createMock.mockRejectedValue(new ApiError(429, 'ThrottlerException: Too Many Requests'));
      renderDrawer();
      fillValidDraft();

      send();

      const alert = await screen.findByTestId('report-limited-alert');
      expect(alert).toHaveAttribute('role', 'alert');
      expect(alert).toHaveTextContent(
        'Too many reports from this connection in the last hour. Your report is still here: send it again later.',
      );
      expect(screen.queryByTestId('report-failed-alert')).not.toBeInTheDocument();
      expect(screen.getByTestId('report-send')).toBeEnabled();
      expect(screen.getByTestId('report-send')).toHaveTextContent('Send report');
      expect(screen.getByTestId('report-note-input')).toHaveValue('  A note  ');
      expect(screen.getByTestId('report-value-input')).toHaveValue('484 000');
      expect(screen.getByTestId(RADIO.mintage)).toBeChecked();
      expect(trackMock).not.toHaveBeenCalled();
    });

    it.each([
      ['a 500', new ApiError(500, 'Internal server error')],
      ['a 404', new ApiError(404, 'Coin not found')],
      ['a network error', new TypeError('Failed to fetch')],
    ])('%s keeps the values, shows the failure alert and offers "Try again"', async (_label, error) => {
      createMock.mockRejectedValue(error);
      renderDrawer();
      fillValidDraft();

      send();

      const alert = await screen.findByTestId('report-failed-alert');
      expect(alert).toHaveAttribute('role', 'alert');
      expect(alert).toHaveTextContent(
        "Couldn't send your report. Everything you wrote is still here. Check your connection and try again.",
      );
      expect(screen.getByTestId('report-send')).toHaveTextContent('Try again');
      expect(screen.getByTestId('report-send')).toBeEnabled();
      expect(screen.getByTestId('report-note-input')).toHaveValue('  A note  ');
      expect(screen.queryByTestId('report-limited-alert')).not.toBeInTheDocument();
      expect(trackMock).not.toHaveBeenCalled();
    });

    it('"Try again" sends the same report again', async () => {
      createMock.mockRejectedValueOnce(new ApiError(500, 'boom')).mockResolvedValueOnce(makeReport({ id: 'created' }));
      renderDrawer();
      pick('photo');
      send();
      await screen.findByTestId('report-failed-alert');

      send();

      expect(await screen.findByTestId('report-sent-heading')).toBeInTheDocument();
      expect(createMock).toHaveBeenCalledTimes(2);
      expect(trackMock).toHaveBeenCalledTimes(1);
    });

    it('400 puts a matching message under its field, verbatim, and shows no failure alert', async () => {
      createMock.mockRejectedValue(
        new ApiError(400, 'x', ['suggestedValue is not allowed for this category', 'note must be shorter than or equal to 1000 characters']),
      );
      renderDrawer();
      fillValidDraft();

      send();

      expect(await screen.findByTestId('report-value-error')).toHaveTextContent('suggestedValue is not allowed for this category');
      expect(screen.getByTestId('report-note-error')).toHaveTextContent('note must be shorter than or equal to 1000 characters');
      expect(screen.queryByTestId('report-failed-alert')).not.toBeInTheDocument();
    });

    it('400 routes the link and category messages to their fields too', async () => {
      createMock.mockRejectedValue(
        new ApiError(400, 'x', ['sourceUrl must be an http or https link', 'category must be one of the following values']),
      );
      renderDrawer();
      fillValidDraft();

      send();

      expect(await screen.findByTestId('report-source-error')).toHaveTextContent('sourceUrl must be an http or https link');
      expect(screen.getByTestId('report-category-error')).toHaveTextContent('category must be one of the following values');
      expect(screen.queryByTestId('report-failed-alert')).not.toBeInTheDocument();
    });

    it('400 with no message that matches a field falls back to the failure alert and "Try again"', async () => {
      createMock.mockRejectedValue(new ApiError(400, 'something odd', ['something odd']));
      renderDrawer();
      fillValidDraft();

      send();

      expect(await screen.findByTestId('report-failed-alert')).toBeInTheDocument();
      expect(screen.getByTestId('report-send')).toHaveTextContent('Try again');
      expect(screen.queryByTestId('report-value-error')).not.toBeInTheDocument();
    });
  });
});

describe('ReportDrawer: the already-reported view and loading (criterion #13, R9)', () => {
  it('opens on the newest open report instead of the form', () => {
    renderDrawer({
      reports: [
        makeReport({ id: 'older', category: 'year', suggestedValue: '1910', createdAt: new Date('2026-11-01T00:00:00Z') }),
        makeReport({ id: 'newer', category: 'mintage', suggestedValue: '500000', createdAt: new Date('2026-12-01T10:00:00Z') }),
      ],
    });

    expect(screen.getByTestId('report-drawer')).toHaveAttribute('data-view', 'existing');
    expect(screen.queryByTestId('report-form')).not.toBeInTheDocument();
    expect(screen.getByTestId('report-existing-body')).toHaveTextContent(
      "You already reported this coin. Editors read every report, so there's no need to send it again.",
    );
    expect(screen.getByTestId('report-existing-category')).toHaveTextContent('Mintage');
    expect(screen.getByTestId('report-existing-suggested')).toHaveTextContent('You suggested 500,000');
    expect(screen.getByTestId('report-existing-sent-on')).toHaveTextContent('Sent Dec 1, 2026');
    expect(screen.getByTestId('report-existing')).toContainElement(screen.getByTestId('report-status-pill'));
  });

  it('opens the form when the user has only resolved reports on the coin', () => {
    renderDrawer({ reports: [makeReport({ status: 'fixed', resolvedAt: new Date('2026-12-03T00:00:00Z') })] });

    expect(screen.getByTestId('report-drawer')).toHaveAttribute('data-view', 'form');
    expect(screen.getByTestId('report-form')).toBeInTheDocument();
    expect(screen.getByTestId(RADIO.mintage)).toBeEnabled();
  });

  it('closes without asking from the already-reported view', () => {
    const onClose = vi.fn();
    renderDrawer({ reports: [makeReport()], onClose });

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('report-discard')).not.toBeInTheDocument();
  });

  it('"Report a different problem" opens the form with the reported categories disabled and marked', async () => {
    const user = userEvent.setup();
    renderDrawer({
      reports: [makeReport({ category: 'mintage' }), makeReport({ id: 'r2', category: 'year', createdAt: new Date('2026-11-01T00:00:00Z') })],
    });

    await user.click(screen.getByTestId('report-existing-another'));

    expect(screen.getByTestId('report-drawer')).toHaveAttribute('data-view', 'form');
    expect(screen.getByTestId(RADIO.mintage)).toBeDisabled();
    expect(screen.getByTestId(RADIO.year)).toBeDisabled();
    expect(screen.getByTestId('report-category-taken-mintage')).toHaveTextContent('(already reported)');
    expect(screen.getByTestId('report-category-taken-year')).toHaveTextContent('(already reported)');
    expect(screen.getByTestId(RADIO.photo)).toBeEnabled();
    expect(screen.getByTestId(RADIO.other)).toBeEnabled();
    expect(screen.queryByTestId('report-category-taken-photo')).not.toBeInTheDocument();
  });

  it('does not count resolved reports as taken', async () => {
    const user = userEvent.setup();
    renderDrawer({
      reports: [makeReport({ category: 'mintage' }), makeReport({ id: 'r2', category: 'year', status: 'fixed', resolvedAt: new Date('2026-12-02T00:00:00Z') })],
    });

    await user.click(screen.getByTestId('report-existing-another'));

    expect(screen.getByTestId(RADIO.year)).toBeEnabled();
    expect(screen.queryByTestId('report-category-taken-year')).not.toBeInTheDocument();
  });

  it('hides "Report a different problem" when all nine categories are taken', () => {
    renderDrawer({ reports: ALL_CATEGORIES.map((category, i) => makeReport({ id: `r${i}`, category })) });

    expect(screen.getByTestId('report-existing')).toBeInTheDocument();
    expect(screen.queryByTestId('report-existing-another')).not.toBeInTheDocument();
  });

  it('keeps "Wrong photo or wrong side" chosen after "Report a different problem" when it is not taken', async () => {
    const user = userEvent.setup();
    renderDrawer({ initialCategory: 'photo', reports: [makeReport({ category: 'mintage' })] });

    await user.click(screen.getByTestId('report-existing-another'));

    expect(screen.getByTestId(RADIO.photo)).toBeChecked();
  });

  it('chooses nothing when the photo category is already reported', async () => {
    const user = userEvent.setup();
    renderDrawer({ initialCategory: 'photo', reports: [makeReport({ category: 'photo', suggestedValue: null })] });

    await user.click(screen.getByTestId('report-existing-another'));

    expect(screen.getByTestId(RADIO.photo)).toBeDisabled();
    for (const id of RADIO_ORDER) expect(screen.getByTestId(id)).not.toBeChecked();
  });

  it('opens the form with the photo category chosen when the photo link opened it', () => {
    renderDrawer({ initialCategory: 'photo' });

    expect(screen.getByTestId(RADIO.photo)).toBeChecked();
    expect(screen.getByTestId(RADIO.mintage)).not.toBeChecked();
  });

  it('shows the skeleton while the reports load, and then the form or the existing view', () => {
    const view = renderDrawer({ reports: undefined, reportsLoading: true });

    expect(screen.getByTestId('report-drawer')).toHaveAttribute('data-view', 'loading');
    expect(screen.getByTestId('report-drawer-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('report-form')).not.toBeInTheDocument();
    expect(screen.queryByTestId('report-send')).not.toBeInTheDocument();

    view.update({ reports: [], reportsLoading: false });
    expect(screen.getByTestId('report-drawer')).toHaveAttribute('data-view', 'form');
    expect(screen.queryByTestId('report-drawer-skeleton')).not.toBeInTheDocument();
  });

  it('goes from the skeleton to the already-reported view when an open report arrives', () => {
    const view = renderDrawer({ reports: undefined, reportsLoading: true });

    view.update({ reports: [makeReport()], reportsLoading: false });

    expect(screen.getByTestId('report-drawer')).toHaveAttribute('data-view', 'existing');
    expect(screen.getByTestId('report-existing')).toBeInTheDocument();
  });

  it('opens the form when the reports failed to load', () => {
    renderDrawer({ reports: undefined, reportsLoading: false, reportsFailed: true });

    expect(screen.getByTestId('report-drawer')).toHaveAttribute('data-view', 'form');
    expect(screen.getByTestId('report-form')).toBeInTheDocument();
  });

  it('starts a fresh draft every time it opens', () => {
    const view = renderDrawer();
    pick('mintage');
    change('report-note-input', 'half written');
    view.update({ open: false });
    expect(screen.queryByTestId('report-drawer')).not.toBeInTheDocument();

    view.update({ open: true });

    expect(screen.getByTestId('report-note-input')).toHaveValue('');
    expect(screen.getByTestId(RADIO.mintage)).not.toBeChecked();
  });
});

describe('ReportDrawer: closing (criterion #14, R15)', () => {
  it('closes at once when nothing was typed or chosen', () => {
    const onClose = vi.fn();
    renderDrawer({ onClose });

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('report-discard')).not.toBeInTheDocument();
  });

  it('closes at once when only the photo link preselection is there', () => {
    const onClose = vi.fn();
    renderDrawer({ initialCategory: 'photo', onClose });

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a chosen category', () => pick('year')],
    [
      'a value',
      () => {
        pick('mintage');
        change('report-value-input', '1');
      },
    ],
    ['a link', () => change('report-source-input', 'https://example.com')],
    ['a note', () => change('report-note-input', 'x')],
  ])('asks before discarding %s, and does not close yet', (_label, makeDirty) => {
    const onClose = vi.fn();
    renderDrawer({ onClose });
    makeDirty();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).not.toHaveBeenCalled();
    const panel = screen.getByTestId('report-discard-panel');
    expect(panel).toHaveAttribute('aria-label', 'Discard your report?');
    expect(screen.getByTestId('report-discard-confirm')).toHaveTextContent('Discard');
    expect(screen.getByTestId('report-discard-cancel')).toHaveTextContent('Keep editing');
  });

  it('asks from the close button, the scrim, and (on desktop) Cancel', () => {
    stubDesktop();
    const onClose = vi.fn();
    renderDrawer({ onClose });
    change('report-note-input', 'typed');

    fireEvent.click(screen.getByTestId('sheet-close'));
    expect(screen.getByTestId('report-discard')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('report-discard-cancel'));
    expect(screen.queryByTestId('report-discard')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('sheet-overlay'));
    expect(screen.getByTestId('report-discard')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('report-discard-cancel'));

    fireEvent.click(screen.getByTestId('report-cancel'));
    expect(screen.getByTestId('report-discard')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Keep editing returns to the form with every value intact', () => {
    const onClose = vi.fn();
    renderDrawer({ onClose });
    pick('year');
    change('report-value-input', '1943');
    change('report-note-input', 'my note');
    fireEvent.keyDown(document, { key: 'Escape' });

    fireEvent.click(screen.getByTestId('report-discard-cancel'));

    expect(screen.queryByTestId('report-discard')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('report-value-input')).toHaveValue('1943');
    expect(screen.getByTestId('report-note-input')).toHaveValue('my note');
  });

  it('Discard closes the drawer', () => {
    const onClose = vi.fn();
    renderDrawer({ onClose });
    change('report-note-input', 'typed');
    fireEvent.keyDown(document, { key: 'Escape' });

    fireEvent.click(screen.getByTestId('report-discard-confirm'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('while the confirmation is open, Escape answers the confirmation and does not close the drawer', () => {
    const onClose = vi.fn();
    renderDrawer({ onClose });
    change('report-note-input', 'typed');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByTestId('report-discard')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByTestId('report-discard')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId('report-note-input')).toHaveValue('typed');
  });
});

describe('ReportDrawer: crossing 900px (criterion #14, R15)', () => {
  it('stays open as the other side and keeps the chosen category and every typed value', () => {
    const viewport = installViewport(true);
    renderDrawer();
    pick('mintage');
    change('report-value-input', '484 000');
    change('report-source-input', 'https://example.com/x');
    change('report-note-input', 'my note');
    expect(screen.getByTestId('sheet').className).toContain('justify-end');

    viewport.setDesktop(false);

    expect(screen.getByTestId('sheet').className).toContain('items-end');
    expect(screen.getByTestId('report-drawer-heading')).toBeInTheDocument();
    expect(screen.getByTestId(RADIO.mintage)).toBeChecked();
    expect(screen.getByTestId('report-value-input')).toHaveValue('484 000');
    expect(screen.getByTestId('report-source-input')).toHaveValue('https://example.com/x');
    expect(screen.getByTestId('report-note-input')).toHaveValue('my note');

    viewport.setDesktop(true);

    expect(screen.getByTestId('sheet').className).toContain('justify-end');
    expect(screen.getByTestId('report-note-input')).toHaveValue('my note');
    expect(screen.getByTestId('report-cancel')).toBeInTheDocument();
  });
});
