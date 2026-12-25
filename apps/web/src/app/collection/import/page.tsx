'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  IMPORT_MAX_SUBMISSIONS,
  MAX_PENDING_PER_USER,
  type ImportColumnMapping,
  type ImportConfirmResponse,
  type ImportConfirmSubmission,
  type ImportPreviewResponse,
  type ImportSource,
  type OwnershipCurrency,
} from '@coin-collector/shared';
import { RequireAuth } from '@/components/auth/require-auth';
import { ImportChecklistSuggestions } from '@/components/collection-import/import-checklist-suggestions';
import { ImportColumnsCard } from '@/components/collection-import/import-columns-card';
import { ImportDetailWarnings } from '@/components/collection-import/import-detail-warnings';
import { ImportFileField } from '@/components/collection-import/import-file-field';
import { ImportReviewSections } from '@/components/collection-import/import-review-sections';
import { ImportSelectionBar } from '@/components/collection-import/import-selection-bar';
import { ImportSourcePicker } from '@/components/collection-import/import-source-picker';
import { ImportStepper } from '@/components/collection-import/import-stepper';
import { ImportWarnings } from '@/components/collection-import/import-warnings';
import { UnmatchedGroups } from '@/components/collection-import/unmatched-groups';
import { ServerWakingNotice } from '@/components/ui/server-waking-notice';
import { Skeleton } from '@/components/ui/skeleton';
import { track } from '@/lib/analytics';
import { fill } from '@/lib/fill-template';
import { useCollection } from '@/lib/hooks/use-collection';
import { useConfirmImport, usePreviewImport } from '@/lib/hooks/use-collection-import';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import {
  checkFileBeforeRead,
  importErrorHint,
  missingFields,
  reviewBarStatus,
  type ImportFileError,
} from '@/lib/import-review';
import { IMPORT_SOURCE_LABEL_KEYS, readImportSource, saveImportSource } from '@/lib/import-source';
import { currentAccountId } from '@/lib/quick-add-recent-sets';
import {
  changedOwnedCoinIds,
  confirmDetails,
  countDetailsToSet,
  countGradesToSet,
  fileValuesByCoin,
  storedValuesOf,
} from '@/lib/import-details';
import { defaultCurrency, readLastCurrency } from '@/lib/last-currency';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import {
  buildImportConfirmedEvent,
  buildNotImportedCsv,
  buildSubmissions,
  checkYear,
  choiceFor,
  downloadNotImportedCsv,
  formatImportCount,
  groupHint,
  groupUnmatchedRows,
  importDoneCounts,
  importMaxYear,
  isAllAlreadyOwned,
  notImportedReasonKey,
  rowEditFor,
  rowsForStep2,
  rowsNotImported,
  selectableLines,
  toggleLines,
  type GroupChoice,
  type GroupChoices,
  type NotImportedRow,
  type RowEdit,
  type RowEdits,
  type YearError,
} from '@/lib/import-own-coins';
import {
  countOwnPendingToImport,
  countToImport,
  importErrorKey,
  selectedCoinIds,
  selectedGrades,
  type ImportDecisions,
} from '@/lib/import-selection';

type Step = 'upload' | 'matches' | 'own' | 'done';

const secondaryButtonClassName =
  'text-[13px] text-[var(--color-neutral-600)] hover:text-[var(--color-accent)]';
const barButtonBase =
  'inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-md)] px-3.5 text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-bar-accent md:min-h-9';
const barPrimaryClassName = `${barButtonBase} bg-accent-700 text-on-accent hover:bg-accent-800`;
const barSecondaryClassName = `${barButtonBase} border border-bar-line text-on-bar hover:border-on-bar`;
const countHintClassName = 'text-[12px] text-[var(--color-neutral-600)]';
const DESKTOP_QUERY = '(min-width: 768px)';

/** The how-to disclosure is open on desktop and closed on a phone, decided once at load (R3). */
function desktopAtLoad(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(DESKTOP_QUERY).matches;
}

function plural(count: number, one: MessageKey, other: MessageKey): MessageKey {
  return count === 1 ? one : other;
}

/** Calls scrollIntoView where it exists (jsdom has none). */
function scrollToTop(element: HTMLElement) {
  const scrollable = element as Partial<Pick<HTMLElement, 'scrollIntoView'>>;
  scrollable.scrollIntoView?.({ block: 'start' });
}

