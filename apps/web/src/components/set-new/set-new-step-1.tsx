'use client';

import type { ReactNode } from 'react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { StartOption } from '@/lib/new-set-entry';
import { HEADING_FONT, PRIMARY_BUTTON_CLASS } from '@/components/set-new/set-new-shared';

const OPTIONS: StartOption[] = ['canonical', 'public', 'blank'];

const OPTION_TEXT_KEYS = {
  canonical: {
    title: 'setNew.optionCanonicalTitle',
    description: 'setNew.optionCanonicalDescription',
  },
  public: { title: 'setNew.optionPublicTitle', description: 'setNew.optionPublicDescription' },
  blank: { title: 'setNew.optionBlankTitle', description: 'setNew.optionBlankDescription' },
} as const;

export interface SetNewStep1Props {
  notFound: boolean;
  option: StartOption;
  onSelectOption: (next: StartOption) => void;
  /** Shown for the canonical option. */
  checklistPicker: ReactNode;
  /** Shown for the public option. */
  publicSetPicker: ReactNode;
  onContinueBlank: () => void;
}

/** Step 1: the start option cards, then the selected option's picker or the blank panel. */
export function SetNewStep1({
  notFound,
  option,
  onSelectOption,
  checklistPicker,
  publicSetPicker,
  onContinueBlank,
}: SetNewStep1Props) {
  const { t } = useTranslation();

  return (
    <section data-testid="set-new-step-1" className="flex flex-col gap-5">
      {notFound && (
        <p
          data-testid="set-new-not-found"
          className="rounded-[var(--radius-md)] border border-neutral-300 bg-surface px-4 py-3 text-sm text-neutral-800"
        >
          {t('setNew.notFound')}
        </p>
      )}

      <h2 className={`${HEADING_FONT} text-[26px] font-semibold`}>
        {t('setNew.startHeading')}
      </h2>

      <div
        role="radiogroup"
        aria-label={t('setNew.stepStart')}
        className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]"
      >
        {OPTIONS.map((id) => {
          const selected = option === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              data-testid={`set-new-option-${id}`}
              onClick={() => onSelectOption(id)}
              className={`flex flex-col items-start gap-1.5 rounded-[var(--radius-lg)] text-left transition hover:border-accent hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent-200 ${
                selected
                  ? 'border-2 border-accent bg-accent-100 p-[18px]'
                  : 'border border-neutral-300 bg-card p-[19px]'
              }`}
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-base font-semibold">{t(OPTION_TEXT_KEYS[id].title)}</span>
                {id === 'canonical' && (
                  <span
                    data-testid="set-new-recommended"
                    className="rounded-full bg-accent-800 px-2 py-0.5 text-[11px] font-semibold text-accent-100"
                  >
                    {t('setNew.recommended')}
                  </span>
                )}
              </span>
              <span className="text-sm text-neutral-800">
                {t(OPTION_TEXT_KEYS[id].description)}
              </span>
            </button>
          );
        })}
      </div>

      {option === 'canonical' && checklistPicker}

      {option === 'public' && publicSetPicker}

      {option === 'blank' && (
        <div
          data-testid="set-new-blank-panel"
          className="flex flex-col items-start gap-4 rounded-[var(--radius-lg)] bg-surface p-5"
        >
          <p className="text-sm text-neutral-800">{t('setNew.blankExplanation')}</p>
          <button
            type="button"
            data-testid="set-new-continue"
            onClick={onContinueBlank}
            className={`min-h-11 ${PRIMARY_BUTTON_CLASS}`}
          >
            {t('setNew.continue')}
          </button>
        </div>
      )}
    </section>
  );
}
