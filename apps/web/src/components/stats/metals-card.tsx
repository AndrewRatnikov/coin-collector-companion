'use client';

import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { BarList } from './bar-list';
import { formatCount, formatWeight } from './stats-format';
import { TOP_METALS, limitRows, type CountRow, type Headline } from './stats-math';
import {
  CARD_CLASSNAME,
  CARD_HEADING_CLASSNAME,
  DIVIDED_CLASSNAME,
  NOTE_CLASSNAME,
  SENTENCE_CLASSNAME,
  StatsNumber,
  StatsText,
} from './stats-shared';

export interface MetalsCardProps {
  metals: { rows: CountRow[]; without: number };
  headline: Headline;
}

/** Coins per metal, then the total weight, each with the number of coins without that data. */
export function MetalsCard({ metals, headline }: MetalsCardProps) {
  const { t, locale } = useTranslation();
  const { rows, other } = limitRows(metals.rows, TOP_METALS, (row) => row.count);
  const top = rows.at(0);
  const { weightG, coinsWithoutWeight } = headline;

  return (
    <section data-testid="stats-metals-card" className={CARD_CLASSNAME}>
      <h2 className={CARD_HEADING_CLASSNAME}>{t('stats.metalsTitle')}</h2>
      <p data-testid="stats-metals-sentence" className={SENTENCE_CLASSNAME}>
        {top ? (
          <StatsText
            template={t(top.count === 1 ? 'stats.metalTopOne' : 'stats.metalTopOther')}
            values={{ metal: top.name, n: top.count }}
          />
        ) : (
          t('stats.metalNone')
        )}
      </p>
      {top && (
        <BarList
          testId="stats-metals-list"
          rows={rows.map(({ name, count }) => ({ key: name, label: name, count }))}
          other={
            other && {
              label: fill(t('stats.otherMetals'), { n: formatCount(other.items, locale) }),
              count: other.total,
            }
          }
        />
      )}
      {top && metals.without > 0 && (
        <p data-testid="stats-metals-without" className={NOTE_CLASSNAME}>
          <StatsText
            template={t(metals.without === 1 ? 'stats.withoutDataOne' : 'stats.withoutDataOther')}
            values={{ n: metals.without }}
          />
        </p>
      )}
      <div className={DIVIDED_CLASSNAME}>
        {weightG === null ? (
          <p data-testid="stats-weight-none" className={SENTENCE_CLASSNAME}>
            {t('stats.weightNone')}
          </p>
        ) : (
          <>
            <StatsNumber
              testId="stats-weight-total"
              value={formatWeight(weightG, locale)}
              label={t('stats.weightLabel')}
            />
            {coinsWithoutWeight > 0 && (
              <p data-testid="stats-weight-missing" className={NOTE_CLASSNAME}>
                <StatsText
                  template={t(
                    coinsWithoutWeight === 1 ? 'stats.weightMissingOne' : 'stats.weightMissingOther',
                  )}
                  values={{ n: coinsWithoutWeight }}
                />
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
