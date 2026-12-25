'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  ImportColumnMapping,
  ImportPreviewRow,
  ImportPreviewWarning,
  OwnershipCurrency,
} from '@coin-collector/shared';
import { ImportDecisionRow } from '@/components/collection-import/import-decision-row';
import { ImportReviewRow } from '@/components/collection-import/import-review-row';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { formatImportCount } from '@/lib/import-own-coins';
import {
  DECISIONS_INITIAL_DESKTOP,
  DECISIONS_INITIAL_PHONE,
  REVIEW_PAGE_SIZE,
  findRows,
  reviewSections,
  rowsLikeThis,
  showMoreCount,
  showNoneMatched,
  type ReviewSection,
  type ReviewSectionId,
} from '@/lib/import-review';
import { effectiveCoin, type ImportDecisions, type RowDecision } from '@/lib/import-selection';

export interface ImportReviewSectionsProps {
  rows: ImportPreviewRow[];
  mapping: ImportColumnMapping;
  decisions: ImportDecisions;
  onDecisionsChange: (changes: ImportDecisions) => void;
  warnings: ImportPreviewWarning[];
  fallbackCurrency: OwnershipCurrency;
  /** Owned coins whose stored values the file changes: their rows say "Will change". */
  willChangeCoinIds: ReadonlySet<string>;
  /** "{n} will change" on Already owned; null when there is nothing to compare with. */
  willChangeCount: number | null;
  isDesktop: boolean;
  /** Focus the first section's heading on mount (after Use these columns). */
  focusFirstHeading?: boolean;
}

const AUTO: RowDecision = { kind: 'auto' };

const SECTION_TEST_IDS: Record<ReviewSectionId, string> = {
  decisions: 'import-section-decisions',
  unreadable: 'import-section-unreadable',
  notInCatalog: 'import-section-not-in-catalog',
  ready: 'import-section-ready',
  owned: 'import-section-owned',
};

const SECTION_TITLES: Record<ReviewSectionId, MessageKey> = {
  decisions: 'import.review.decisions',
  unreadable: 'import.review.unreadable',
  notInCatalog: 'import.summary.unmatched',
  ready: 'import.review.ready',
  owned: 'import.summary.alreadyOwned',
};

const SECTION_HINTS: Partial<Record<ReviewSectionId, MessageKey>> = {
  decisions: 'import.review.decisionsIntro',
  unreadable: 'import.review.unreadableHint',
  notInCatalog: 'import.review.notInCatalogHint',
  ready: 'import.review.readyHint',
};

const FINDABLE: ReadonlySet<ReviewSectionId> = new Set<ReviewSectionId>(['ready', 'owned']);

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';
const showMoreClassName = `inline-flex min-h-11 cursor-pointer items-center text-[13px] font-medium text-accent-700 underline-offset-4 hover:underline md:min-h-0 ${FOCUS_RING}`;

/**
 * Review's row sections (R16–R22). Only the paged rows are rendered; open/closed, the extra pages
 * and the find text are kept until a new preview (the page remounts this with `key`).
 */
