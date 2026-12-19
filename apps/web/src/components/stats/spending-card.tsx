'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import type { OwnershipCurrency } from '@coin-collector/shared';
import { CHIP_CLASSNAME } from '@/components/sets/add-coins-filter-chip';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';
import { niceAxis } from './chart-layout';
import { ColumnChart } from './column-chart';
import {
  formatCents,
  formatCentsWhole,
  formatCount,
  formatPeriod,
  formatPeriodTick,
} from './stats-format';
import {
  coinFullName,
  priceToCents,
  type CurrencyTotal,
  type PeriodUnit,
  type SpendingPoint,
  type SpendingStats,
} from './stats-math';
import {
  CARD_CLASSNAME,
  CARD_HEADING_CLASSNAME,
  LINK_CLASSNAME,
  Mono,
  NOTE_CLASSNAME,
  ROW_HEADER_CLASSNAME,
  ROW_VALUE_CLASSNAME,
  SENTENCE_CLASSNAME,
  SUBHEADING_CLASSNAME,
  StatsNumber,
  StatsText,
} from './stats-shared';
import { TableToggle } from './table-toggle';

export interface SpendingCardProps {
  paid: CurrencyTotal[];
  spending: SpendingStats;
  onSelectCurrency: (currency: OwnershipCurrency) => void;
}

const OVER_TIME_KEYS: Record<PeriodUnit, MessageKey> = {
  month: 'stats.spendByMonth',
  quarter: 'stats.spendByQuarter',
  year: 'stats.spendByYear',
};

const VALUE_SIZE = 'text-[22px]';
const TABLE_CLASSNAME = 'w-full border-separate border-spacing-0';

function PricedSentence({ paid }: { paid: CurrencyTotal[] }) {
  const { t, locale } = useTranslation();
  if (paid.length === 1) {
    const [{ coins, currency }] = paid;
    return (
      <StatsText
        template={t(coins === 1 ? 'stats.pricedOne' : 'stats.pricedOther')}
        values={{ n: coins, currency }}
      />
    );
  }
  const list = paid.map(({ currency, coins }, index) => (
    <Fragment key={currency}>
      {index > 0 && ', '}
      {currency} <Mono>{formatCount(coins, locale)}</Mono>
    </Fragment>
  ));
  return <StatsText template={t('stats.pricedSeveral')} values={{ list }} />;
}

function OverTime({
  points,
  highest,
  currency,
}: {
  points: SpendingPoint[];
  highest: SpendingPoint;
  currency: OwnershipCurrency;
}) {
  const { t, locale } = useTranslation();
  const { unit } = points[0].period;
  const title = t(OVER_TIME_KEYS[unit]);

  return (
    <div data-testid="stats-spending-over-time" className="flex min-w-0 flex-col gap-[12px]">
      <h3 className={SUBHEADING_CLASSNAME}>{title}</h3>
      <ColumnChart
        testId="stats-spending-chart"
        ariaLabel={fill(t('stats.chartSpendingAlt'), {
          currency,
          period: formatPeriod(t, highest.period, locale),
          amount: formatCents(highest.cents, currency, locale),
        })}
        columns={points.map(({ period, cents }) => ({
          key: period.key,
          label: formatPeriodTick(t, period, locale, false),
          compactLabel: formatPeriodTick(t, period, locale, true),
          total: cents / 100,
          added: 0,
          valueText: formatCentsWhole(cents, currency, locale),
          valueMode: period.key === highest.period.key ? 'if-room' : 'none',
        }))}
        axis={niceAxis(highest.cents / 100)}
        formatTick={(value) => formatCentsWhole(value * 100, currency, locale)}
        tone="single"
        size="half"
        labelEvery={{ wide: 1, compact: unit === 'quarter' ? 3 : 1 }}
      />
      <p data-testid="stats-spending-note" className={NOTE_CLASSNAME}>
        {t('stats.spendDateNote')}
      </p>
      <TableToggle
        caption={title}
        columns={[t('stats.colPeriod'), t('stats.colPaid')]}
        rows={points.map(({ period, cents }) => ({
          key: period.key,
          cells: [formatPeriod(t, period, locale), formatCents(cents, currency, locale)],
        }))}
      />
    </div>
  );
}

