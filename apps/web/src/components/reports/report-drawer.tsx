'use client';

import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { DATA_REPORT_LIMITS, dataReportMaxYear, getCoinName } from '@coin-collector/shared';
import type { CatalogCoin, DataReportCategory, MyDataReport } from '@coin-collector/shared';
import { ReportCategoryFieldset } from '@/components/reports/report-category-fieldset';
import { ReportExistingView } from '@/components/reports/report-existing-view';
import { ReportSentView } from '@/components/reports/report-sent-view';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ServerWakingNotice } from '@/components/ui/server-waking-notice';
import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import {
  emptyReportDraft,
  formatReportCounter,
  isReportDraftDirty,
  newestOpenReport,
  openReportCategories,
  toCreateDataReportRequest,
  validateReportDraft,
} from '@/lib/data-reports';
import type { ReportDraft, ReportDraftField, ReportErrorCode } from '@/lib/data-reports';
import { fill } from '@/lib/fill-template';
import { fieldErrorsFrom } from '@/lib/form-errors';
import { useCreateDataReport } from '@/lib/hooks/use-data-reports';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface ReportDrawerProps {
  open: boolean;
  coin: CatalogCoin;
  initialCategory: DataReportCategory | null;
  /** The user's reports on this coin. */
  reports: MyDataReport[] | undefined;
  reportsLoading: boolean;
  reportsFailed: boolean;
  onClose: () => void;
}

type View = 'loading' | 'form' | 'sent' | 'existing';
type ServerErrors = Partial<Record<ReportDraftField, string>>;

/** DOM order of the fields: Send focuses the first one with an error. */
const FIELD_ORDER: ReportDraftField[] = ['category', 'value', 'sourceUrl', 'note'];
const NO_CATEGORIES: ReadonlySet<DataReportCategory> = new Set();
const NO_FIELDS: ReadonlySet<ReportDraftField> = new Set();

/** API field name → drawer field, for a 400's per-field messages. */
const API_FIELDS: Record<string, ReportDraftField> = {
  suggestedValue: 'value',
  sourceUrl: 'sourceUrl',
  note: 'note',
  category: 'category',
};

function valueLimit(category: DataReportCategory | null): number {
  switch (category) {
    case 'mint_mark':
      return DATA_REPORT_LIMITS.mintMarkMaxLength;
    case 'specs':
      return DATA_REPORT_LIMITS.specsMaxLength;
    default:
      return DATA_REPORT_LIMITS.duplicateMaxLength;
  }
}

const INPUT =
  'min-h-11 w-full rounded-[var(--radius-md)] border border-neutral-400 bg-card px-3 text-[15px] text-text disabled:opacity-60 aria-[invalid=true]:border-danger';
const PRIMARY_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-accent-700 px-5 text-sm font-medium text-on-accent hover:bg-accent-800 disabled:opacity-60';
const SECONDARY_BUTTON =
  'inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-5 text-sm font-medium text-text hover:border-accent-400 disabled:opacity-60';

