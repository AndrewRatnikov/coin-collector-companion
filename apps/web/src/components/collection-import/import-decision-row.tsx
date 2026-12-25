'use client';

import type { ReactNode } from 'react';
import type { ImportPreviewRow, ImportPreviewWarning, OwnershipCurrency } from '@coin-collector/shared';
import {
  ImportRowActions,
  ImportRowFacts,
  ROW_STATUS_CLASS,
  rowStatusKey,
} from '@/components/collection-import/import-review-row';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatImportCount } from '@/lib/import-own-coins';
import { formatImportCoinLabel, type ImportDecisions, type RowDecision } from '@/lib/import-selection';

export interface ImportDecisionRowProps {
  row: ImportPreviewRow;
  decision: RowDecision;
  /** The other undecided rows like this one (R20, `rowsLikeThis`). */
  likeLines: readonly number[];
  onDecisionsChange: (changes: ImportDecisions) => void;
  /** A `<tr>` in the desktop table, a card on a phone. */
  layout: 'table' | 'card';
  hasGradeWarning: boolean;
  detailWarnings: ImportPreviewWarning[];
  fallbackCurrency: OwnershipCurrency;
  willChange: boolean;
}

const linkButtonClassName =
  'inline-flex min-h-11 cursor-pointer items-center text-left text-[13px] font-medium text-accent-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700 md:min-h-0';

/** An ambiguous row in Needs your decision (R19, R20): its candidates as a radio group "Line {line}". */
export function ImportDecisionRow({
  row,
  decision,
  likeLines,
  onDecisionsChange,
  layout,
  hasGradeWarning,
  detailWarnings,
  fallbackCurrency,
  willChange,
}: ImportDecisionRowProps) {
  const { t, locale } = useTranslation();
  const pickedId =
    decision.kind === 'pick' && row.candidates.some((candidate) => candidate.id === decision.coin.id)
      ? decision.coin.id
      : null;
  const likeCount = likeLines.length;
  const formattedLike = formatImportCount(likeCount, locale);

  function change(line: number, next: RowDecision) {
    onDecisionsChange({ [line]: next });
  }

  function applyToLikeRows() {
    if (decision.kind !== 'pick') return;
    const picked: RowDecision = { kind: 'pick', coin: decision.coin };
    onDecisionsChange(Object.fromEntries(likeLines.map((line) => [line, picked])));
  }

  const lineAndStatus = (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="[font-family:var(--font-mono)] text-[12px] tabular-nums text-[var(--color-neutral-600)]">
        {row.line}
      </span>
      <span
        data-testid="import-row-status"
        className={`text-[12px] uppercase tracking-[0.1em] ${ROW_STATUS_CLASS[row.status]}`}
      >
        {t(rowStatusKey(row, decision))}
      </span>
    </div>
  );

  const valuesAndFacts = (
    <div className="flex min-w-0 flex-col gap-1">
      <span data-testid="import-row-values" className="text-sm text-[var(--color-neutral-600)] [overflow-wrap:anywhere]">
        {row.values.join(' · ')}
      </span>
      <ImportRowFacts
        row={row}
        decision={decision}
        hasGradeWarning={hasGradeWarning}
        detailWarnings={detailWarnings}
        fallbackCurrency={fallbackCurrency}
        willChange={willChange}
      />
    </div>
  );

  const candidates = (
    <div className="flex min-w-0 flex-col gap-2">
      <fieldset data-testid="import-row-candidates" className="flex min-w-0 flex-wrap gap-2">
        <legend className="sr-only">{fill(t('import.own.line'), { line: row.line })}</legend>
        {row.candidates.map((candidate) => {
          const checked = candidate.id === pickedId;
          return (
            <label
              key={candidate.id}
              className={`inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-md)] px-3 text-[13px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-700 md:min-h-9 ${
                checked
                  ? 'border-2 border-accent-700 bg-accent-100 font-medium'
                  : 'border border-neutral-400 hover:border-accent-700'
              }`}
            >
              <input
                type="radio"
                name={`import-candidate-${row.line}`}
                value={candidate.id}
                data-testid="import-row-candidate"
                checked={checked}
                onChange={() => change(row.line, { kind: 'pick', coin: candidate })}
                className="sr-only"
              />
              {checked && <span aria-hidden="true">✓&nbsp;</span>}
              {formatImportCoinLabel(candidate)}
            </label>
          );
        })}
      </fieldset>
      {likeCount > 0 && decision.kind === 'auto' && (
        <p data-testid="import-row-same" className="text-[13px] text-[var(--color-neutral-600)]">
          {fill(t(likeCount === 1 ? 'import.review.sameOne' : 'import.review.sameOther'), {
            count: formattedLike,
          })}
        </p>
      )}
      {likeCount > 0 && decision.kind === 'pick' && (
        <button type="button" data-testid="import-row-use-for" onClick={applyToLikeRows} className={linkButtonClassName}>
          {fill(t(likeCount === 1 ? 'import.review.useForOne' : 'import.review.useForOther'), {
            count: formattedLike,
          })}
        </button>
      )}
    </div>
  );

  const actions = <ImportRowActions row={row} decision={decision} onDecisionChange={change} />;

  if (layout === 'table') {
    return (
      <tr
        data-testid="import-decision-row"
        data-line={row.line}
        data-decision={decision.kind}
        className={`border-b border-[var(--color-divider)] align-top ${decision.kind === 'skip' ? 'opacity-60' : ''}`}
      >
        <Cell className="w-[1%] whitespace-nowrap">{lineAndStatus}</Cell>
        <Cell className="w-[30%]">{valuesAndFacts}</Cell>
        <Cell>{candidates}</Cell>
        <Cell className="w-[1%] whitespace-nowrap">{actions}</Cell>
      </tr>
    );
  }

  return (
    <li
      data-testid="import-decision-row"
      data-line={row.line}
      data-decision={decision.kind}
      className={`flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-divider)] p-3 ${
        decision.kind === 'skip' ? 'opacity-60' : ''
      }`}
    >
      {lineAndStatus}
      {valuesAndFacts}
      {candidates}
      {actions}
    </li>
  );
}

function Cell({ className = '', children }: { className?: string; children: ReactNode }) {
  return <td className={`px-2 py-3 ${className}`.trimEnd()}>{children}</td>;
}
