'use client';

import { useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { collapseWhitespace, foldValue, type NewValue } from '@/lib/import-own-coins';

export interface CatalogValueComboboxProps {
  kind: 'country' | 'denomination';
  /** The chosen value; '' = none. */
  value: string;
  /** The group's raw cell, offered as the Add option while the field is empty. */
  rawValue: string;
  catalogValues: readonly string[];
  catalogStatus: 'loading' | 'error' | 'ready';
  /** Values new in this import, chosen in other groups. */
  newValues: readonly NewValue[];
  /** Called with the folded value; '' when cleared. */
  onChange: (value: string) => void;
  /** Accessible name. */
  label: string;
  /** Prefix of every data-testid. */
  testId: string;
  disabled?: boolean;
}

type Option =
  | { kind: 'catalog'; value: string }
  | { kind: 'new'; value: string; groupCount: number }
  | { kind: 'add'; value: string };

const sectionLabelClassName =
  'px-3 pb-1 pt-2 text-[11px] uppercase tracking-[0.12em] text-[var(--color-neutral-600)]';

/** ARIA 1.2 combobox: catalog values, values new in this import, and an Add option. */
export function CatalogValueCombobox({
  kind,
  value,
  rawValue,
  catalogValues,
  catalogStatus,
  newValues,
  onChange,
  label,
  testId,
  disabled = false,
}: CatalogValueComboboxProps) {
  const { t } = useTranslation();
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value);
  const [activeIndex, setActiveIndex] = useState(-1);

  const query = text.trim().toLowerCase();
  const matches = (candidate: string) => query === '' || candidate.toLowerCase().includes(query);
  const catalogOptions = catalogStatus === 'ready' ? catalogValues.filter(matches) : [];
  const newOptions = newValues.filter((entry) => matches(entry.value));

  const typed = collapseWhitespace(text);
  const addValue = typed !== '' ? typed : value === '' ? collapseWhitespace(rawValue) : '';
  const listed = [...catalogValues, ...newValues.map((entry) => entry.value), value];
  const showAdd =
    addValue !== '' &&
    !listed.some((entry) => entry !== '' && entry.toLowerCase() === addValue.toLowerCase());

  const options: Option[] = [
    ...catalogOptions.map((entry): Option => ({
      kind: 'catalog',
      value: entry,
    })),
    ...newOptions.map((entry): Option => ({
      kind: 'new',
      value: entry.value,
      groupCount: entry.groupCount,
    })),
    ...(showAdd ? [{ kind: 'add', value: addValue } as Option] : []),
  ];
  const optionId = (index: number) => `${listboxId}-option-${index}`;

  function openList() {
    if (open || disabled) return;
    setText(value);
    setActiveIndex(-1);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setActiveIndex(-1);
    setText(value);
  }

  function choose(picked: string) {
    const folded = foldValue(
      picked,
      catalogValues,
      newValues.map((entry) => entry.value),
    );
    setOpen(false);
    setActiveIndex(-1);
    setText(folded);
    onChange(folded);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!open) {
          openList();
          return;
        }
        setActiveIndex((index) => Math.min(index + 1, options.length - 1));
        return;
      case 'ArrowUp':
        event.preventDefault();
        setActiveIndex((index) => Math.max(index - 1, 0));
        return;
      case 'Enter': {
        if (!open) return;
        event.preventDefault();
        const active = options[activeIndex] as Option | undefined;
        if (active) {
          choose(active.value);
        } else if (typed !== '') {
          choose(typed);
        } else if (value !== '') {
          // An emptied field cleared with Enter.
          choose('');
        }
        return;
      }
      case 'Escape':
        if (open) {
          event.preventDefault();
          close();
        }
        return;
      default:
        return;
    }
  }

  const lowerValue = value.toLowerCase();
  const isCatalogValue = catalogValues.some((entry) => entry.toLowerCase() === lowerValue);
  const isNewInImport = newValues.some((entry) => entry.value.toLowerCase() === lowerValue);
  const showNewTag =
    value !== '' && !open && catalogStatus === 'ready' && !isCatalogValue && !isNewInImport;
  const showNewInImport = value !== '' && !open && !isCatalogValue && isNewInImport;

  function optionClassName(index: number) {
    return `cursor-pointer px-3 py-2 text-sm ${
      index === activeIndex ? 'bg-accent-100 text-[var(--color-text)]' : 'text-[var(--color-text)]'
    } hover:bg-neutral-100`;
  }

  // Keeps focus in the input, so picking with the mouse doesn't blur and close the list first.
  const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();

  return (
    <div className="relative w-full">
      <div className="relative flex items-center">
        <input
          type="text"
          role="combobox"
          data-testid={testId}
          aria-label={label}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          autoComplete="off"
          disabled={disabled}
          placeholder={t('import.combo.placeholder')}
          value={open ? text : value}
          onFocus={openList}
          onClick={openList}
          onBlur={() => {
            if (open) close();
          }}
          onChange={(event) => {
            setText(event.target.value);
            setActiveIndex(-1);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--color-divider)] bg-[var(--color-surface)] px-3 py-2 pr-24 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-200)] disabled:cursor-not-allowed disabled:opacity-60 md:min-h-9"
        />
        {showNewTag && (
          <span
            data-testid={`${testId}-new-tag`}
            className="pointer-events-none absolute right-2 rounded-[2px] border border-accent-200 bg-accent-100 px-1.5 py-[1px] text-[11px] text-accent-700"
          >
            {t('import.combo.newTag')}
          </span>
        )}
        {showNewInImport && (
          <span
            data-testid={`${testId}-new-in-import`}
            className="pointer-events-none absolute right-2 text-[11px] text-[var(--color-neutral-600)]"
          >
            {t('import.combo.newInImport')}
          </span>
        )}
      </div>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={label}
          data-testid={`${testId}-listbox`}
          onMouseDown={keepFocus}
          className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-[var(--radius-sm)] border border-[var(--color-divider)] bg-[var(--color-bg)] py-1 shadow-[var(--shadow-lg)]"
        >
          <div role="group" aria-label={t('import.combo.inCatalog')}>
            <div role="presentation" className={sectionLabelClassName}>
              {t('import.combo.inCatalog')}
            </div>
            {catalogStatus === 'loading' && (
              <div
                data-testid={`${testId}-loading`}
                className="px-3 py-2 text-sm text-[var(--color-neutral-600)]"
              >
                {t('import.combo.loading')}
              </div>
            )}
            {catalogStatus === 'error' && (
              <div
                data-testid={`${testId}-error`}
                className="px-3 py-2 text-sm text-[var(--color-neutral-600)]"
              >
                {t('import.combo.error')}
              </div>
            )}
            {catalogStatus === 'ready' && catalogOptions.length === 0 && (
              <div
                data-testid={`${testId}-no-match`}
                className="px-3 py-2 text-sm text-[var(--color-neutral-600)]"
              >
                {t('import.combo.noMatch')}
              </div>
            )}
            {catalogOptions.map((entry, index) => (
              <div
                key={`catalog-${entry}`}
                id={optionId(index)}
                role="option"
                aria-selected={index === activeIndex}
                data-testid={`${testId}-option`}
                data-value={entry}
                onClick={() => choose(entry)}
                className={optionClassName(index)}
              >
                {entry}
              </div>
            ))}
          </div>

          {newOptions.length > 0 && (
            <div role="group" aria-label={t('import.combo.newInImport')}>
              <div role="presentation" className={sectionLabelClassName}>
                {t('import.combo.newInImport')}
              </div>
              {newOptions.map((entry, offset) => {
                const index = catalogOptions.length + offset;
                const count = entry.groupCount;
                return (
                  <div
                    key={`new-${entry.value}`}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === activeIndex}
                    data-testid={`${testId}-option`}
                    data-value={entry.value}
                    onClick={() => choose(entry.value)}
                    className={`${optionClassName(index)} flex items-baseline justify-between gap-3`}
                  >
                    <span>{entry.value}</span>
                    <span className="text-[12px] text-[var(--color-neutral-600)]">
                      {fill(
                        t(count === 1 ? 'import.own.groupCountOne' : 'import.own.groupCountOther'),
                        { count },
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {showAdd && (
            <div
              id={optionId(options.length - 1)}
              role="option"
              aria-selected={options.length - 1 === activeIndex}
              data-testid={`${testId}-add`}
              onClick={() => choose(addValue)}
              className={`${optionClassName(options.length - 1)} border-t border-[var(--color-divider)]`}
            >
              {fill(
                t(kind === 'country' ? 'import.combo.addCountry' : 'import.combo.addDenomination'),
                {
                  value: addValue,
                },
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
