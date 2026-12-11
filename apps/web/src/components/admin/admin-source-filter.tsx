'use client';

import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { ADMIN_COIN_SOURCES, type AdminCoinSource } from '@coin-collector/shared';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

const SOURCE_LABEL: Record<AdminCoinSource, MessageKey> = {
  form: 'admin.sourceForm',
  import: 'admin.sourceImport',
  all: 'admin.sourceAll',
};

const SOURCE_TEST_ID: Record<AdminCoinSource, string> = {
  form: 'admin-source-form',
  import: 'admin-source-import',
  all: 'admin-source-all',
};

/** Form / Import / All as a radio group of chips: roving tabindex, arrow keys move and select. */
export function AdminSourceFilter({
  value,
  onChange,
}: {
  value: AdminCoinSource;
  onChange: (source: AdminCoinSource) => void;
}) {
  const { t } = useTranslation();
  const buttons = useRef<Partial<Record<AdminCoinSource, HTMLButtonElement | null>>>({});

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, source: AdminCoinSource) {
    const index = ADMIN_COIN_SOURCES.indexOf(source);
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!forward && !backward) return;
    const step = forward ? 1 : -1;
    event.preventDefault();
    const next =
      ADMIN_COIN_SOURCES[(index + step + ADMIN_COIN_SOURCES.length) % ADMIN_COIN_SOURCES.length];
    buttons.current[next]?.focus();
    onChange(next);
  }

  return (
    <div
      role="radiogroup"
      aria-label={t('admin.source')}
      data-testid="admin-source-filter"
      className="flex flex-wrap items-center gap-2"
    >
      {ADMIN_COIN_SOURCES.map((source) => {
        const checked = source === value;
        return (
          <button
            key={source}
            ref={(element) => {
              buttons.current[source] = element;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            data-testid={SOURCE_TEST_ID[source]}
            onClick={() => onChange(source)}
            onKeyDown={(event) => handleKeyDown(event, source)}
            className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-[14px] text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              checked
                ? 'border-accent-700 bg-accent-700 text-on-accent'
                : 'border-neutral-400 bg-card text-text hover:border-accent'
            }`}
          >
            {t(SOURCE_LABEL[source])}
          </button>
        );
      })}
    </div>
  );
}
