'use client';

import Link from 'next/link';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { BarList } from './bar-list';
import { niceAxis } from './chart-layout';
import { ColumnChart } from './column-chart';
import { formatCount } from './stats-format';
import {
  TOP_COUNTRIES,
  TOP_DENOMINATIONS,
  countryHref,
  limitRows,
  type CountRow,
  type DecadeColumn,
  type DecadeStats,
} from './stats-math';
import {
  CARD_CLASSNAME,
  CARD_HEADING_CLASSNAME,
  DIVIDED_CLASSNAME,
  LINK_CLASSNAME,
  NOTE_CLASSNAME,
  SELECT_CLASSNAME,
  SENTENCE_CLASSNAME,
  SUBHEADING_CLASSNAME,
  StatsText,
} from './stats-shared';
import { TableToggle } from './table-toggle';

export interface CountriesSectionProps {
  countries: CountRow[];
  total: number;
  selectedCountry: string;
  denominations: CountRow[];
  onSelectCountry: (country: string) => void;
  decades: DecadeStats;
}

function CountryCard({
  countries,
  total,
  selectedCountry,
  denominations,
  onSelectCountry,
}: Omit<CountriesSectionProps, 'decades'>) {
  const { t, locale } = useTranslation();
  const topCountries = limitRows(countries, TOP_COUNTRIES, (row) => row.count);
  const topDenominations = limitRows(denominations, TOP_DENOMINATIONS, (row) => row.count);

  return (
    <section data-testid="stats-country-card" className={CARD_CLASSNAME}>
      <h2 className={CARD_HEADING_CLASSNAME}>{t('stats.countryTitle')}</h2>
      <p data-testid="stats-country-sentence" className={SENTENCE_CLASSNAME}>
        <StatsText
          template={t(countries.length === 1 ? 'stats.countryAll' : 'stats.countryTop')}
          values={{ country: countries[0].name, n: countries[0].count, total }}
        />
      </p>
      <BarList
        testId="stats-country-list"
        rows={topCountries.rows.map(({ name, count }) => ({
          key: name,
          label: name,
          count,
          href: countryHref(name),
        }))}
        other={
          topCountries.other && {
            label: fill(t('stats.otherCountries'), {
              n: formatCount(topCountries.other.items, locale),
            }),
            count: topCountries.other.total,
          }
        }
      />
      <div className={DIVIDED_CLASSNAME}>
        <div className="flex items-center justify-between gap-[10px]">
          <h3 className={SUBHEADING_CLASSNAME}>{t('stats.denominationTitle')}</h3>
          <select
            data-testid="stats-denomination-select"
            aria-label={t('stats.denominationCountry')}
            value={selectedCountry}
            onChange={(event) => onSelectCountry(event.target.value)}
            className={`${SELECT_CLASSNAME} w-[130px] flex-none`}
          >
            {countries.map(({ name }) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <BarList
          testId="stats-denomination-list"
          rows={topDenominations.rows.map(({ name, count }) => ({ key: name, label: name, count }))}
          other={
            topDenominations.other && {
              label: fill(t('stats.otherDenominations'), {
                n: formatCount(topDenominations.other.items, locale),
              }),
              count: topDenominations.other.total,
            }
          }
        />
      </div>
    </section>
  );
}

function YearsCard({ decades }: { decades: DecadeStats }) {
  const { t, locale } = useTranslation();
  const { columns, top } = decades;
  const tallest = Math.max(...columns.map((column) => column.count));
  const tallestKey = columns.find((column) => column.count === tallest)?.key;

  function labelFor({ kind, year }: DecadeColumn): string {
    return kind === 'before'
      ? fill(t('stats.before'), { year })
      : fill(t('stats.decade'), { decade: year });
  }

  return (
    <section data-testid="stats-years-card" className={`${CARD_CLASSNAME} self-start`}>
      <h2 className={CARD_HEADING_CLASSNAME}>{t('stats.yearsTitle')}</h2>
      <p data-testid="stats-years-sentence" className={SENTENCE_CLASSNAME}>
        <StatsText
          template={t(top.count === 1 ? 'stats.yearsTopOne' : 'stats.yearsTopOther')}
          values={{ decade: String(top.decade), n: top.count }}
        />
      </p>
      <ColumnChart
        testId="stats-years-chart"
        ariaLabel={fill(t('stats.chartYearsAlt'), {
          decade: top.decade,
          n: formatCount(top.count, locale),
        })}
        columns={columns.map((column) => ({
          key: column.key,
          label: labelFor(column),
          compactLabel: labelFor(column),
          total: column.count,
          added: 0,
          valueText: formatCount(column.count, locale),
          valueMode: column.key === tallestKey ? 'if-room' : 'none',
          href: column.href,
        }))}
        axis={niceAxis(tallest)}
        formatTick={(value) => formatCount(value, locale)}
        tone="single"
        size="half"
        labelEvery={{ wide: 2, compact: 4 }}
      />
      <p data-testid="stats-years-hint" className={NOTE_CLASSNAME}>
        {t('stats.yearsHint')}
      </p>
      <TableToggle
        caption={t('stats.yearsTitle')}
        columns={[t('stats.colDecade'), t('stats.colCoins')]}
        rows={columns.map((column) => ({
          key: column.key,
          cells: [
            <Link
              key="decade"
              data-testid="stats-decade-link"
              href={column.href}
              className={`-my-[9px] inline-flex min-h-11 min-w-11 items-center ${LINK_CLASSNAME}`}
            >
              {labelFor(column)}
            </Link>,
            formatCount(column.count, locale),
          ],
        }))}
      />
    </section>
  );
}

/** Countries with their denominations, and issue years by decade; side by side from 900px. */
export function CountriesSection({ decades, ...countryProps }: CountriesSectionProps) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-[20px] min-[900px]:grid-cols-2">
      <CountryCard {...countryProps} />
      <YearsCard decades={decades} />
    </div>
  );
}
