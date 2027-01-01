import type { CanonicalSetSummary } from '@coin-collector/shared';
import { signupHref, startSetPath } from '@/lib/auth-flow';
import type { MessageKey } from '@/lib/i18n/locales/en';

export interface CoverageCounts {
  coins: number;
  keyDates: number;
  circulation: number;
  commemoratives: number;
}

/** Shown while the canonical sets are loading, failed, or a template is missing. */
export const COVERAGE_FALLBACKS: CoverageCounts = {
  coins: 142,
  keyDates: 7,
  circulation: 187,
  commemoratives: 31,
};

const LINCOLN_SET_NAME = 'Lincoln Wheat Cents';

const TEMPLATE_NAMES: Record<keyof CoverageCounts, string> = {
  coins: LINCOLN_SET_NAME,
  keyDates: 'Lincoln Wheat Cent Key Dates',
  circulation: 'Ukraine Circulation Coins',
  commemoratives: 'Ukrainian Circulating Commemoratives',
};

export function getCoverageCounts(
  sets: readonly Pick<CanonicalSetSummary, 'name' | 'coinCount'>[] | undefined,
): CoverageCounts {
  const countFor = (field: keyof CoverageCounts): number =>
    sets?.find((set) => set.name === TEMPLATE_NAMES[field])?.coinCount ?? COVERAGE_FALLBACKS[field];
  return {
    coins: countFor('coins'),
    keyDates: countFor('keyDates'),
    circulation: countFor('circulation'),
    commemoratives: countFor('commemoratives'),
  };
}

/** The Lincoln Wheat Cents checklist's id (exact name), or null when the sets are unknown or lack it. */
export function getLincolnChecklistId(sets: readonly Pick<CanonicalSetSummary, 'id' | 'name'>[] | undefined): string | null {
  return sets?.find((set) => set.name === LINCOLN_SET_NAME)?.id ?? null;
}

/** The Lincoln Wheat Cents checklist when it's known, else the checklist list. */
export function getFullChecklistHref(sets: readonly Pick<CanonicalSetSummary, 'id' | 'name'>[] | undefined): string {
  const id = getLincolnChecklistId(sets);
  return id ? `/sets/canonical/${id}` : '/sets/canonical';
}

/** The sample's sign-up link: sign up, then start the Lincoln Wheat Cents checklist when it's known. */
export function getSampleSignupHref(sets: readonly Pick<CanonicalSetSummary, 'id' | 'name'>[] | undefined): string {
  const id = getLincolnChecklistId(sets);
  return id ? signupHref(startSetPath('canonical', id)) : '/signup';
}

export type UsCoverageId = 'lincoln' | 'jefferson' | 'roosevelt' | 'quarters' | 'morganPeace' | 'modernDollars';

export interface UsCoverageEntry {
  id: UsCoverageId;
  labelKey: MessageKey;
  count: number;
  href: string;
}

/**
 * The front page's United States card: each series' full-run checklists (never the key-date or
 * silver subsets, so no coin counts twice), with a fallback count taken from the template files.
 */
export const US_COVERAGE: ReadonlyArray<{
  id: UsCoverageId;
  labelKey: MessageKey;
  checklists: readonly string[];
  fallback: number;
  linkToChecklist: boolean;
}> = [
  {
    id: 'lincoln',
    labelKey: 'landing.coverageUsLincoln',
    checklists: ['Lincoln Cents 1909-2025'],
    fallback: 288,
    linkToChecklist: true,
  },
  {
    id: 'jefferson',
    labelKey: 'landing.coverageUsJefferson',
    checklists: ['Jefferson Nickels 1938-2025'],
    fallback: 194,
    linkToChecklist: true,
  },
  {
    id: 'roosevelt',
    labelKey: 'landing.coverageUsRoosevelt',
    checklists: ['Roosevelt Dimes 1946-2025'],
    fallback: 168,
    linkToChecklist: true,
  },
  {
    id: 'quarters',
    labelKey: 'landing.coverageUsQuarters',
    checklists: ['Washington Quarters 1932-1998', '50 State Quarters'],
    fallback: 246,
    linkToChecklist: false,
  },
  {
    id: 'morganPeace',
    labelKey: 'landing.coverageUsMorganPeace',
    checklists: ['Morgan Dollars 1878-1921', 'Peace Dollars 1921-1935'],
    fallback: 119,
    linkToChecklist: false,
  },
  {
    id: 'modernDollars',
    labelKey: 'landing.coverageUsModernDollars',
    checklists: [
      'Eisenhower Dollars',
      'Susan B. Anthony Dollars',
      'Sacagawea and Native American Dollars',
      'Presidential Dollars 2007-2020',
      'American Innovation Dollars',
    ],
    fallback: 227,
    linkToChecklist: false,
  },
];

const CHECKLISTS_HREF = '/sets/canonical';

/**
 * Each US entry's coin count and link. An entry falls back to its template count and the
 * checklist list when the sets are unknown or any of its checklists is missing (exact names).
 */
export function getUsCoverage(
  sets: readonly Pick<CanonicalSetSummary, 'id' | 'name' | 'coinCount'>[] | undefined,
): UsCoverageEntry[] {
  return US_COVERAGE.map(({ id, labelKey, checklists, fallback, linkToChecklist }) => {
    const found = checklists.map((name) => sets?.find((set) => set.name === name));
    if (found.some((set) => set === undefined)) {
      return { id, labelKey, count: fallback, href: CHECKLISTS_HREF };
    }
    const matched = found as Pick<CanonicalSetSummary, 'id' | 'name' | 'coinCount'>[];
    const count = matched.reduce((sum, set) => sum + set.coinCount, 0);
    const href = linkToChecklist && matched.length === 1 ? `${CHECKLISTS_HREF}/${matched[0].id}` : CHECKLISTS_HREF;
    return { id, labelKey, count, href };
  });
}