// The report drawer: the right side from 900px, a bottom sheet below. It owns every value, so
// crossing 900px (which swaps the Sheet's side) keeps the draft.
export function ReportDrawer({
  open,
  coin,
  initialCategory,
  reports,
  reportsLoading,
  reportsFailed,
  onClose,
}: ReportDrawerProps) {
  const { t, locale } = useTranslation();
  const isDesktop = useMediaQuery('(min-width: 900px)');
  const createReport = useCreateDataReport();
  const sending = createReport.isPending;
  const slowSending = useSlowLoading(sending);

  const firstRadioRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const sourceRef = useRef<HTMLInputElement | null>(null);
  const noteRef = useRef<HTMLTextAreaElement | null>(null);

  const [wasOpen, setWasOpen] = useState(false);
  const [view, setView] = useState<View>('form');
  const [draft, setDraft] = useState<ReportDraft>(() => emptyReportDraft(initialCategory));
  const [baseDraft, setBaseDraft] = useState<ReportDraft>(() => emptyReportDraft(initialCategory));
  const [takenCategories, setTakenCategories] = useState<ReadonlySet<DataReportCategory>>(NO_CATEGORIES);
  const [shownFields, setShownFields] = useState<ReadonlySet<ReportDraftField>>(NO_FIELDS);
  const [serverErrors, setServerErrors] = useState<ServerErrors>({});
  const [alert, setAlert] = useState<'failed' | 'limited' | null>(null);
  const [sentReport, setSentReport] = useState<MyDataReport | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  function viewFromReports(): View {
    if (reportsFailed) return 'form';
    return newestOpenReport(reports ?? []) ? 'existing' : 'form';
  }

  function startForm(category: DataReportCategory | null, taken: ReadonlySet<DataReportCategory>) {
    const fresh = emptyReportDraft(category);
    setDraft(fresh);
    setBaseDraft(fresh);
    setTakenCategories(taken);
    setShownFields(NO_FIELDS);
    setServerErrors({});
    setAlert(null);
  }

  // Render-time "adjust state" (not an effect): each time the drawer opens it starts a fresh
  // draft and picks its view; after that the view changes only by user action or a send result.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      startForm(initialCategory, NO_CATEGORIES);
      setSentReport(null);
      setDiscardOpen(false);
      setView(reportsLoading ? 'loading' : viewFromReports());
    }
  }
  if (open && view === 'loading' && !reportsLoading) {
    setView(viewFromReports());
  }

  const maxYear = dataReportMaxYear();
  const errors = validateReportDraft(draft, maxYear);
  const nf = new Intl.NumberFormat(locale);

  function messageFor(field: ReportDraftField, code: ReportErrorCode): string {
    switch (code) {
      case 'categoryRequired':
        return t('report.errorCategory');
      case 'mintage':
        return t('report.errorMintage');
      case 'year':
        return fill(t('report.errorYear'), { max: maxYear });
      case 'textTooLong':
        return fill(t('report.errorTextTooLong'), {
          max: nf.format(field === 'value' ? valueLimit(draft.category) : DATA_REPORT_LIMITS.sourceUrlMaxLength),
        });
      case 'link':
        return t('report.errorLink');
      case 'noteRequired':
        return t('report.errorNoteRequired');
      case 'noteTooLong':
        return t('report.errorNoteTooLong');
    }
  }

  function errorFor(field: ReportDraftField): string | null {
    const code = errors[field];
    if (code && shownFields.has(field)) return messageFor(field, code);
    return serverErrors[field] ?? null;
  }

  function showField(field: ReportDraftField) {
    setShownFields((current) => (current.has(field) ? current : new Set(current).add(field)));
  }

  function clearServerErrors(...fields: ReportDraftField[]) {
    setServerErrors((current) => {
      if (!fields.some((field) => field in current)) return current;
      const next = { ...current };
      for (const field of fields) delete next[field];
      return next;
    });
  }

  function updateDraft(patch: Partial<ReportDraft>, ...fields: ReportDraftField[]) {
    setDraft((current) => ({ ...current, ...patch }));
    clearServerErrors(...fields);
  }

  function focusField(field: ReportDraftField) {
    if (field === 'category') {
      firstRadioRef.current?.focus();
    } else if (field === 'value') {
      formRef.current
        ?.querySelector<HTMLElement>('[data-testid="report-value-input"], [data-testid="report-value-select"]')
        ?.focus();
    } else if (field === 'sourceUrl') {
      sourceRef.current?.focus();
    } else {
      noteRef.current?.focus();
    }
  }

  function handleError(error: unknown) {
    if (error instanceof ApiError && error.status === 409) {
      // The refetched list (the hook invalidates it) holds the open report; a skeleton until then.
      setView('existing');
      return;
    }
    if (error instanceof ApiError && error.status === 429) {
      setAlert('limited');
      return;
    }
    if (error instanceof ApiError && error.status === 400) {
      const matched = fieldErrorsFrom(error.details, Object.keys(API_FIELDS));
      const next: ServerErrors = {};
      for (const [apiField, message] of Object.entries(matched)) next[API_FIELDS[apiField]] = message;
      if (Object.keys(next).length > 0) {
        setServerErrors(next);
        return;
      }
    }
    setAlert('failed');
  }

  function handleSend() {
    if (sending) return;
    const found = FIELD_ORDER.filter((field) => errors[field] !== undefined);
    if (found.length > 0) {
      setShownFields(new Set(FIELD_ORDER));
      focusField(found[0]);
      return;
    }
    setAlert(null);
    setServerErrors({});
    createReport.mutate(
      { coinId: coin.id, body: toCreateDataReportRequest(draft) },
      {
        onSuccess: (report) => {
          setSentReport(report);
          setView('sent');
        },
        onError: handleError,
      },
    );
  }

  function requestClose() {
    if (sending) return;
    if (view === 'form' && isReportDraftDirty(draft, baseDraft)) {
      setDiscardOpen(true);
      return;
    }
    onClose();
  }

  function reportAnother() {
    const taken = openReportCategories(reports ?? []);
    startForm(initialCategory !== null && !taken.has(initialCategory) ? initialCategory : null, taken);
    setView('form');
  }

  const { eyebrow, title } = getCoinName(coin);
  const coinHeading = (
    <>
      {eyebrow && <span className="block text-[12px] uppercase tracking-[0.06em] text-neutral-700">{eyebrow}</span>}
      <span className="block text-[15px] font-medium text-text">{title}</span>
    </>
  );

  const existingReport = newestOpenReport(reports ?? []);
  const skeleton = (
    <div data-testid="report-drawer-skeleton" className="flex flex-col gap-3">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );

  const sourceError = errorFor('sourceUrl');
  const noteError = errorFor('note');
  const noteLength = draft.note.trim().length;
  const noteOver = noteLength > DATA_REPORT_LIMITS.noteMaxLength;

  let body: ReactNode;
  if (view === 'loading') {
    body = skeleton;
  } else if (view === 'sent' && sentReport) {
    body = <ReportSentView report={sentReport} onDone={onClose} />;
  } else if (view === 'existing') {
    body = existingReport ? (
      <ReportExistingView
        report={existingReport}
        canReportAnother={openReportCategories(reports ?? []).size < 9}
        onReportAnother={reportAnother}
      />
    ) : (
      skeleton
    );
  } else {
    body = (
      <form
        ref={formRef}
        data-testid="report-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          handleSend();
        }}
        className="flex flex-col gap-5"
      >
        <ReportCategoryFieldset
          coin={coin}
          category={draft.category}
          value={draft.value}
          takenCategories={takenCategories}
          categoryError={errorFor('category')}
          valueError={errorFor('value')}
          disabled={sending}
          firstRadioRef={firstRadioRef}
          onCategoryChange={(category) => updateDraft({ category, value: '' }, 'category', 'value')}
          onValueChange={(value) => updateDraft({ value }, 'value')}
          onValueBlur={() => showField('value')}
        />

        <div className="flex flex-col gap-1">
          <label htmlFor="report-source" className="text-[13px] font-medium text-neutral-800">
            {t('report.source')}
          </label>
          <input
            ref={sourceRef}
            id="report-source"
            data-testid="report-source-input"
            type="url"
            inputMode="url"
            value={draft.sourceUrl}
            disabled={sending}
            aria-invalid={sourceError !== null ? true : undefined}
            aria-describedby={sourceError !== null ? 'report-source-error' : undefined}
            onChange={(event) => updateDraft({ sourceUrl: event.target.value }, 'sourceUrl')}
            onBlur={() => showField('sourceUrl')}
            className={INPUT}
          />
          {sourceError !== null && (
            <p id="report-source-error" data-testid="report-source-error" className="text-[13px] text-danger">
              {sourceError}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="report-note" className="text-[13px] font-medium text-neutral-800">
              {t('report.note')}
            </label>
            <span
              data-testid="report-note-counter"
              className={`shrink-0 text-[12px] tabular-nums ${noteOver ? 'text-danger' : 'text-neutral-700'}`}
            >
              {formatReportCounter(noteLength, DATA_REPORT_LIMITS.noteMaxLength, t, locale)}
            </span>
          </div>
          <textarea
            ref={noteRef}
            id="report-note"
            data-testid="report-note-input"
            rows={4}
            value={draft.note}
            disabled={sending}
            aria-invalid={noteError !== null ? true : undefined}
            aria-describedby={noteError !== null ? 'report-note-error' : undefined}
            onChange={(event) => updateDraft({ note: event.target.value }, 'note')}
            onBlur={() => showField('note')}
            className={`${INPUT} py-2`}
          />
          {noteError !== null && (
            <p id="report-note-error" data-testid="report-note-error" className="text-[13px] text-danger">
              {noteError}
            </p>
          )}
        </div>
      </form>
    );
  }

  const footer =
    view === 'form' ? (
      <div className="flex flex-col gap-3">
        <p data-testid="report-footer-text" className="text-[12px] text-neutral-700">
          {isDesktop ? `${t('report.private')} ${t('report.notInstant')}` : t('report.private')}
        </p>
        <ServerWakingNotice show={slowSending} />
        {alert === 'failed' && (
          <p
            data-testid="report-failed-alert"
            role="alert"
            className="rounded-[var(--radius-md)] border border-danger-line bg-danger-bg px-3 py-2 text-[13px] text-danger"
          >
            {t('report.failed')}
          </p>
        )}
        {alert === 'limited' && (
          <p
            data-testid="report-limited-alert"
            role="alert"
            className="rounded-[var(--radius-md)] border border-accent-400 bg-accent-100 px-3 py-2 text-[13px] text-accent-800"
          >
            {t('report.limited')}
          </p>
        )}
        <div className={isDesktop ? 'flex justify-end gap-3' : 'flex'}>
          {isDesktop && (
            <button
              type="button"
              data-testid="report-cancel"
              disabled={sending}
              onClick={requestClose}
              className={SECONDARY_BUTTON}
            >
              {t('common.cancel')}
            </button>
          )}
          <button
            type="button"
            data-testid="report-send"
            disabled={sending}
            onClick={handleSend}
            className={`${PRIMARY_BUTTON}${isDesktop ? '' : ' w-full'}`}
          >
            {sending ? (
              <>
                <span
                  data-testid="report-send-spinner"
                  aria-hidden="true"
                  className="inline-block size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
                />
                {t('report.sending')}
              </>
            ) : alert === 'failed' ? (
              t('report.tryAgain')
            ) : (
              t('report.send')
            )}
          </button>
        </div>
      </div>
    ) : undefined;

  return (
    <>
      <Sheet
        open={open}
        onClose={requestClose}
        title={t('report.title')}
        side={isDesktop ? 'right' : 'bottom'}
        size="lg"
        manageFocus
        initialFocusRef={firstRadioRef}
        description={isDesktop ? coinHeading : undefined}
        footer={footer}
        suspended={discardOpen}
        closeDisabled={sending}
      >
        <div data-testid="report-drawer" data-view={view} className="flex flex-col gap-4">
          {!isDesktop && (
            <div data-testid="report-drawer-heading" className="flex flex-col gap-1 pr-10">
              <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-text">
                {t('report.title')}
              </h2>
              {coinHeading}
            </div>
          )}
          {body}
        </div>
      </Sheet>
      <ConfirmDialog
        open={open && discardOpen}
        title={t('report.discardTitle')}
        confirmLabel={t('report.discard')}
        cancelLabel={t('report.keepEditing')}
        onConfirm={() => {
          setDiscardOpen(false);
          onClose();
        }}
        onCancel={() => setDiscardOpen(false)}
        testIdPrefix="report-discard"
        manageFocus
      />
    </>
  );
}
