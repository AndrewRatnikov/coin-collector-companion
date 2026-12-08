'use client';

import { useId, useState } from 'react';
import { getCoinName, type ApplySetSourceUpdatesRequest } from '@coin-collector/shared';
import { CoinDisc } from '@/components/ui/coin-disc';
import { FOCUS_RING } from '@/components/set-page/set-page-shared';
import { track } from '@/lib/analytics';
import { getShownSide } from '@/lib/coin-sides';
import { fill } from '@/lib/fill-template';
import { useApplySetSourceUpdates, useSetSourceUpdates } from '@/lib/hooks/use-set-source-updates';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';

export interface SetSourceUpdatesPanelProps {
  setId: string;
}

const PRIMARY_BUTTON = `inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] bg-accent-700 px-4 text-sm font-medium text-on-accent hover:bg-accent-800 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;
const SECONDARY_BUTTON = `inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-4 text-sm font-medium text-text hover:border-accent disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;

/**
 * "N new coins in {source}" on an owned clone: the coins added to the set's source since the
 * clone. Add all, or review and add / dismiss one by one. It renders nothing while loading, when
 * the request fails, when the set has no source and when nothing is new, so it never blocks the
 * page. It stays mounted while hidden, so a request's callbacks still run after the list empties.
 */
export function SetSourceUpdatesPanel({ setId }: SetSourceUpdatesPanelProps) {
  const { t, locale } = useTranslation();
  const query = useSetSourceUpdates(setId);
  const apply = useApplySetSourceUpdates(setId);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const listId = useId();

  const data = query.data;
  if (query.isError || !data || data.source === null || data.coins.length === 0) {
    return null;
  }

  const { source, coins } = data;
  const sourceName = resolveLocalizedText(source.name, locale);
  const count = coins.length;
  const summaryTemplate =
    count === 1 ? t('setPage.sourceUpdatesOne') : fill(t('setPage.sourceUpdatesOther'), { n: count });
  const summaryParts = summaryTemplate.split('{source}');

  function send(body: ApplySetSourceUpdatesRequest) {
    setFailed(false);
    const sourceType = source.type;
    apply.mutate(body, {
      onSuccess: () => {
        track('set_source_updates_applied', {
          added: body.add?.length ?? 0,
          dismissed: body.dismiss?.length ?? 0,
          sourceType,
        });
      },
      onError: () => {
        setFailed(true);
      },
    });
  }

  return (
    <section
      data-testid="set-source-updates"
      aria-label={fill(t('setPage.sourceUpdatesListLabel'), { source: sourceName })}
      className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-accent-400 bg-accent-100 px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p data-testid="set-source-updates-summary" className="min-w-0 flex-1 text-sm text-accent-800">
          {summaryParts[0]}
          {summaryParts.length > 1 && (
            <>
              <em data-testid="set-source-updates-source">{sourceName}</em>
              {summaryParts.slice(1).join(sourceName)}
            </>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="set-source-updates-add-all"
            disabled={apply.isPending}
            onClick={() => send({ add: coins.map((coin) => coin.id) })}
            className={PRIMARY_BUTTON}
          >
            {t('setPage.sourceUpdatesAddAll')}
          </button>
          <button
            type="button"
            data-testid="set-source-updates-review"
            aria-expanded={reviewOpen}
            aria-controls={listId}
            onClick={() => setReviewOpen((open) => !open)}
            className={SECONDARY_BUTTON}
          >
            {t('setPage.sourceUpdatesReview')}
          </button>
        </div>
      </div>
      {failed && (
        <p role="alert" data-testid="set-source-updates-error" className="text-sm font-medium text-danger">
          {t('setPage.sourceUpdatesFailed')}
        </p>
      )}
      {reviewOpen && (
        <ul id={listId} data-testid="set-source-updates-list" className="flex flex-col">
          {coins.map((coin) => {
            const name = getCoinName(coin);
            return (
              <li
                key={coin.id}
                data-testid="set-source-updates-row"
                data-coin-id={coin.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-accent-400 py-2"
              >
                <CoinDisc coin={coin} side={getShownSide(coin)} size={40} />
                <div className="flex min-w-0 flex-1 flex-col gap-px">
                  <span
                    data-testid="set-source-updates-row-title"
                    className="text-[15px] font-semibold leading-[1.3] text-text [overflow-wrap:anywhere]"
                  >
                    {name.title}
                  </span>
                  <span data-testid="set-source-updates-row-subtitle" className="text-xs text-neutral-700">
                    {name.subtitle}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="set-source-updates-row-add"
                    aria-label={fill(t('setPage.sourceUpdatesAddLabel'), { title: name.title })}
                    disabled={apply.isPending}
                    onClick={() => send({ add: [coin.id] })}
                    className={PRIMARY_BUTTON}
                  >
                    {t('setPage.sourceUpdatesAdd')}
                  </button>
                  <button
                    type="button"
                    data-testid="set-source-updates-row-dismiss"
                    aria-label={fill(t('setPage.sourceUpdatesDismissLabel'), { title: name.title })}
                    disabled={apply.isPending}
                    onClick={() => send({ dismiss: [coin.id] })}
                    className={SECONDARY_BUTTON}
                  >
                    {t('setPage.sourceUpdatesDismiss')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
