'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';
import { CatalogValueCombobox } from '@/components/collection-import/catalog-value-combobox';
import { UnmatchedGroupRows } from '@/components/collection-import/unmatched-group-rows';
import { useCatalogFacets } from '@/lib/hooks/use-catalog';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import {
  GROUPS_PAGE_SIZE,
  checkState,
  choiceFor,
  groupHint,
  importMaxYear,
  newValuesFor,
  selectableLines,
  type CheckState,
  type GroupChoice,
  type GroupChoices,
  type GroupHint,
  type RowEdit,
  type RowEdits,
  type UnmatchedGroup,
  type YearError,
} from '@/lib/import-own-coins';

export interface UnmatchedGroupsProps {
  groups: readonly UnmatchedGroup[];
  choices: GroupChoices;
  rowEdits: RowEdits;
  yearErrors: Readonly<Record<number, YearError>>;
  selected: ReadonlySet<number>;
  atCap: boolean;
  hasGradeColumn: boolean;
  onChoiceChange: (groupKey: string, choice: GroupChoice) => void;
  onToggleGroup: (groupKey: string) => void;
  onToggleAll: () => void;
  onToggleRow: (line: number) => void;
  onRowEditChange: (line: number, edit: RowEdit) => void;
  onYearBlur: (line: number) => void;
}

const HINT_KEY: Record<GroupHint, MessageKey> = {
  needsCountry: 'import.own.needsCountry',
  needsDenomination: 'import.own.needsDenomination',
  needsBoth: 'import.own.needsBoth',
};

const fieldLabelClassName =
  'text-[11px] uppercase tracking-[0.12em] text-[var(--color-neutral-600)]';

type FacetStatus = 'loading' | 'error' | 'ready';

function facetStatus(query: { isError: boolean; data: unknown }): FacetStatus {
  if (query.data !== undefined) return 'ready';
  return query.isError ? 'error' : 'loading';
}

/** A native checkbox whose mixed state is set from script (`indeterminate`). */
function TriStateCheckbox({
  state,
  testId,
  label,
  disabled,
  describedBy,
  onToggle,
}: {
  state: CheckState;
  testId: string;
  label: string;
  disabled: boolean;
  describedBy?: string;
  onToggle: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.indeterminate = state === 'mixed';
  }, [state]);
  return (
    <input
      ref={ref}
      type="checkbox"
      data-testid={testId}
      aria-label={label}
      aria-describedby={describedBy}
      checked={state === 'checked'}
      disabled={disabled}
      onChange={onToggle}
      className="h-4 w-4 accent-[var(--color-accent-700)]"
    />
  );
}

/** The country or the denomination combobox of one group, with its catalog values. */
function GroupCombobox({
  field,
  group,
  groups,
  choice,
  choices,
  onChoiceChange,
}: {
  field: 'country' | 'denomination';
  group: UnmatchedGroup;
  groups: readonly UnmatchedGroup[];
  choice: GroupChoice;
  choices: GroupChoices;
  onChoiceChange: (groupKey: string, choice: GroupChoice) => void;
}) {
  const { t } = useTranslation();
  const allFacets = useCatalogFacets();
  const countries = allFacets.data?.countries ?? [];
  // Denominations of the group's country when it is a catalog country, else every denomination.
  const catalogCountry = countries.includes(choice.country) ? choice.country : undefined;
  const countryFacets = useCatalogFacets(catalogCountry);
  const valuesQuery =
    field === 'country' || catalogCountry === undefined ? allFacets : countryFacets;
  const catalogValues =
    (field === 'country' ? valuesQuery.data?.countries : valuesQuery.data?.denominations) ?? [];

  return (
    <CatalogValueCombobox
      kind={field}
      value={choice[field]}
      rawValue={field === 'country' ? group.countryRaw : group.denominationRaw}
      catalogValues={catalogValues}
      catalogStatus={facetStatus(valuesQuery)}
      newValues={newValuesFor(field, groups, choices, catalogValues, group.key)}
      onChange={(value) => onChoiceChange(group.key, { ...choice, [field]: value })}
      label={fill(
        t(field === 'country' ? 'import.own.countryLabel' : 'import.own.denominationLabel'),
        {
          group: group.label,
        },
      )}
      testId={field === 'country' ? 'import-own-group-country' : 'import-own-group-denomination'}
    />
  );
}

interface GroupView {
  group: UnmatchedGroup;
  index: number;
  choice: GroupChoice;
  hint: GroupHint | null;
  state: CheckState;
  selectedCount: number;
  fixCount: number;
  limit: boolean;
  checkboxDisabled: boolean;
  expanded: boolean;
  rowsId: string;
  hintId: string;
}

/**
 * Step 2's groups of rows that aren't in the catalog: a table at 768px and up, a list below
 * (only one layout renders; both use the same testids). Each group has a checkbox, its country
 * and denomination, a selected count and an expand button that shows its rows.
 */
