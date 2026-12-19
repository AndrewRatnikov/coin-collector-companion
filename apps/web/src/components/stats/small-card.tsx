'use client';

import { Fragment } from 'react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatCount } from './stats-format';
import { SMALL_COLLECTION_LIMIT, type CountRow, type SmallSummary } from './stats-math';
import {
  CARD_CLASSNAME,
  CARD_HEADING_CLASSNAME,
  Mono,
  NOTE_CLASSNAME,
  SENTENCE_CLASSNAME,
  StatsText,
} from './stats-shared';

export interface SmallCardProps {
  summary: SmallSummary;
}

/** "USA 3, Ukraine 1" */
function CountList({ rows }: { rows: CountRow[] }) {
  const { locale } = useTranslation();
  return rows.map(({ name, count }, index) => (
    <Fragment key={name}>
      {index > 0 && ', '}
      {name} <Mono>{formatCount(count, locale)}</Mono>
    </Fragment>
  ));
}

/** "Your collection so far": one line per topic while there are too few coins for charts. */
export function SmallCard({ summary }: SmallCardProps) {
  const { t } = useTranslation();
  const { countries, yearFrom, yearTo, metals, graded, total } = summary;

  return (
    <section data-testid="stats-small-card" className={CARD_CLASSNAME}>
      <h2 className={CARD_HEADING_CLASSNAME}>{t('stats.smallTitle')}</h2>
      <p data-testid="stats-small-coins" className={SENTENCE_CLASSNAME}>
        <StatsText
          template={t(total === 1 ? 'stats.ownCountOne' : 'stats.ownCountOther')}
          values={{ n: total }}
        />
      </p>
      <p data-testid="stats-small-countries" className={SENTENCE_CLASSNAME}>
        <StatsText
          template={t('stats.smallCountries')}
          values={{ list: <CountList rows={countries} /> }}
        />
      </p>
      <p data-testid="stats-small-years" className={SENTENCE_CLASSNAME}>
        {yearFrom === yearTo ? (
          <StatsText template={t('stats.smallYear')} values={{ year: String(yearFrom) }} />
        ) : (
          <StatsText
            template={t('stats.smallYears')}
            values={{ from: String(yearFrom), to: String(yearTo) }}
          />
        )}
      </p>
      {metals.length > 0 && (
        <p data-testid="stats-small-metals" className={SENTENCE_CLASSNAME}>
          <StatsText
            template={t('stats.smallMetals')}
            values={{ list: <CountList rows={metals} /> }}
          />
        </p>
      )}
      <p data-testid="stats-small-graded" className={SENTENCE_CLASSNAME}>
        <StatsText template={t('stats.smallGraded')} values={{ n: graded, total }} />
      </p>
      <p data-testid="stats-small-note" className={NOTE_CLASSNAME}>
        <StatsText template={t('stats.smallNote')} values={{ n: SMALL_COLLECTION_LIMIT }} />
      </p>
    </section>
  );
}
