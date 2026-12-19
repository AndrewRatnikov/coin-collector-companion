'use client';

import type { SetMembership } from '@coin-collector/shared';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';
import { PERCENT_AXIS, niceAxis, type ValueLabelMode } from './chart-layout';
import { ColumnChart, type ColumnChartColumn } from './column-chart';
import {
  formatCount,
  formatDay,
  formatMonthYear,
  formatPeriod,
  formatPeriodTick,
} from './stats-format';
import type {
  CollectionProgress,
  PeriodUnit,
  ProgressPoint,
  SetProgressPoint,
  SetProgressStats,
} from './stats-math';
import {
  CARD_CLASSNAME,
  CARD_HEADING_CLASSNAME,
  Mono,
  NOTE_CLASSNAME,
  ROW_HEADER_CLASSNAME,
  ROW_VALUE_CLASSNAME,
  SELECT_CLASSNAME,
  SENTENCE_CLASSNAME,
  StatsText,
} from './stats-shared';
import { TableToggle } from './table-toggle';

export interface ProgressCardProps {
  collection: CollectionProgress;
  sets: SetMembership[]; // pickable, sorted by localized name
  selectedSetId: string | null; // null = whole collection
  setProgress: SetProgressStats | null; // for selectedSetId
  onSelectSet: (id: string | null) => void;
}

const ALL = 'all';

const BIGGEST_KEYS: Record<PeriodUnit, MessageKey> = {
  month: 'stats.biggestMonth',
  quarter: 'stats.biggestQuarter',
  year: 'stats.biggestYear',
};

const LEGEND_KEYS: Record<PeriodUnit, MessageKey> = {
  month: 'stats.legendAddedMonth',
  quarter: 'stats.legendAddedQuarter',
  year: 'stats.legendAddedYear',
};

function labelEveryFor(unit: PeriodUnit): { wide: number; compact: number } {
  return { wide: 1, compact: unit === 'quarter' ? 3 : 1 };
}

/** The last column always has its value on top, the marked ones if there is room (R15). */
function valueModeFor(isLast: boolean, marked: boolean): ValueLabelMode {
  if (isLast) return 'always';
  return marked ? 'if-room' : 'none';
}

function Legend({ unit }: { unit: PeriodUnit }) {
  const { t } = useTranslation();
  const entries = [
    { swatch: 'bg-accent-700', label: t(LEGEND_KEYS[unit]) },
    { swatch: 'bg-accent-400', label: t('stats.legendBefore') },
  ];
  return (
    <div
      data-testid="stats-progress-legend"
      className="flex flex-wrap items-center gap-x-[16px] gap-y-[6px]"
    >
      {entries.map(({ swatch, label }) => (
        <span key={swatch} className="flex items-center gap-[6px] text-[13px] text-neutral-800">
          <span aria-hidden="true" className={`size-[12px] flex-none rounded-[2px] ${swatch}`} />
          {label}
        </span>
      ))}
    </div>
  );
}

function CollectionView({ progress }: { progress: CollectionProgress }) {
  const { t, locale } = useTranslation();
  const { count, points, biggest, single, bigDay } = progress;

  function altFor(all: ProgressPoint[]): string {
    const first = all[0];
    const last = all[all.length - 1];
    return fill(t('stats.chartProgressAlt'), {
      first: formatCount(first.total, locale),
      firstPeriod: formatPeriod(t, first.period, locale),
      last: formatCount(last.total, locale),
      lastPeriod: formatPeriod(t, last.period, locale),
    });
  }

  return (
    <>
      <p data-testid="stats-progress-sentence" className={SENTENCE_CLASSNAME}>
        <StatsText
          template={t(count === 1 ? 'stats.ownCountOne' : 'stats.ownCountOther')}
          values={{ n: count }}
        />
        {biggest && (
          <>
            {' '}
            <StatsText
              template={t(BIGGEST_KEYS[biggest.period.unit])}
              values={{ period: formatPeriod(t, biggest.period, locale), n: biggest.added }}
            />
          </>
        )}
        {single && (
          <>
            {' '}
            {single.kind === 'day'
              ? fill(t('stats.allOnOneDay'), { date: formatDay(single.date, locale) })
              : fill(t('stats.allInOneMonth'), { period: formatMonthYear(single.date, locale) })}
          </>
        )}
      </p>

      {points ? (
        <>
          <Legend unit={points[0].period.unit} />
          <ColumnChart
            testId="stats-progress-chart"
            ariaLabel={altFor(points)}
            columns={points.map(
              ({ period, added, total }, index): ColumnChartColumn => ({
                key: period.key,
                label: formatPeriodTick(t, period, locale, false),
                compactLabel: formatPeriodTick(t, period, locale, true),
                total,
                added,
                valueText: formatCount(total, locale),
                valueMode: valueModeFor(
                  index === points.length - 1,
                  period.key === biggest?.period.key,
                ),
              }),
            )}
            axis={niceAxis(points[points.length - 1].total)}
            formatTick={(value) => formatCount(value, locale)}
            tone="two-tone"
            size="wide"
            labelEvery={labelEveryFor(points[0].period.unit)}
          />
        </>
      ) : (
        <p data-testid="stats-progress-later" className={NOTE_CLASSNAME}>
          {t('stats.chartLater')}
        </p>
      )}

      <p className={NOTE_CLASSNAME}>
        {bigDay && (
          <>
            <span data-testid="stats-progress-big-day">
              <StatsText
                template={t('stats.bigDay')}
                values={{ n: bigDay.count, date: formatDay(bigDay.date, locale) }}
              />
            </span>{' '}
          </>
        )}
        <span data-testid="stats-progress-note">{t('stats.noteAll')}</span>
      </p>

      {points && (
        <TableToggle
          caption={t('stats.section.progress')}
          columns={[t('stats.colPeriod'), t('stats.colAdded'), t('stats.colTotal')]}
          rows={points.map(({ period, added, total }) => ({
            key: period.key,
            cells: [
              formatPeriod(t, period, locale),
              formatCount(added, locale),
              formatCount(total, locale),
            ],
          }))}
        />
      )}
    </>
  );
}