export function UnmatchedGroups({
  groups,
  choices,
  rowEdits,
  yearErrors,
  selected,
  atCap,
  hasGradeColumn,
  onChoiceChange,
  onToggleGroup,
  onToggleAll,
  onToggleRow,
  onRowEditChange,
  onYearBlur,
}: UnmatchedGroupsProps) {
  const { t } = useTranslation();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const baseId = useId();
  const [showAllGroups, setShowAllGroups] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  const shownGroups = showAllGroups ? groups : groups.slice(0, GROUPS_PAGE_SIZE);
  const hiddenGroups = groups.length - shownGroups.length;
  const maxYear = importMaxYear();

  const allLines = groups.flatMap((group) =>
    selectableLines(group, choiceFor(group, choices), yearErrors),
  );
  const allState = checkState(allLines, selected);
  const allDisabled = allLines.length === 0 || (atCap && allState !== 'checked');

  function toggleExpanded(key: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const views: GroupView[] = shownGroups.map((group, index) => {
    const choice = choiceFor(group, choices);
    const hint = groupHint(choice);
    const lines = selectableLines(group, choice, yearErrors);
    const state = checkState(lines, selected);
    const canAdd = lines.some((line) => !selected.has(line));
    return {
      group,
      index,
      choice,
      hint,
      state,
      selectedCount: group.rows.filter((row) => selected.has(row.line)).length,
      fixCount: group.rows.filter((row) => yearErrors[row.line] !== undefined).length,
      limit: atCap && hint === null && canAdd,
      checkboxDisabled: hint !== null || lines.length === 0 || (state !== 'checked' && atCap),
      expanded: expanded.has(group.key),
      rowsId: `${baseId}-rows-${index}`,
      hintId: `${baseId}-hint-${index}`,
    };
  });

  const selectAll = (
    <TriStateCheckbox
      state={allState}
      testId="import-own-select-all"
      label={t('import.own.selectAllReady')}
      disabled={allDisabled}
      onToggle={onToggleAll}
    />
  );

  const groupCheckbox = (view: GroupView) => (
    <TriStateCheckbox
      state={view.state}
      testId="import-own-group-checkbox"
      label={fill(
        t(
          view.group.rows.length === 1
            ? 'import.own.selectGroupOne'
            : 'import.own.selectGroupOther',
        ),
        { group: view.group.label, count: view.group.rows.length },
      )}
      disabled={view.checkboxDisabled}
      describedBy={view.hint !== null || view.limit ? view.hintId : undefined}
      onToggle={() => onToggleGroup(view.group.key)}
    />
  );

  const toggleButton = (view: GroupView) => (
    <button
      type="button"
      data-testid="import-own-group-toggle"
      aria-expanded={view.expanded}
      aria-controls={view.rowsId}
      aria-label={fill(t(view.expanded ? 'import.own.hideRows' : 'import.own.showRows'), {
        group: view.group.label,
      })}
      onClick={() => toggleExpanded(view.group.key)}
      className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-neutral-600)] hover:text-[var(--color-accent)] md:h-9 md:w-9"
    >
      <span
        aria-hidden="true"
        className={`inline-block transition-transform ${view.expanded ? 'rotate-180' : ''}`}
      >
        ⌄
      </span>
    </button>
  );

  const hintElement = (view: GroupView) =>
    view.hint !== null && (
      <span data-testid="import-own-group-hint" id={view.hintId} className="text-danger">
        {t(HINT_KEY[view.hint])}
      </span>
    );

  const fixCountElement = (view: GroupView) =>
    view.fixCount > 0 && (
      <span data-testid="import-own-group-fix-count" className="text-danger">
        {fill(
          t(view.fixCount === 1 ? 'import.own.rowsNeedFixOne' : 'import.own.rowsNeedFixOther'),
          {
            count: view.fixCount,
          },
        )}
      </span>
    );

  const limitElement = (view: GroupView) =>
    view.limit && (
      <span data-testid="import-own-group-limit" id={view.hint === null ? view.hintId : undefined}>
        {t('import.own.limitReached')}
      </span>
    );

  const selectedElement = (view: GroupView) => (
    <span
      data-testid="import-own-group-selected"
      aria-label={fill(t('import.own.groupSelected'), {
        selected: view.selectedCount,
        total: view.group.rows.length,
      })}
      className="[font-family:var(--font-mono)] tabular-nums"
    >
      {view.selectedCount} / {view.group.rows.length}
    </span>
  );

  const rowsFor = (view: GroupView, layout: 'table' | 'list') => (
    <UnmatchedGroupRows
      id={view.rowsId}
      group={view.group}
      ready={view.hint === null}
      rowEdits={rowEdits}
      yearErrors={yearErrors}
      selected={selected}
      atCap={atCap}
      hasGradeColumn={hasGradeColumn}
      maxYear={maxYear}
      layout={layout}
      onToggleRow={onToggleRow}
      onRowEditChange={onRowEditChange}
      onYearBlur={onYearBlur}
    />
  );

  const combobox = (view: GroupView, field: 'country' | 'denomination') => (
    <GroupCombobox
      field={field}
      group={view.group}
      groups={groups}
      choice={view.choice}
      choices={choices}
      onChoiceChange={onChoiceChange}
    />
  );

  const showMoreGroups = hiddenGroups > 0 && (
    <button
      type="button"
      data-testid="import-own-show-more-groups"
      onClick={() => setShowAllGroups(true)}
      className="min-h-11 self-start text-[13px] text-[var(--color-accent)] underline-offset-4 hover:underline md:min-h-0"
    >
      {fill(
        t(hiddenGroups === 1 ? 'import.own.showMoreGroupsOne' : 'import.own.showMoreGroupsOther'),
        {
          count: hiddenGroups,
        },
      )}
    </button>
  );

  if (isDesktop) {
    const headerClassName =
      'px-2 py-2 text-left text-[11px] font-normal uppercase tracking-[0.12em] text-[var(--color-neutral-600)]';
    return (
      <div data-testid="import-own-groups" className="flex flex-col gap-3">
        <table className="w-full border-collapse text-sm">
          <thead className="border-b border-[var(--color-divider)]">
            <tr>
              <th className={`${headerClassName} w-10`}>{selectAll}</th>
              <th className={headerClassName}>{t('import.own.columnGroup')}</th>
              <th className={headerClassName}>{t('import.field.country')}</th>
              <th className={headerClassName}>{t('import.field.denomination')}</th>
              <th className={`${headerClassName} text-right`}>{t('import.own.columnSelected')}</th>
              <th className={`${headerClassName} w-12`} />
            </tr>
          </thead>
          {views.map((view) => (
            <tbody
              key={view.group.key}
              data-testid="import-own-group"
              data-group-key={view.group.key}
              className="border-b border-[var(--color-divider)]"
            >
              <tr className="align-top">
                <td className="px-2 py-2">{groupCheckbox(view)}</td>
                <td className="px-2 py-2">
                  <div className="flex flex-col gap-0.5">
                    <span data-testid="import-own-group-label" className="font-medium">
                      {view.group.label}
                    </span>
                    {(view.hint !== null || view.fixCount > 0) && (
                      <span className="flex flex-wrap gap-x-2 text-[12px]">
                        {hintElement(view)}
                        {fixCountElement(view)}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-2 py-2">{combobox(view, 'country')}</td>
                <td className="px-2 py-2">{combobox(view, 'denomination')}</td>
                <td className="px-2 py-2 text-right text-[12px]">
                  {view.limit ? limitElement(view) : selectedElement(view)}
                </td>
                <td className="px-2 py-2">{toggleButton(view)}</td>
              </tr>
              {view.expanded && (
                <tr>
                  <td colSpan={6} className="px-2 pb-3">
                    {rowsFor(view, 'table')}
                  </td>
                </tr>
              )}
            </tbody>
          ))}
        </table>
        {showMoreGroups}
      </div>
    );
  }

  const groupCount = groups.length;
  return (
    <div data-testid="import-own-groups" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <label className="flex min-h-11 items-center gap-3 text-sm">
          {selectAll}
          <span aria-hidden="true">{t('import.own.selectAllReady')}</span>
        </label>
        <span
          data-testid="import-own-group-count"
          className="text-[13px] text-[var(--color-neutral-600)]"
        >
          {fill(t(groupCount === 1 ? 'import.own.groupCountOne' : 'import.own.groupCountOther'), {
            count: groupCount,
          })}
        </span>
      </div>
      <ul className="flex flex-col border-t border-[var(--color-divider)]">
        {views.map((view) => (
          <li
            key={view.group.key}
            data-testid="import-own-group"
            data-group-key={view.group.key}
            className="flex flex-col border-b border-[var(--color-divider)]"
          >
            <div className="flex min-h-16 items-center gap-1">
              <label className="flex h-11 w-11 shrink-0 items-center justify-center">
                {groupCheckbox(view)}
              </label>
              <div className="flex min-w-0 flex-1 flex-col">
                <span data-testid="import-own-group-label" className="truncate text-sm font-medium">
                  {view.group.label}
                </span>
                <p
                  data-testid="import-own-group-subline"
                  className="flex flex-wrap gap-x-1 text-[12px] text-[var(--color-neutral-600)]"
                >
                  {view.hint !== null ? (
                    <>{hintElement(view)} · </>
                  ) : (
                    <span>
                      {view.choice.country} · {view.choice.denomination} ·{' '}
                    </span>
                  )}
                  {selectedElement(view)}
                  {view.fixCount > 0 && <> · {fixCountElement(view)}</>}
                  {view.limit && <> · {limitElement(view)}</>}
                </p>
              </div>
              {toggleButton(view)}
            </div>
            {view.expanded && (
              <div className="flex flex-col gap-3 pb-3 pl-11">
                <div className="flex flex-col gap-1">
                  <span aria-hidden="true" className={fieldLabelClassName}>
                    {t('import.field.country')}
                  </span>
                  {combobox(view, 'country')}
                </div>
                <div className="flex flex-col gap-1">
                  <span aria-hidden="true" className={fieldLabelClassName}>
                    {t('import.field.denomination')}
                  </span>
                  {combobox(view, 'denomination')}
                </div>
                {rowsFor(view, 'list')}
              </div>
            )}
          </li>
        ))}
      </ul>
      {showMoreGroups}
    </div>
  );
}
