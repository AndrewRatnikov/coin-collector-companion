'use client';

import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

type StepId = 'matches' | 'own' | 'done';

const STEP_LABEL: Record<StepId, MessageKey> = {
  matches: 'import.step.matches',
  own: 'import.step.ownCoins',
  done: 'import.step.done',
};

const STEP_TEST_ID: Record<StepId, string> = {
  matches: 'import-step-matches',
  own: 'import-step-own',
  done: 'import-step-done',
};

/**
 * The import's steps: Check matches, Add your own coins (only with 3 steps), Done. On step 2 the
 * first step is a button back to step 1; on step 3 nothing is a link (a confirmed preview can't be
 * reopened). Phones get a "Step n of total" label instead of the list.
 */
export function ImportStepper({
  steps,
  current,
  onBackToMatches,
}: {
  steps: 2 | 3;
  current: 'matches' | 'own' | 'done';
  onBackToMatches?: () => void;
}) {
  const { t } = useTranslation();
  const ids: StepId[] = steps === 3 ? ['matches', 'own', 'done'] : ['matches', 'done'];
  const currentIndex = ids.indexOf(current);
  const allDone = current === 'done';

  return (
    <div className="flex flex-col gap-1">
      <p
        data-testid="import-step-counter"
        className="text-[12px] uppercase tracking-[0.12em] text-[var(--color-neutral-600)] md:hidden"
      >
        {fill(t('import.step.counter'), {
          n: currentIndex + 1,
          total: ids.length,
        })}{' '}
        · {t(STEP_LABEL[current])}
      </p>
      <ol
        data-testid="import-stepper"
        aria-label={t('import.step.label')}
        className="hidden flex-wrap items-center gap-x-6 gap-y-2 md:flex"
      >
        {ids.map((id, index) => {
          const isCurrent = id === current;
          const isDone = allDone || index < currentIndex;
          const showLink = id === 'matches' && current === 'own' && onBackToMatches !== undefined;
          const marker = (
            <span
              aria-hidden="true"
              className={`inline-flex h-6 w-6 items-center justify-center rounded-full border text-[12px] tabular-nums ${
                isCurrent && !allDone
                  ? 'border-accent-700 bg-accent-700 text-on-accent'
                  : isDone
                    ? 'border-accent-200 bg-accent-100 text-accent-700'
                    : 'border-[var(--color-divider)] text-[var(--color-neutral-600)]'
              }`}
            >
              {isDone && !isCurrent ? '✓' : index + 1}
            </span>
          );
          return (
            <li
              key={id}
              data-testid={STEP_TEST_ID[id]}
              aria-current={isCurrent ? 'step' : undefined}
              className={`flex items-center gap-2 text-[13px] ${
                isCurrent
                  ? 'font-medium text-[var(--color-text)]'
                  : 'text-[var(--color-neutral-600)]'
              }`}
            >
              {showLink ? (
                <button
                  type="button"
                  data-testid="import-step-matches-link"
                  onClick={onBackToMatches}
                  className="flex items-center gap-2 underline-offset-4 hover:text-[var(--color-accent)] hover:underline"
                >
                  {marker}
                  {t(STEP_LABEL[id])}
                </button>
              ) : (
                <>
                  {marker}
                  {t(STEP_LABEL[id])}
                </>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