export function ImportReviewSections({
  rows,
  mapping,
  decisions,
  onDecisionsChange,
  warnings,
  fallbackCurrency,
  willChangeCoinIds,
  willChangeCount,
  isDesktop,
  focusFirstHeading = false,
}: ImportReviewSectionsProps) {
  const { t, locale } = useTranslation();
  const baseId = useId();
  const [open, setOpen] = useState<Partial<Record<ReviewSectionId, boolean>>>({ decisions: true });
  const [extra, setExtra] = useState<Partial<Record<ReviewSectionId, number>>>({});
  const [query, setQuery] = useState<Partial<Record<ReviewSectionId, string>>>({});
  const firstHeadingRef = useRef<HTMLHeadingElement>(null);
  const formatCount = (value: number) => formatImportCount(value, locale);

  useEffect(() => {
    if (focusFirstHeading) firstHeadingRef.current?.focus();
    // Only on mount: a new preview remounts this component.
  }, []);

  const sections = reviewSections(rows, decisions);

  // Warnings by line, so each rendered row looks its own up.
  const { gradeWarned, detailsByLine } = useMemo(() => {
    const graded = new Set<number>();
    const byLine = new Map<number, ImportPreviewWarning[]>();
    for (const warning of warnings) {
      if (warning.code === 'grade_not_recognised') {
        graded.add(warning.line);
      } else {
        const list = byLine.get(warning.line);
        if (list) list.push(warning);
        else byLine.set(warning.line, [warning]);
      }
    }
    return { gradeWarned: graded, detailsByLine: byLine };
  }, [warnings]);

  function rowProps(row: ImportPreviewRow) {
    const decision = decisions[row.line] ?? AUTO;
    const coin = effectiveCoin(row, decision);
    return {
      row,
      decision,
      hasGradeWarning: gradeWarned.has(row.line),
      detailWarnings: detailsByLine.get(row.line) ?? [],
      fallbackCurrency,
      willChange: coin !== null && willChangeCoinIds.has(coin.id),
    };
  }

  function handleDecisionChange(line: number, decision: RowDecision) {
    onDecisionsChange({ [line]: decision });
  }

  function renderSection(section: ReviewSection, index: number) {
    const { id } = section;
    const isOpen = open[id] === true;
    const panelId = `${baseId}-${id}`;
    const findable = FINDABLE.has(id);
    const text = findable ? (query[id] ?? '') : '';
    const matching = findable && text.trim() !== '' ? findRows(section.rows, text) : section.rows;
    const initial =
      id === 'decisions' ? (isDesktop ? DECISIONS_INITIAL_DESKTOP : DECISIONS_INITIAL_PHONE) : REVIEW_PAGE_SIZE;
    const shown = Math.min(matching.length, initial + (extra[id] ?? 0));
    const visible = matching.slice(0, shown);
    const more = showMoreCount(shown, matching.length);
    const hint = SECTION_HINTS[id];

    return (
      <section key={id} data-testid={SECTION_TEST_IDS[id]} className="flex flex-col gap-3 border-t border-[var(--color-divider)] pt-3">
        <h3
          ref={index === 0 ? firstHeadingRef : undefined}
          tabIndex={-1}
          data-testid="import-section-heading"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 focus:outline-none"
        >
          <button
            type="button"
            data-testid="import-section-toggle"
            aria-expanded={isOpen}
            aria-controls={panelId}
            onClick={() => setOpen((current) => ({ ...current, [id]: !isOpen }))}
            className={`inline-flex min-h-11 cursor-pointer flex-wrap items-baseline gap-x-2 text-left text-[18px] font-normal [font-family:var(--font-heading)] hover:text-accent-700 md:min-h-9 ${FOCUS_RING}`}
          >
            <span aria-hidden="true" className="text-[13px] text-[var(--color-neutral-600)]">
              {isOpen ? '▾' : '▸'}
            </span>
            <span>{t(SECTION_TITLES[id])}</span>
            <span data-testid="import-section-count" className="text-[15px] tabular-nums text-[var(--color-neutral-600)]">
              {formatCount(section.count)}
            </span>
          </button>
          {id === 'decisions' && section.count === 0 && (
            <span data-testid="import-section-nothing-left" className="text-[13px] text-accent-700">
              ✓ {t('import.review.nothingLeft')}
            </span>
          )}
          {id === 'owned' && willChangeCount !== null && willChangeCount > 0 && (
            <span
              data-testid="import-section-will-change"
              className="rounded-[2px] border border-accent-200 bg-accent-100 px-2 py-[2px] text-[12px] text-accent-700"
            >
              {fill(t(willChangeCount === 1 ? 'import.review.willChangeShortOne' : 'import.review.willChangeShort'), {
                count: formatCount(willChangeCount),
              })}
            </span>
          )}
        </h3>

        <div id={panelId} hidden={!isOpen} className="flex flex-col gap-3">
          {isOpen && (
            <>
              {hint && (
                <p data-testid="import-section-hint" className="text-[13px] text-[var(--color-neutral-600)]">
                  {t(hint)}
                </p>
              )}
              {findable && (
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={`${panelId}-find`}
                    className="text-[11px] uppercase tracking-[0.14em] text-[var(--color-neutral-600)]"
                  >
                    {t('import.review.find')}
                  </label>
                  <input
                    id={`${panelId}-find`}
                    type="search"
                    data-testid="import-section-find"
                    value={text}
                    placeholder={t('import.review.findPlaceholder')}
                    onChange={(event) => {
                      const value = event.target.value;
                      setQuery((current) => ({ ...current, [id]: value }));
                      setExtra((current) => ({ ...current, [id]: 0 }));
                    }}
                    className="min-h-11 w-full max-w-[360px] rounded-[var(--radius-sm)] border border-[var(--color-divider)] bg-[var(--color-surface)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-200)] md:min-h-9"
                  />
                </div>
              )}

              {id === 'decisions' && isDesktop ? (
                <table data-testid="import-section-rows" className="w-full border-collapse border-t border-[var(--color-divider)] text-left">
                  <tbody>
                    {visible.map((row) => (
                      <ImportDecisionRow
                        key={row.line}
                        {...rowProps(row)}
                        likeLines={rowsLikeThis(rows, decisions, mapping, row.line)}
                        onDecisionsChange={onDecisionsChange}
                        layout="table"
                      />
                    ))}
                  </tbody>
                </table>
              ) : id === 'decisions' ? (
                <ul data-testid="import-section-rows" className="flex flex-col gap-3">
                  {visible.map((row) => (
                    <ImportDecisionRow
                      key={row.line}
                      {...rowProps(row)}
                      likeLines={rowsLikeThis(rows, decisions, mapping, row.line)}
                      onDecisionsChange={onDecisionsChange}
                      layout="card"
                    />
                  ))}
                </ul>
              ) : (
                <ul data-testid="import-section-rows" className="flex flex-col border-t border-[var(--color-divider)]">
                  {visible.map((row) => (
                    <ImportReviewRow key={row.line} {...rowProps(row)} onDecisionChange={handleDecisionChange} />
                  ))}
                </ul>
              )}

              {more > 0 && (
                <div>
                  <button
                    type="button"
                    data-testid="import-section-show-more"
                    onClick={() => setExtra((current) => ({ ...current, [id]: (current[id] ?? 0) + more }))}
                    className={showMoreClassName}
                  >
                    {fill(t('import.review.showMore'), { count: formatCount(more) })}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    );
  }

  return (
    <div data-testid="import-review-sections" className="flex flex-col gap-4">
      {showNoneMatched(rows) && (
        <div
          data-testid="import-none-matched"
          className="flex flex-col gap-1 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-neutral-100 p-4"
        >
          <p className="text-sm font-medium">{t('import.review.noneMatched')}</p>
          <p className="text-[13px] text-[var(--color-neutral-600)]">{t('import.review.noneMatchedBody')}</p>
        </div>
      )}
      {sections.map(renderSection)}
    </div>
  );
}