function SetView({ progress }: { progress: SetProgressStats }) {
  const { t, locale } = useTranslation();
  const { owned, total, percent, points, milestones } = progress;
  const name = resolveLocalizedText(progress.name, locale);

  if (owned === 0) {
    return (
      <p data-testid="stats-progress-sentence" className={SENTENCE_CLASSNAME}>
        {t('stats.setNoneOwned')}
      </p>
    );
  }

  function altFor(all: SetProgressPoint[]): string {
    const first = all[0];
    const last = all[all.length - 1];
    return fill(t('stats.chartSetAlt'), {
      first: `${first.percent}%`,
      firstPeriod: formatPeriod(t, first.period, locale),
      last: `${last.percent}%`,
      lastPeriod: formatPeriod(t, last.period, locale),
      set: name,
    });
  }

  return (
    <>
      <p data-testid="stats-progress-sentence" className={SENTENCE_CLASSNAME}>
        <StatsText
          template={t('stats.setComplete')}
          values={{ set: name, percent: <Mono>{percent}%</Mono>, n: owned, total }}
        />
      </p>

      {points && (
        <>
          <Legend unit={points[0].period.unit} />
          <ColumnChart
            testId="stats-progress-chart"
            ariaLabel={altFor(points)}
            columns={points.map(
              (point, index): ColumnChartColumn => ({
                key: point.period.key,
                label: formatPeriodTick(t, point.period, locale, false),
                compactLabel: formatPeriodTick(t, point.period, locale, true),
                // The exact share for the height, the rounded one as text.
                total: (point.total / total) * 100,
                added: (point.added / total) * 100,
                valueText: `${point.percent}%`,
                valueMode: valueModeFor(index === points.length - 1, point.milestone),
              }),
            )}
            axis={PERCENT_AXIS}
            formatTick={(value) => `${value}%`}
            tone="two-tone"
            size="wide"
            labelEvery={labelEveryFor(points[0].period.unit)}
          />
        </>
      )}

      <table
        data-testid="stats-milestones"
        aria-label={t('stats.milestonesLabel')}
        className="w-full border-separate border-spacing-0"
      >
        <tbody>
          {milestones.map((milestone) => (
            <tr
              key={milestone.percent}
              data-testid="stats-milestone"
              data-percent={milestone.percent}
            >
              <th scope="row" className={ROW_HEADER_CLASSNAME}>
                {milestone.percent}%
              </th>
              <td className={ROW_VALUE_CLASSNAME}>
                {milestone.date
                  ? formatDay(milestone.date, locale)
                  : t('stats.milestoneNotReached')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p data-testid="stats-progress-note" className={NOTE_CLASSNAME}>
        {t('stats.noteSet')}
      </p>

      {points && (
        <TableToggle
          caption={name}
          columns={[
            t('stats.colPeriod'),
            t('stats.colAdded'),
            t('stats.colTotal'),
            t('stats.colComplete'),
          ]}
          rows={points.map((point) => ({
            key: point.period.key,
            cells: [
              formatPeriod(t, point.period, locale),
              formatCount(point.added, locale),
              formatCount(point.total, locale),
              `${point.percent}%`,
            ],
          }))}
        />
      )}
    </>
  );
}

/** Progress over time, for the whole collection or one picked set. */
export function ProgressCard({
  collection,
  sets,
  selectedSetId,
  setProgress,
  onSelectSet,
}: ProgressCardProps) {
  const { t, locale } = useTranslation();

  return (
    <section data-testid="stats-progress-card" className={CARD_CLASSNAME}>
      <div className="flex min-w-0 flex-col gap-[10px] min-[900px]:flex-row min-[900px]:items-center min-[900px]:justify-between">
        <h2 className={CARD_HEADING_CLASSNAME}>{t('stats.section.progress')}</h2>
        {sets.length > 0 && (
          <select
            data-testid="stats-set-picker"
            aria-label={t('stats.pickerLabel')}
            value={selectedSetId ?? ALL}
            onChange={(event) =>
              onSelectSet(event.target.value === ALL ? null : event.target.value)
            }
            className={`${SELECT_CLASSNAME} w-full min-[900px]:w-[240px]`}
          >
            <option value={ALL}>{t('stats.pickerAll')}</option>
            {sets.map((set) => (
              <option key={set.id} value={set.id}>
                {resolveLocalizedText(set.name, locale)}
              </option>
            ))}
          </select>
        )}
      </div>
      {setProgress ? (
        <SetView key={setProgress.id} progress={setProgress} />
      ) : (
        <CollectionView progress={collection} />
      )}
    </section>
  );
}
