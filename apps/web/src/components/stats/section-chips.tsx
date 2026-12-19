'use client';

import { useEffect, useRef } from 'react';
import { CHIP_CLASSNAME } from '@/components/sets/add-coins-filter-chip';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import type { StatsSection } from './stats-math';

export interface SectionChipsProps {
  section: StatsSection;
  showSpending: boolean;
  onChange: (section: StatsSection) => void;
}

const CHIPS: ReadonlyArray<{ section: StatsSection; testId: string; label: MessageKey }> = [
  { section: 'progress', testId: 'stats-chip-progress', label: 'stats.section.progress' },
  { section: 'countries', testId: 'stats-chip-countries', label: 'stats.section.countries' },
  { section: 'metals', testId: 'stats-chip-metals', label: 'stats.section.metals' },
  { section: 'grades', testId: 'stats-chip-grades', label: 'stats.section.grades' },
  { section: 'spending', testId: 'stats-chip-spending', label: 'stats.section.spending' },
];

const EDGE_MARGIN = 20;

/** One chip per section. On phones the row scrolls sideways and keeps the chosen chip in view. */
export function SectionChips({ section, showSpending, onChange }: SectionChipsProps) {
  const { t } = useTranslation();
  const rowRef = useRef<HTMLDivElement>(null);

  // Moves only the row's own scrollLeft: scrollIntoView could scroll the page too.
  useEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chip) return;
    const rowRect = row.getBoundingClientRect();
    const chipRect = chip.getBoundingClientRect();
    const hiddenLeft = rowRect.left + EDGE_MARGIN - chipRect.left;
    const hiddenRight = chipRect.right - (rowRect.right - EDGE_MARGIN);
    if (hiddenLeft > 0) row.scrollLeft -= hiddenLeft;
    else if (hiddenRight > 0) row.scrollLeft += hiddenRight;
  }, [section]);

  return (
    <div
      ref={rowRef}
      role="group"
      data-testid="stats-sections"
      aria-label={t('stats.sectionLabel')}
      className="flex gap-[8px] max-[899px]:-mx-[clamp(20px,5vw,48px)] max-[899px]:-my-[6px] max-[899px]:overflow-x-auto max-[899px]:px-[clamp(20px,5vw,48px)] max-[899px]:py-[6px] max-[899px]:[scrollbar-width:none]"
    >
      {CHIPS.filter((chip) => showSpending || chip.section !== 'spending').map((chip) => (
        <button
          key={chip.section}
          type="button"
          data-testid={chip.testId}
          aria-pressed={chip.section === section}
          onClick={() => onChange(chip.section)}
          className={`${CHIP_CLASSNAME} min-h-11`}
        >
          {t(chip.label)}
        </button>
      ))}
    </div>
  );
}
