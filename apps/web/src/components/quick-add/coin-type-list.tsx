'use client';

import { useId, useState } from 'react';
import type { QuickAddCoinType } from '@coin-collector/shared';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface CoinTypeListProps {
  types: QuickAddCoinType[];
  recent: QuickAddCoinType[];
  onPick: (type: QuickAddCoinType) => void;
}

/** Lower case without accents, so "Peso" matches "peso" and "Medio" matches "médio". */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function words(text: string): string[] {
  return fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Every typed word starts a word of the type's name or denomination (assumption 6). */
function matches(type: QuickAddCoinType, queryWords: readonly string[]): boolean {
  if (queryWords.length === 0) return true;
  const own = [...words(type.name), ...words(type.denomination)];
  return queryWords.every((q) => own.some((w) => w.startsWith(q)));
}

const FOCUS_CLASSES = 'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-700';

/** The coin type picker for a roll (R21): a filter field, recent types, then every type. */
export function CoinTypeList({ types, recent, onPick }: CoinTypeListProps) {
  const { t } = useTranslation();
  const fieldId = useId();
  const [query, setQuery] = useState('');
  const queryWords = words(query);
  const shownRecent = recent.filter((type) => matches(type, queryWords));
  const shownAll = types.filter((type) => matches(type, queryWords));

  function option(type: QuickAddCoinType) {
    return (
      <li key={type.key}>
        <button
          type="button"
          data-testid="quick-add-type-option"
          data-type-key={type.key}
          onClick={() => onPick(type)}
          className={`flex min-h-11 w-full cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-[var(--radius-md)] px-3 py-2 text-left hover:bg-neutral-100 ${FOCUS_CLASSES}`}
        >
          <span className="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">
            <span className="block text-[15px] font-medium text-text">{type.name}</span>
            <span className="block text-[13px] text-neutral-700">
              {type.country} · {type.denomination}
            </span>
          </span>
          <span data-testid="quick-add-type-option-count" className="flex-none text-[13px] tabular-nums text-neutral-700">
            {fill(t('quickAdd.ownedOf'), { owned: type.ownedCount, total: type.totalCount })}
          </span>
        </button>
      </li>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fieldId} className="text-sm font-medium text-text">
          {t('quickAdd.typeLabel')}
        </label>
        <input
          id={fieldId}
          type="search"
          data-testid="quick-add-type-search"
          value={query}
          placeholder={t('quickAdd.typePlaceholder')}
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
          className="h-11 w-full rounded-[var(--radius-md)] border border-neutral-400 bg-card px-3 text-[15px] text-text focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-accent-700"
        />
      </div>

      {shownRecent.length > 0 && (
        <section data-testid="quick-add-type-recent" className="flex flex-col gap-1">
          <h3 className="text-[13px] font-medium uppercase tracking-wide text-neutral-700">{t('quickAdd.recentTypes')}</h3>
          <ul className="flex flex-col">{shownRecent.map(option)}</ul>
        </section>
      )}

      <section data-testid="quick-add-type-all" className="flex flex-col gap-1">
        <h3 className="text-[13px] font-medium uppercase tracking-wide text-neutral-700">{t('quickAdd.allTypes')}</h3>
        {shownAll.length > 0 ? (
          <ul className="flex flex-col">{shownAll.map(option)}</ul>
        ) : (
          <p data-testid="quick-add-type-no-match" className="py-2 text-sm text-neutral-700 [overflow-wrap:anywhere]">
            {fill(t('quickAdd.noTypeMatch'), { q: query.trim() })}
          </p>
        )}
      </section>
    </div>
  );
}