function CollectionImportFlow() {
  const { t, locale } = useTranslation();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const previewMutation = usePreviewImport();
  const confirmMutation = useConfirmImport();
  const serverSlow = useSlowLoading(previewMutation.isPending || confirmMutation.isPending);
  // R2: this account's last source on this device; saved only after a confirmed import.
  const [source, setSource] = useState<ImportSource>(() => readImportSource(currentAccountId()));
  // The source sent with the preview on screen (the file line, a columns re-read, analytics).
  const [previewSource, setPreviewSource] = useState<ImportSource>(source);
  const [howToOpen, setHowToOpen] = useState(desktopAtLoad);
  const [fileError, setFileError] = useState<ImportFileError | null>(null);
  const [columnsError, setColumnsError] = useState<MessageKey | null>(null);
  // After Use these columns, the new sections take focus on their first heading.
  const [focusSections, setFocusSections] = useState(false);
  // The file's values are compared with the collection in the browser (R36); null while it
  // loads or when it can't be loaded.
  const { data: collection } = useCollection();
  const stored = storedValuesOf(collection);
  // "Prices with no currency are in": the user's choice, else R6's default.
  const [chosenCurrency, setChosenCurrency] = useState<OwnershipCurrency | null>(null);
  const fallbackCurrency = chosenCurrency ?? defaultCurrency(collection, readLastCurrency());
  // Owned coins the file changed, counted when Confirm was pressed; null when there was nothing to compare with.
  const [changedAtConfirm, setChangedAtConfirm] = useState<number | null>(null);

  const [step, setStep] = useState<Step>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  // Bumped on every new preview response; keys the mapping form and table so their local
  // state starts fresh from the new response.
  const [previewVersion, setPreviewVersion] = useState(0);
  const [decisions, setDecisions] = useState<ImportDecisions>({});
  // Step 2: group values, row edits, year errors and the selected lines. Kept when going Back,
  // reset by a new preview, Start over and Import another.
  const [choices, setChoices] = useState<GroupChoices>({});
  const [rowEdits, setRowEdits] = useState<RowEdits>({});
  const [yearErrors, setYearErrors] = useState<Record<number, YearError>>({});
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [result, setResult] = useState<ImportConfirmResponse | null>(null);
  const [sentSubmissions, setSentSubmissions] = useState<ImportConfirmSubmission[]>([]);
  const [confirmError, setConfirmError] = useState<{
    key: MessageKey;
    pendingCap: boolean;
  } | null>(null);

  const titleRef = useRef<HTMLHeadingElement>(null);
  const ownHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultTitleRef = useRef<HTMLHeadingElement>(null);

  // Every step change moves focus to that step's heading and scrolls it into view.
  useEffect(() => {
    const target =
      step === 'matches'
        ? titleRef.current
        : step === 'own'
          ? ownHeadingRef.current
          : step === 'done'
            ? resultTitleRef.current
            : null;
    if (!target) return;
    target.focus();
    scrollToTop(target);
  }, [step]);

  const formatCount = (value: number) => formatImportCount(value, locale);

  const rows = preview?.rows ?? [];
  const step2Rows = rowsForStep2(rows, decisions);
  const groups = groupUnmatchedRows(step2Rows);
  const step2Lines = new Set(step2Rows.map((row) => row.line));
  // Only lines still in step 2 count (a row picked or skipped on step 1 drops out).
  const activeSelected: ReadonlySet<number> = new Set(
    [...selected].filter((line) => step2Lines.has(line)),
  );
  const selectedCount = activeSelected.size;
  const atCap = selectedCount >= IMPORT_MAX_SUBMISSIONS;
  const hasStep2 = step2Rows.length > 0;
  const toImport = countToImport(rows, decisions);
  const fileValues = fileValuesByCoin(rows, decisions, fallbackCurrency);
  const gradesToSet = countGradesToSet(fileValues, stored);
  const detailsToSet = countDetailsToSet(fileValues, stored);
  const mapping = preview?.mapping;
  const detailsMapped =
    mapping !== undefined &&
    (mapping.copies !== undefined ||
      mapping.totalPaid !== undefined ||
      mapping.currency !== undefined ||
      mapping.note !== undefined);
  const changedOwned = changedOwnedCoinIds(fileValues, stored);
  // The notice and the "Will change" marks need the collection, and a detail column.
  const willChangeIds: ReadonlySet<string> = stored !== null && detailsMapped ? changedOwned : new Set();
  const willChangeCount = willChangeIds.size;
  const ownPendingToImport = countOwnPendingToImport(rows, decisions);
  const allOwned =
    preview !== null && isAllAlreadyOwned(preview, decisions, stored === null ? null : gradesToSet + detailsToSet);
  const detailWarnings = (preview?.warnings ?? []).filter((warning) => warning.code !== 'grade_not_recognised');
  const gradeWarnings = (preview?.warnings ?? []).filter((warning) => warning.code === 'grade_not_recognised');
  // R13: until the needed columns are set, no row sections, warnings or primary.
  const columnsMissing = mapping === undefined ? 0 : missingFields(mapping).length;
  const mappingComplete = columnsMissing === 0;
  const undecidedCount = rows.filter(
    (row) => row.status === 'ambiguous' && (decisions[row.line]?.kind ?? 'auto') === 'auto',
  ).length;
  const confirming = confirmMutation.isPending;
  // Something to import or change; without the collection, at least one coin to send.
  const hasSomethingToSend =
    stored === null
      ? selectedCoinIds(rows, decisions).length > 0
      : toImport > 0 || gradesToSet > 0 || detailsToSet > 0;

  function resetChoices() {
    setDecisions({});
    setChoices({});
    setRowEdits({});
    setYearErrors({});
    setSelected(new Set());
    setConfirmError(null);
  }

  // Read my file (no mapping) or Use these columns (a mapping). A failed first read shows under the
  // file field; a failed re-read keeps the preview and decisions and shows by the columns card.
  async function runPreview(chosen: File, mapping: ImportColumnMapping | undefined, chosenSource: ImportSource) {
    const reRead = mapping !== undefined;
    setFileError(null);
    setColumnsError(null);
    setConfirmError(null);
    try {
      const response = await previewMutation.mutateAsync({
        file: chosen,
        mapping,
        source: chosenSource,
      });
      setPreview(response);
      setPreviewSource(chosenSource);
      resetChoices();
      setPreviewVersion((version) => version + 1);
      setFocusSections(reRead);
      setStep('matches');
    } catch (error) {
      const key = importErrorKey(error);
      if (reRead) setColumnsError(key);
      else setFileError({ key, hint: importErrorHint(key) });
    }
  }

  // R5, R6: checked in the browser before any request; a failing file is not kept.
  function handleFileChosen(chosen: File) {
    const error = checkFileBeforeRead(chosen);
    setFile(error === null ? chosen : null);
    setFileError(error);
  }

  function handleRead() {
    if (file) void runPreview(file, undefined, source);
  }

  function handleApplyMapping(mapping: ImportColumnMapping) {
    if (file) void runPreview(file, mapping, previewSource);
  }

  function handleDecisionsChange(changes: ImportDecisions) {
    setDecisions((current) => ({ ...current, ...changes }));
  }

  function goToOwn() {
    setConfirmError(null);
    setStep('own');
  }

  function goBackToMatches() {
    setConfirmError(null);
    setStep('matches');
  }

  function handleChoiceChange(groupKey: string, choice: GroupChoice) {
    setChoices((current) => ({ ...current, [groupKey]: choice }));
    // A group that is no longer ready can't keep selected rows.
    const group = groups.find((entry) => entry.key === groupKey);
    if (group && groupHint(choice) !== null) {
      const lines = new Set(group.rows.map((row) => row.line));
      setSelected((current) => new Set([...current].filter((line) => !lines.has(line))));
    }
  }

  function handleToggleGroup(groupKey: string) {
    const group = groups.find((entry) => entry.key === groupKey);
    if (!group) return;
    setSelected(
      toggleLines(selectableLines(group, choiceFor(group, choices), yearErrors), activeSelected),
    );
  }

  function handleToggleAll() {
    const lines = groups.flatMap((group) =>
      selectableLines(group, choiceFor(group, choices), yearErrors),
    );
    setSelected(toggleLines(lines, activeSelected));
  }

  function handleToggleRow(line: number) {
    const next = new Set(activeSelected);
    if (next.has(line)) next.delete(line);
    else if (next.size < IMPORT_MAX_SUBMISSIONS) next.add(line);
    setSelected(next);
  }

  function handleRowEditChange(line: number, edit: RowEdit) {
    setRowEdits((current) => ({ ...current, [line]: edit }));
  }

  function setYearError(line: number, error: YearError | null) {
    setYearErrors((current) => {
      const next: Record<number, YearError> = {};
      for (const [key, value] of Object.entries(current)) {
        if (Number(key) !== line) next[Number(key)] = value;
      }
      if (error !== null) next[line] = error;
      return next;
    });
  }

  function handleYearBlur(line: number) {
    const row = step2Rows.find((entry) => entry.line === line);
    if (!row) return;
    const error = checkYear(rowEditFor(row, rowEdits).year, importMaxYear());
    setYearError(line, error);
    // A failing row is deselected; once fixed it stays deselected until picked again.
    if (error !== null) {
      setSelected((current) => new Set([...current].filter((entry) => entry !== line)));
    }
  }

  async function handleConfirm() {
    if (!preview) return;
    setConfirmError(null);

    let submissions: ImportConfirmSubmission[] = [];
    if (step === 'own') {
      const maxYear = importMaxYear();
      const failed = new Map<number, YearError>();
      for (const row of step2Rows) {
        if (!activeSelected.has(row.line)) continue;
        const error = checkYear(rowEditFor(row, rowEdits).year, maxYear);
        if (error !== null) failed.set(row.line, error);
      }
      if (failed.size > 0) {
        setYearErrors((current) => ({
          ...current,
          ...Object.fromEntries(failed),
        }));
        setSelected((current) => new Set([...current].filter((line) => !failed.has(line))));
        return;
      }
      submissions = buildSubmissions(groups, choices, rowEdits, activeSelected, fallbackCurrency);
    }

    const coinIds = selectedCoinIds(rows, decisions);
    const grades = selectedGrades(rows, decisions);
    const details = confirmDetails(fileValues);
    const changedNow = stored === null ? null : changedOwned.size;
    try {
      const response = await confirmMutation.mutateAsync({
        coinIds,
        grades,
        ...(submissions.length > 0 ? { submissions } : {}),
        ...(details.length > 0 ? { details } : {}),
      });
      setChangedAtConfirm(changedNow);
      setResult(response);
      setSentSubmissions(submissions);
      setStep('done');
      saveImportSource(currentAccountId(), previewSource);
      track('collection_import_confirmed', {
        ...buildImportConfirmedEvent({
          rows,
          decisions,
          coinIds,
          submissions,
          response,
        }),
        source: previewSource,
      });
    } catch (error) {
      const key = importErrorKey(error);
      setConfirmError({
        key,
        pendingCap: key === 'import.error.tooManyPending',
      });
    }
  }

  function startOver() {
    previewMutation.reset();
    confirmMutation.reset();
    setStep('upload');
    setFile(null);
    setPreview(null);
    resetChoices();
    setResult(null);
    setSentSubmissions([]);
    setFileError(null);
    setColumnsError(null);
    setFocusSections(false);
    setChangedAtConfirm(null);
    // The chosen source and the how-to's open state are kept (R9, D8).
  }

  function downloadRows(notImported: NotImportedRow[]) {
    if (!preview) return;
    const csv = buildNotImportedCsv(
      preview.headers,
      notImported,
      (reason) => t(notImportedReasonKey(reason)),
      t('import.download.reasonHeader'),
    );
    downloadNotImportedCsv(csv);
  }

  // A new mapping re-previews while step 1 stays on screen.
  const repreviewLoadingElement = previewMutation.isPending && (
    <p
      data-testid="import-loading"
      role="status"
      className="text-sm text-[var(--color-neutral-600)]"
    >
      {t('import.previewing')}
    </p>
  );
  const confirmErrorElement = confirmError && (
    <p data-testid="import-confirm-error" role="alert" className="text-sm font-medium text-on-bar">
      {fill(t(confirmError.key), { max: formatCount(MAX_PENDING_PER_USER) })}{' '}
      {t('import.error.nothingImported')}
    </p>
  );
  const pendingCapLink = confirmError?.pendingCap && (
    <Link
      href="/catalog/mine"
      data-testid="import-pending-cap-link"
      className="self-start text-[13px] text-[var(--color-accent)] underline-offset-4 hover:underline"
    >
      {t('nav.mySubmissions')}
    </Link>
  );
  const confirmButton = (enabled: boolean) => (
    <button
      type="button"
      data-testid="import-confirm"
      onClick={() => void handleConfirm()}
      disabled={!enabled || confirming}
      className={barPrimaryClassName}
    >
      {confirming ? t('import.confirming') : t('import.confirm')}
    </button>
  );

  const step2Count = step2Rows.length;
  // R24, R25: ready · not in the catalog · still need a decision; while columns are missing, how many.
  const matchesStatus = mappingComplete
    ? reviewBarStatus(
        { ready: toImport, notInCatalog: step2Count, undecided: undecidedCount, isDesktop },
        t,
        formatCount,
      )
    : fill(t(plural(columnsMissing, 'import.bar.fieldsOne', 'import.bar.fieldsOther')), {
        count: formatCount(columnsMissing),
      });
  const sourceText =
    previewSource === 'spreadsheet'
      ? t(IMPORT_SOURCE_LABEL_KEYS.spreadsheet)
      : fill(t('import.source.from'), { source: t(IMPORT_SOURCE_LABEL_KEYS[previewSource]) });
  const duplicateCount = preview?.summary.duplicateInFile ?? 0;
  const selectedText = fill(t(isDesktop ? 'import.count.desktop' : 'import.count.phone'), {
    count: formatCount(selectedCount),
    max: formatCount(IMPORT_MAX_SUBMISSIONS),
  });
  const ownStatus = atCap
    ? `${selectedText} ${t('import.count.atCap')}`
    : `${selectedText} ${fill(
        t(isDesktop ? 'import.count.desktopMatched' : 'import.count.phoneMatched'),
        {
          count: formatCount(toImport),
        },
      )}`;

  const doneCounts = result ? importDoneCounts(result) : null;
  const doneNotImported = result
    ? rowsNotImported({
        rows,
        decisions,
        submittedLines: new Set(sentSubmissions.map((submission) => submission.line)),
        skippedLines: new Set(result.skipped.map((skipped) => skipped.line)),
      })
    : [];

  return (
    <main
      data-testid="collection-import-page"
      className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-6 px-[clamp(20px,5vw,48px)] py-10 text-[var(--color-text)]"
    >
      <h1
        ref={titleRef}
        tabIndex={-1}
        data-testid="import-title"
        className="text-[28px] font-normal [font-family:var(--font-heading)] focus:outline-none"
      >
        {t('import.title')}
      </h1>

      {step === 'upload' && (
        <>
          <div
            data-testid="import-start"
            hidden={previewMutation.isPending}
            className="flex flex-col gap-6"
          >
            <p className="max-w-[70ch] text-sm text-[var(--color-neutral-600)]">{t('import.intro')}</p>
            <div className="grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-10">
              <ImportSourcePicker
                value={source}
                onChange={setSource}
                howToOpen={howToOpen}
                onHowToOpenChange={setHowToOpen}
              />
              <ImportFileField
                file={file}
                onFileChosen={handleFileChosen}
                error={fileError}
                reading={previewMutation.isPending}
                onRead={handleRead}
                isDesktop={isDesktop}
              />
            </div>
          </div>

          {previewMutation.isPending && (
            <div className="flex flex-col gap-4">
              <p
                data-testid="import-loading"
                role="status"
                className="text-sm text-[var(--color-neutral-600)]"
              >
                {t('import.previewing')}
              </p>
              <ServerWakingNotice show={serverSlow} />
              <div
                data-testid="import-loading-skeleton"
                aria-hidden="true"
                className="flex flex-col gap-3"
              >
                <div className="grid grid-cols-2 gap-3 border-y border-[var(--color-divider)] py-4 sm:grid-cols-4">
                  {Array.from({ length: 4 }, (_, index) => (
                    <Skeleton key={index} className="h-12" />
                  ))}
                </div>
                {Array.from({ length: 7 }, (_, index) => (
                  <Skeleton key={index} className="h-10 w-full" />
                ))}
              </div>
              <ImportSelectionBar key="loading" status={t('import.previewing')}>
                <button type="button" disabled className={barPrimaryClassName}>
                  {t('import.confirm')}
                </button>
              </ImportSelectionBar>
            </div>
          )}
        </>
      )}

      {(step === 'matches' || step === 'own') && preview && (
        <>
          {step === 'matches' && (
            <>
              {!allOwned && <ImportStepper steps={hasStep2 ? 3 : 2} current="matches" />}
              <div
                data-testid="import-file-line"
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm"
              >
                <span data-testid="import-file-name" className="font-medium [overflow-wrap:anywhere]">
                  {file?.name}
                </span>
                <span aria-hidden="true" className="text-[var(--color-neutral-600)]">
                  ·
                </span>
                <span data-testid="import-file-rows" className="tabular-nums text-[var(--color-neutral-600)]">
                  {fill(t(plural(rows.length, 'import.file.rowsOne', 'import.file.rowsOther')), {
                    count: formatCount(rows.length),
                  })}
                </span>
                <span aria-hidden="true" className="text-[var(--color-neutral-600)]">
                  ·
                </span>
                <span data-testid="import-file-source" className="text-[var(--color-neutral-600)]">
                  {sourceText}
                </span>
                {duplicateCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[var(--color-neutral-600)]">
                      ·
                    </span>
                    <span data-testid="import-file-duplicates" className="tabular-nums text-[var(--color-neutral-600)]">
                      {fill(t(plural(duplicateCount, 'import.review.duplicatesOne', 'import.review.duplicates')), {
                        count: formatCount(duplicateCount),
                      })}
                    </span>
                  </>
                )}
                <button
                  type="button"
                  data-testid="import-choose-another"
                  onClick={startOver}
                  disabled={confirming}
                  className="inline-flex min-h-11 cursor-pointer items-center text-[13px] font-medium text-[var(--color-accent)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700 md:min-h-0"
                >
                  {t('import.file.change')}
                </button>
              </div>
              <ImportColumnsCard
                key={`columns-${previewVersion}`}
                headers={preview.headers}
                rows={preview.rows}
                mapping={preview.mapping}
                onApply={handleApplyMapping}
                applying={previewMutation.isPending}
                error={columnsError}
                isDesktop={isDesktop}
                defaultCurrency={fallbackCurrency}
                onDefaultCurrencyChange={setChosenCurrency}
              />
              {repreviewLoadingElement}
              <ServerWakingNotice show={serverSlow} />

              {mappingComplete && (
                <>
                  <ImportWarnings warnings={gradeWarnings} />
                  <ImportDetailWarnings warnings={detailWarnings} />
                </>
              )}

              {mappingComplete && allOwned && (
                <section
                  data-testid="import-all-owned"
                  role="status"
                  className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-neutral-100 p-4"
                >
                  <h2
                    data-testid="import-all-owned-title"
                    className="text-[20px] font-normal [font-family:var(--font-heading)]"
                  >
                    {fill(
                      t(
                        plural(
                          preview.summary.alreadyOwned,
                          'import.allOwned.titleOne',
                          'import.allOwned.titleOther',
                        ),
                      ),
                      { count: formatCount(preview.summary.alreadyOwned) },
                    )}
                  </h2>
                  <p className="text-sm text-[var(--color-neutral-600)]">{t('import.allOwned.body')}</p>
                  {preview.summary.invalid > 0 && (
                    <div className="flex flex-col items-start gap-1">
                      <p data-testid="import-all-owned-invalid" className="text-sm">
                        {fill(
                          t(
                            plural(
                              preview.summary.invalid,
                              'import.allOwned.invalidOne',
                              'import.allOwned.invalidOther',
                            ),
                          ),
                          { count: formatCount(preview.summary.invalid) },
                        )}
                      </p>
                      <button
                        type="button"
                        data-testid="import-all-owned-download"
                        onClick={() =>
                          downloadRows(
                            rowsNotImported({
                              rows,
                              decisions,
                              submittedLines: new Set(),
                            }),
                          )
                        }
                        className="text-[13px] text-[var(--color-accent)] underline-offset-4 hover:underline"
                      >
                        {t('import.download.link')}
                      </button>
                    </div>
                  )}
                  <Link
                    href="/collection"
                    data-testid="import-all-owned-collection-link"
                    className="self-start text-[13px] text-[var(--color-accent)] underline-offset-4 hover:underline"
                  >
                    {t('import.result.viewCollection')}
                  </Link>
                </section>
              )}
            </>
          )}

          {mappingComplete && (
            // Kept mounted (hidden) on step 2, so open sections, pages and find text survive Back.
            <div hidden={step !== 'matches'}>
              <ImportReviewSections
                key={`sections-${previewVersion}`}
                rows={preview.rows}
                mapping={preview.mapping}
                decisions={decisions}
                onDecisionsChange={handleDecisionsChange}
                warnings={preview.warnings}
                fallbackCurrency={fallbackCurrency}
                willChangeCoinIds={willChangeIds}
                willChangeCount={stored !== null && detailsMapped ? willChangeCount : null}
                isDesktop={isDesktop}
                focusFirstHeading={focusSections}
              />
            </div>
          )}

          {step === 'matches' && (
            <>
              {pendingCapLink}

              {!mappingComplete ? (
                <ImportSelectionBar key="fields" status={matchesStatus}>
                  <button
                    type="button"
                    data-testid="import-start-over"
                    onClick={startOver}
                    className={barSecondaryClassName}
                  >
                    {t('import.startOver')}
                  </button>
                </ImportSelectionBar>
              ) : allOwned ? (
                <ImportSelectionBar key="nothing" status={t('import.bar.nothing')}>
                  <button
                    type="button"
                    data-testid="import-bar-import-another"
                    onClick={startOver}
                    className={barSecondaryClassName}
                  >
                    {t('import.result.importAnother')}
                  </button>
                </ImportSelectionBar>
              ) : (
                <ImportSelectionBar key="matches" status={matchesStatus} alert={confirmErrorElement}>
                  <button
                    type="button"
                    data-testid="import-start-over"
                    onClick={startOver}
                    disabled={confirming}
                    className={barSecondaryClassName}
                  >
                    {t('import.startOver')}
                  </button>
                  {hasStep2 ? (
                    <button
                      type="button"
                      data-testid="import-next"
                      onClick={goToOwn}
                      className={barPrimaryClassName}
                    >
                      {t('import.next')}
                    </button>
                  ) : (
                    confirmButton(hasSomethingToSend)
                  )}
                </ImportSelectionBar>
              )}
            </>
          )}
        </>
      )}

      {step === 'own' && preview && (
        <section data-testid="import-own-step" className="flex flex-col gap-5">
          <ImportStepper steps={3} current="own" onBackToMatches={goBackToMatches} />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2
              ref={ownHeadingRef}
              tabIndex={-1}
              data-testid="import-own-heading"
              className="text-[22px] font-normal [font-family:var(--font-heading)] focus:outline-none md:text-[20px]"
            >
              {fill(t(plural(step2Count, 'import.own.titleOne', 'import.own.titleOther')), {
                count: formatCount(step2Count),
              })}
            </h2>
            <button
              type="button"
              data-testid="import-own-download"
              onClick={() =>
                downloadRows(
                  rowsNotImported({
                    rows,
                    decisions,
                    submittedLines: activeSelected,
                  }),
                )
              }
              className="order-last min-h-11 text-[13px] text-[var(--color-accent)] underline-offset-4 hover:underline md:order-none md:min-h-0"
            >
              {t('import.download.link')}
            </button>
          </div>
          <p className="max-w-[70ch] text-sm text-[var(--color-neutral-600)]">
            {t('import.own.intro')}
          </p>
          {toImport > 0 && (
            <p
              data-testid="import-own-from-step1"
              className="rounded-[var(--radius-sm)] bg-neutral-100 px-3 py-2 text-sm text-[var(--color-neutral-600)]"
            >
              {fill(t(plural(toImport, 'import.own.fromStep1One', 'import.own.fromStep1Other')), {
                count: formatCount(toImport),
              })}
              {ownPendingToImport > 0 &&
                ` ${fill(
                  t(
                    plural(
                      ownPendingToImport,
                      'import.own.ownPendingOne',
                      'import.own.ownPendingOther',
                    ),
                  ),
                  {
                    count: formatCount(ownPendingToImport),
                  },
                )}`}
            </p>
          )}
          {atCap && (
            <p
              data-testid="import-own-cap-notice"
              role="status"
              className="rounded-[var(--radius-sm)] border border-accent-200 bg-accent-100 px-3 py-2 text-sm text-accent-700"
            >
              {fill(t('import.cap.notice'), {
                max: formatCount(IMPORT_MAX_SUBMISSIONS),
              })}
            </p>
          )}
          <UnmatchedGroups
            groups={groups}
            choices={choices}
            rowEdits={rowEdits}
            yearErrors={yearErrors}
            selected={activeSelected}
            atCap={atCap}
            hasGradeColumn={preview.mapping.grade !== undefined}
            onChoiceChange={handleChoiceChange}
            onToggleGroup={handleToggleGroup}
            onToggleAll={handleToggleAll}
            onToggleRow={handleToggleRow}
            onRowEditChange={handleRowEditChange}
            onYearBlur={handleYearBlur}
          />
          {pendingCapLink}
          <ServerWakingNotice show={serverSlow} />
          <ImportSelectionBar key="own" status={ownStatus} alert={confirmErrorElement}>
            <button
              type="button"
              data-testid="import-back"
              onClick={goBackToMatches}
              disabled={confirming}
              className={barSecondaryClassName}
            >
              {t('import.back')}
            </button>
            {confirmButton(hasSomethingToSend || selectedCount > 0)}
          </ImportSelectionBar>
        </section>
      )}

      {step === 'done' && result && doneCounts && (
        <>
          <ImportStepper steps={hasStep2 ? 3 : 2} current="done" />
          <section data-testid="import-result" className="flex flex-col gap-4">
            <h2
              ref={resultTitleRef}
              tabIndex={-1}
              data-testid="import-result-title"
              className="text-[20px] font-normal [font-family:var(--font-heading)] focus:outline-none"
            >
              {t('import.result.title')}
            </h2>
            {/* R30: the four counts as one line, then the checklists (R26–R31). */}
            <p
              data-testid="import-result-counts"
              className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-y border-[var(--color-divider)] py-3 text-sm"
            >
              <span>
                {t('import.result.imported')}{' '}
                <span data-testid="import-result-imported" className="font-medium tabular-nums">
                  {formatCount(doneCounts.imported)}
                </span>
              </span>
              <span aria-hidden="true" className="text-[var(--color-neutral-600)]">
                ·
              </span>
              <span>
                {t('import.result.submitted')}{' '}
                <span
                  data-testid="import-result-submitted"
                  className="font-medium tabular-nums text-[var(--color-accent)]"
                >
                  {formatCount(doneCounts.submitted)}
                </span>
              </span>
              <span aria-hidden="true" className="text-[var(--color-neutral-600)]">
                ·
              </span>
              <span>
                {t('import.result.alreadyOwned')}{' '}
                <span data-testid="import-result-already-owned" className="font-medium tabular-nums">
                  {formatCount(doneCounts.alreadyOwned)}
                </span>
                {changedAtConfirm === 0 && (
                  <span
                    data-testid="import-result-already-owned-hint"
                    className={`hidden md:inline ${countHintClassName}`}
                  >
                    {' '}
                    ({t('import.result.alreadyOwnedHint')})
                  </span>
                )}
                {changedAtConfirm !== null && changedAtConfirm > 0 && (
                  <span data-testid="import-result-updated-hint" className={countHintClassName}>
                    {' '}
                    ({fill(t('import.result.updatedHint'), { count: formatCount(changedAtConfirm) })})
                  </span>
                )}
              </span>
              <span aria-hidden="true" className="text-[var(--color-neutral-600)]">
                ·
              </span>
              <span>
                {t('import.result.skippedOthers')}{' '}
                <span data-testid="import-result-skipped-others" className="font-medium tabular-nums">
                  {formatCount(doneCounts.skipped)}
                </span>
              </span>
            </p>

            <ImportChecklistSuggestions isDesktop={isDesktop} />

            {doneCounts.skipped > 0 && (
              <div className="flex flex-col gap-2">
                <p data-testid="import-result-skipped-text" className="text-sm">
                  {fill(
                    t(
                      plural(
                        doneCounts.skipped,
                        'import.result.skippedTextOne',
                        'import.result.skippedTextOther',
                      ),
                    ),
                    {
                      count: formatCount(doneCounts.skipped),
                    },
                  )}
                </p>
                <ul
                  data-testid="import-result-skipped-list"
                  className="hidden list-disc flex-col gap-1 pl-5 text-[13px] text-[var(--color-neutral-600)] md:flex"
                >
                  {result.skipped.map((skipped) => {
                    const row = rows.find((entry) => entry.line === skipped.line);
                    const sent = sentSubmissions.find(
                      (submission) => submission.line === skipped.line,
                    );
                    const parts = [
                      fill(t('import.own.line'), { line: skipped.line }),
                      row?.parsed?.countryRaw ?? '',
                      row?.parsed?.denominationRaw ?? '',
                      sent
                        ? [String(sent.year), sent.mintMark].filter((part) => part !== '').join(' ')
                        : '',
                    ].filter((part) => part !== '');
                    return (
                      <li key={skipped.line} data-testid="import-result-skipped-item">
                        {parts.join(' · ')}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {doneNotImported.length > 0 && (
              <div
                data-testid="import-result-not-imported"
                className="flex flex-col items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-divider)] p-4"
              >
                <p data-testid="import-result-not-imported-title" className="text-sm font-medium">
                  {fill(
                    t(
                      plural(
                        doneNotImported.length,
                        'import.result.notImportedOne',
                        'import.result.notImportedOther',
                      ),
                    ),
                    { count: formatCount(doneNotImported.length) },
                  )}
                </p>
                <p className="text-[13px] text-[var(--color-neutral-600)]">
                  {t('import.result.notImportedHint')}
                </p>
                <button
                  type="button"
                  data-testid="import-result-download"
                  onClick={() => downloadRows(doneNotImported)}
                  className="min-h-11 rounded-[var(--radius-md)] border border-[var(--color-divider)] px-3.5 text-[13px] font-medium hover:border-[var(--color-accent)] md:min-h-9"
                >
                  {t('import.download.button')}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4">
              <Link
                href="/collection"
                data-testid="import-result-collection-link"
                className="text-[13px] text-[var(--color-accent)] underline-offset-4 hover:underline"
              >
                {t('import.result.viewCollection')}
              </Link>
              <Link
                href="/catalog/mine"
                data-testid="import-result-my-submissions-link"
                className="text-[13px] text-[var(--color-accent)] underline-offset-4 hover:underline"
              >
                {t('nav.mySubmissions')}
              </Link>
              <button
                type="button"
                data-testid="import-result-again"
                onClick={startOver}
                className={secondaryButtonClassName}
              >
                {t('import.result.importAnother')}
              </button>
            </div>
          </section>
        </>
      )}
    </main>
  );
}

export default function CollectionImportPage() {
  return (
    <RequireAuth>
      <CollectionImportFlow />
    </RequireAuth>
  );
}