/** What was paid in one currency: totals, over time, by country and by set. Nothing is converted. */
export function SpendingCard({ paid, spending, onSelectCurrency }: SpendingCardProps) {
  const { t, locale } = useTranslation();
  const { currency, mostExpensive, points, highest, byCountry, bySet } = spending;
  const money = (cents: number) => formatCents(cents, currency, locale);

  return (
    <section data-testid="stats-spending-card" className={CARD_CLASSNAME}>
      <div className="flex min-w-0 flex-col gap-[10px] min-[900px]:flex-row min-[900px]:items-center min-[900px]:justify-between">
        <h2 className={CARD_HEADING_CLASSNAME}>{t('stats.section.spending')}</h2>
        {paid.length > 1 && (
          <div
            role="group"
            data-testid="stats-currencies"
            aria-label={t('stats.currencyLabel')}
            className="flex flex-wrap items-center gap-[8px]"
          >
            {paid.map((total) => (
              <button
                key={total.currency}
                type="button"
                data-testid="stats-currency-chip"
                data-currency={total.currency}
                aria-pressed={total.currency === currency}
                onClick={() => onSelectCurrency(total.currency)}
                className={`${CHIP_CLASSNAME} min-h-11`}
              >
                {total.currency}
              </button>
            ))}
          </div>
        )}
      </div>

      <p data-testid="stats-priced-sentence" className={SENTENCE_CLASSNAME}>
        <PricedSentence paid={paid} />
      </p>

      <div className="grid grid-cols-2 gap-[16px] min-[900px]:grid-cols-3">
        <StatsNumber
          testId="stats-spending-total"
          value={money(spending.totalCents)}
          label={t('stats.totalPaid')}
          size={VALUE_SIZE}
        />
        <StatsNumber
          testId="stats-spending-average"
          value={money(spending.averageCents)}
          label={t('stats.averagePaid')}
          size={VALUE_SIZE}
        />
        <StatsNumber
          testId="stats-spending-most"
          value={money(priceToCents(mostExpensive.pricePaid ?? '0'))}
          label={
            <>
              {t('stats.mostExpensive')}{' '}
              <Link
                data-testid="stats-most-expensive-link"
                href={`/catalog/${mostExpensive.coinId}`}
                className={`-my-[12px] inline-flex min-h-11 items-center ${LINK_CLASSNAME}`}
              >
                {coinFullName(mostExpensive.coin)}
              </Link>
            </>
          }
          size={VALUE_SIZE}
          className="max-[899px]:col-span-2"
        />
      </div>

      <div
        className={`grid grid-cols-[minmax(0,1fr)] gap-x-[36px] gap-y-[18px] ${points ? 'min-[900px]:grid-cols-2' : ''}`.trimEnd()}
      >
        {points && highest && <OverTime points={points} highest={highest} currency={currency} />}

        <div className="flex min-w-0 flex-col gap-[16px]">
          <div className="flex min-w-0 flex-col gap-[2px]">
            <h3 className={SUBHEADING_CLASSNAME}>{t('stats.countryTitle')}</h3>
            <table
              data-testid="stats-spending-countries"
              aria-label={t('stats.countryTitle')}
              className={TABLE_CLASSNAME}
            >
              <tbody>
                {byCountry.rows.map(({ name, cents }) => (
                  <tr key={name} data-testid="stats-spending-country-row">
                    <th scope="row" className={ROW_HEADER_CLASSNAME}>
                      {name}
                    </th>
                    <td className={ROW_VALUE_CLASSNAME}>{money(cents)}</td>
                  </tr>
                ))}
                {byCountry.other && (
                  <tr>
                    <th scope="row" className={ROW_HEADER_CLASSNAME}>
                      {fill(t('stats.otherCountries'), {
                        n: formatCount(byCountry.other.items, locale),
                      })}
                    </th>
                    <td className={ROW_VALUE_CLASSNAME}>{money(byCountry.other.total)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {bySet && (
            <div className="flex min-w-0 flex-col gap-[2px]">
              <h3 className={SUBHEADING_CLASSNAME}>{t('stats.spendBySet')}</h3>
              <table
                data-testid="stats-spending-sets"
                aria-label={t('stats.spendBySet')}
                className={TABLE_CLASSNAME}
              >
                <tbody>
                  {bySet.rows.map(({ id, name, cents }) => (
                    <tr key={id} data-testid="stats-spending-set-row">
                      <th scope="row" className={ROW_HEADER_CLASSNAME}>
                        {resolveLocalizedText(name, locale)}
                      </th>
                      <td className={ROW_VALUE_CLASSNAME}>{money(cents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {bySet.more > 0 && (
                <p data-testid="stats-spending-more-sets" className={`${NOTE_CLASSNAME} mt-[6px]`}>
                  <StatsText
                    template={t(bySet.more === 1 ? 'stats.moreSetsOne' : 'stats.moreSetsOther')}
                    values={{ n: bySet.more }}
                  />
                </p>
              )}
              <p className={`${NOTE_CLASSNAME} mt-[6px]`}>{t('stats.spendSetNote')}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
