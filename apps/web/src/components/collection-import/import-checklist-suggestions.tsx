'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ChecklistProgressItem } from '@coin-collector/shared';
import { Skeleton } from '@/components/ui/skeleton';
import { track } from '@/lib/analytics';
import { fill } from '@/lib/fill-template';
import { useChecklistProgress, useCreateSet } from '@/lib/hooks/use-user-sets';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatImportCount } from '@/lib/import-own-coins';
import {
  CHECKLISTS_INITIAL_DESKTOP,
  CHECKLISTS_INITIAL_PHONE,
  sortChecklistProgress,
} from '@/lib/import-review';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';
const buttonBase = `inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] px-3.5 text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9 ${FOCUS_RING}`;
const primaryClassName = `${buttonBase} bg-accent-700 text-on-accent hover:bg-accent-800`;
const secondaryClassName = `${buttonBase} border border-neutral-400 text-text hover:border-accent-700`;
const gridClassName = 'grid grid-cols-1 gap-3 md:grid-cols-3';

/**
 * Done's "Your coins already start {n} checklists" (R26–R31). Mounted only on Done, after a
 * confirm succeeded, so no other screen pays for the request. Loading shows 3 card skeletons;
 * a failure (an older API answers 404) or an empty list leaves the section out.
 */
export function ImportChecklistSuggestions({ isDesktop }: { isDesktop: boolean }) {
  const { t, locale } = useTranslation();
  const { data, isPending, isError } = useChecklistProgress();
  const [showAll, setShowAll] = useState(false);
  const formatCount = (value: number) => formatImportCount(value, locale);

  if (isPending) {
    return (
      <div aria-hidden="true" className={gridClassName}>
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            data-testid="import-checklists-skeleton"
            className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-divider)] p-4"
          >
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-1.5 w-full" />
            <Skeleton className="h-9 w-32" />
          </div>
        ))}
      </div>
    );
  }

  if (isError || !data || data.length === 0) return null;

  const sorted = sortChecklistProgress(data);
  const initial = isDesktop ? CHECKLISTS_INITIAL_DESKTOP : CHECKLISTS_INITIAL_PHONE;
  const visible = showAll ? sorted : sorted.slice(0, initial);
  const rest = sorted.length - visible.length;

  return (
    <section data-testid="import-checklists" aria-labelledby="import-checklists-title" className="flex flex-col gap-3">
      <h3
        id="import-checklists-title"
        data-testid="import-checklists-title"
        className="text-[18px] font-normal [font-family:var(--font-heading)]"
      >
        {fill(t(sorted.length === 1 ? 'import.done.checklistsOne' : 'import.done.checklistsOther'), {
          count: formatCount(sorted.length),
        })}
      </h3>
      <p data-testid="import-checklists-intro" className="text-sm text-[var(--color-neutral-600)]">
        {t('import.done.checklistsIntro')}
      </p>
      <ul className={gridClassName}>
        {visible.map((checklist, index) => (
          <ChecklistCard key={checklist.id} checklist={checklist} primary={index === 0} formatCount={formatCount} />
        ))}
      </ul>
      {rest > 0 && (
        <div>
          <button
            type="button"
            data-testid="import-checklists-more"
            onClick={() => setShowAll(true)}
            className={`inline-flex min-h-11 cursor-pointer items-center text-[13px] font-medium text-accent-700 underline-offset-4 hover:underline md:min-h-0 ${FOCUS_RING}`}
          >
            {fill(t(rest === 1 ? 'import.done.moreChecklistsOne' : 'import.done.moreChecklistsOther'), {
              count: formatCount(rest),
            })}
          </button>
        </div>
      )}
    </section>
  );
}

function ChecklistCard({
  checklist,
  primary,
  formatCount,
}: {
  checklist: ChecklistProgressItem;
  primary: boolean;
  formatCount: (value: number) => string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const createSet = useCreateSet();
  const [error, setError] = useState<string | null>(null);
  const percent =
    checklist.coinCount > 0 ? Math.min(100, Math.round((checklist.ownedCount / checklist.coinCount) * 100)) : 0;
  const buttonClassName = primary ? primaryClassName : secondaryClassName;

  // D9: the clone runs here, the way /sets/new does it, and a failure stays on Done.
  function startSet() {
    setError(null);
    createSet.mutate(
      { name: checklist.name, cloneFrom: { type: 'canonical', id: checklist.id } },
      {
        onSuccess: (set) => {
          track('set_cloned', { source: 'canonical', coin_count: checklist.coinCount });
          router.push(`/sets/${set.id}`);
        },
        onError: (err) => {
          setError(err instanceof Error && err.message ? err.message : t('setNew.defaultError'));
        },
      },
    );
  }

  return (
    <li
      data-testid="import-checklist-card"
      data-checklist-id={checklist.id}
      className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-card p-4"
    >
      <p data-testid="import-checklist-name" className="text-[15px] font-medium [overflow-wrap:anywhere]">
        {checklist.name}
      </p>
      <p className="text-[13px] text-[var(--color-neutral-600)]">
        <span data-testid="import-checklist-owned" className="tabular-nums">
          {fill(t('import.done.youOwn'), {
            owned: formatCount(checklist.ownedCount),
            total: formatCount(checklist.coinCount),
          })}
        </span>
        {checklist.yourSetId !== null && (
          <>
            {' '}
            <span data-testid="import-checklist-in-sets">{t('import.done.inYourSets')}</span>
          </>
        )}
      </p>
      <div
        data-testid="import-checklist-progress"
        aria-hidden="true"
        className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200"
      >
        <div className="h-full rounded-full bg-accent-700" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-1">
        {checklist.yourSetId !== null ? (
          <Link data-testid="import-checklist-open" href={`/sets/${checklist.yourSetId}`} className={buttonClassName}>
            {t('import.done.openSet')}
          </Link>
        ) : (
          <button
            type="button"
            data-testid="import-checklist-start"
            onClick={startSet}
            disabled={createSet.isPending}
            className={buttonClassName}
          >
            {t('dashboard.suggestionCta')}
          </button>
        )}
      </div>
      {error && (
        <p data-testid="import-checklist-error" role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
