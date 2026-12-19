'use client';

import Link from 'next/link';
import { gradeShortLabel } from '@/lib/grades';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { BarList } from './bar-list';
import type { GradeStats } from './stats-math';
import {
  CARD_CLASSNAME,
  CARD_HEADING_CLASSNAME,
  LINK_CLASSNAME,
  NOTE_CLASSNAME,
  SENTENCE_CLASSNAME,
  StatsText,
} from './stats-shared';

export interface GradesCardProps {
  grades: GradeStats;
}

/** Coins per grade, Ungraded last, and how many fall below a set's minimum grade. */
export function GradesCard({ grades }: GradesCardProps) {
  const { t } = useTranslation();
  const { rows, ungraded, graded, total, top, belowMin, belowMinHasUngraded } = grades;

  return (
    <section data-testid="stats-grades-card" className={CARD_CLASSNAME}>
      <h2 className={CARD_HEADING_CLASSNAME}>{t('stats.section.grades')}</h2>
      {top === null ? (
        <>
          <p data-testid="stats-grades-sentence" className={SENTENCE_CLASSNAME}>
            {t('stats.gradesNone')}
          </p>
          <p data-testid="stats-grades-how-to" className={NOTE_CLASSNAME}>
            {t('stats.gradesHowTo')}
          </p>
        </>
      ) : (
        <>
          <p data-testid="stats-grades-sentence" className={SENTENCE_CLASSNAME}>
            <StatsText
              template={t('stats.gradesTop')}
              values={{ n: graded, total, grade: gradeShortLabel(t, top) }}
            />
          </p>
          <BarList
            testId="stats-grades-list"
            rows={[
              ...rows.map(({ grade, count }) => ({
                key: grade,
                label: gradeShortLabel(t, grade),
                count,
              })),
              { key: 'ungraded', label: t('stats.ungraded'), count: ungraded, muted: true },
            ]}
          />
        </>
      )}
      {belowMin > 0 && (
        <div className="flex min-w-0 flex-col border-t border-neutral-200 pt-[12px]">
          <p
            data-testid="stats-below-min"
            className="text-[14px] leading-[1.5] text-neutral-800"
          >
            <StatsText
              template={t(belowMin === 1 ? 'stats.belowMinOne' : 'stats.belowMinOther')}
              values={{ n: belowMin }}
            />
            {belowMinHasUngraded && ` ${t('stats.belowMinUngraded')}`}
          </p>
          <Link
            data-testid="stats-below-min-link"
            href="/want-list#want-list-heading-upgrade"
            className={`inline-flex min-h-11 items-center self-start text-[13px] ${LINK_CLASSNAME}`}
          >
            {t('stats.belowMinLink')}
          </Link>
        </div>
      )}
    </section>
  );
}
