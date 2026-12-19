'use client';

import Link from 'next/link';
import type { OwnershipItem } from '@coin-collector/shared';
import { CoinDisc } from '@/components/ui/coin-disc';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatAverage, formatCount, formatDay, formatRecentDay } from './stats-format';
import {
  BIG_DAY_MIN,
  coinDay,
  coinNotation,
  coinShortName,
  type RecentActivity,
} from './stats-math';
import {
  CARD_CLASSNAME,
  CARD_HEADING_CLASSNAME,
  FOCUS_RING,
  MONO_CLASSNAME,
  NOTE_CLASSNAME,
  StatsNumber,
  StatsText,
} from './stats-shared';

export interface RecentCardProps {
  activity: RecentActivity | null; // null in the small state: the list only
  coins: OwnershipItem[];
  now: Date;
}

function Numbers({ activity }: { activity: RecentActivity }) {
  const { t, locale } = useTranslation();
  const { thisMonth, thisYear, perWeek, bigDays } = activity;
  return (
    <>
      <div className="grid grid-cols-3 gap-[12px]">
        <StatsNumber
          testId="stats-recent-month"
          value={formatCount(thisMonth, locale)}
          label={t('stats.thisMonth')}
        />
        <StatsNumber
          testId="stats-recent-year"
          value={formatCount(thisYear, locale)}
          label={t('stats.thisYear')}
        />
        {perWeek !== null && (
          <StatsNumber
            testId="stats-recent-average"
            value={formatAverage(perWeek, locale)}
            label={t('stats.perWeek')}
          />
        )}
      </div>
      {bigDays.length > 0 && (
        <p data-testid="stats-recent-note" className={NOTE_CLASSNAME}>
          {bigDays.length === 1 ? (
            <StatsText
              template={t('stats.perWeekNoteOne')}
              values={{ date: formatDay(bigDays[0].date, locale), n: bigDays[0].count }}
            />
          ) : (
            <StatsText
              template={t('stats.perWeekNoteMany')}
              values={{ days: bigDays.length, min: BIG_DAY_MIN }}
            />
          )}
        </p>
      )}
    </>
  );
}

/** This month, this year and the weekly average, then the last coins added. */
export function RecentCard({ activity, coins, now }: RecentCardProps) {
  const { t, locale } = useTranslation();

  return (
    <section data-testid="stats-recent-card" className={CARD_CLASSNAME}>
      <h2 className={CARD_HEADING_CLASSNAME}>{t('stats.recentTitle')}</h2>
      {activity && <Numbers activity={activity} />}
      <ul data-testid="stats-recent-list">
        {coins.map((item) => (
          <li key={item.coinId}>
            <Link
              data-testid="stats-recent-item"
              href={`/catalog/${item.coinId}`}
              className={`group flex min-h-[52px] items-center gap-[12px] ${FOCUS_RING}`}
            >
              <CoinDisc
                coin={item.coin}
                side={item.coin.defaultSide}
                size={40}
                className="flex-none"
              />
              <span className="flex min-w-0 flex-1 flex-col leading-[1.4]">
                <span className="text-[14px] font-medium text-text [overflow-wrap:anywhere] group-hover:text-accent-800">
                  {coinShortName(item.coin)}
                </span>
                <span className={`${MONO_CLASSNAME} text-[13px] text-neutral-700`}>
                  {coinNotation(item.coin)}
                </span>
              </span>
              <span className="text-[13px] whitespace-nowrap text-neutral-700">
                {formatRecentDay(coinDay(item, now), now, locale)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
