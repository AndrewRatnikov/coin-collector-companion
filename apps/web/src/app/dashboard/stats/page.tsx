'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { OwnershipCurrency, OwnershipItem, SetMembership } from '@coin-collector/shared';
import { RequireAuth } from '@/components/auth/require-auth';
import { CountriesSection } from '@/components/stats/countries-section';
import { GradesCard } from '@/components/stats/grades-card';
import { MetalsCard } from '@/components/stats/metals-card';
import { ProgressCard } from '@/components/stats/progress-card';
import { RecentCard } from '@/components/stats/recent-card';
import { SectionChips } from '@/components/stats/section-chips';
import { SmallCard } from '@/components/stats/small-card';
import { SpendingCard } from '@/components/stats/spending-card';
import {
  SMALL_COLLECTION_LIMIT,
  buildStatsSectionSearch,
  countCountries,
  countDenominations,
  countMetals,
  getCollectionProgress,
  getDecades,
  getGradeStats,
  getHeadline,
  getLastCoins,
  getPickableSets,
  getRecentActivity,
  getSetProgress,
  getSmallSummary,
  getSpending,
  parseStatsSection,
  type Headline,
  type StatsSection,
} from '@/components/stats/stats-math';
import { StatsEmpty, StatsError, StatsLoading } from '@/components/stats/stats-states';
import { StatsTiles } from '@/components/stats/stats-tiles';
import { track } from '@/lib/analytics';
import { useCollection } from '@/lib/hooks/use-collection';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import { useSetMemberships } from '@/lib/hooks/use-user-sets';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';

interface StatsDataProps {
  items: OwnershipItem[];
  now: Date;
}

/** 1 to 9 coins: a summary and the recent list, no sections. */
function SmallStats({ items, now }: StatsDataProps) {
  const summary = useMemo(() => getSmallSummary(items), [items]);
  const lastCoins = useMemo(() => getLastCoins(items), [items]);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[20px] min-[900px]:grid-cols-2">
      <SmallCard summary={summary} />
      <RecentCard activity={null} coins={lastCoins} now={now} />
    </div>
  );
}

interface FullStatsProps extends StatsDataProps {
  memberships: SetMembership[];
  headline: Headline;
}

/** The section chips and the chosen section, with the page state that survives a section change. */
function FullStats({ items, memberships, headline, now }: FullStatsProps) {
  const { locale } = useTranslation();

  // RequireAuth mounts this only in the browser, so the URL is already the current one.
  const [requestedSection, setRequestedSection] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get('section'),
  );
  const [pickedSetId, setPickedSetId] = useState<string | null>(null);
  const [pickedCountry, setPickedCountry] = useState<string | null>(null);
  const [pickedCurrency, setPickedCurrency] = useState<OwnershipCurrency | null>(null);

  const { paid } = headline;
  const section = parseStatsSection(requestedSection, paid.length > 0);

  function selectSection(next: StatsSection) {
    setRequestedSection(next);
    const { pathname, search, hash } = window.location;
    window.history.replaceState(
      null,
      '',
      `${pathname}${buildStatsSectionSearch(search, next)}${hash}`,
    );
  }

  const progress = useMemo(() => getCollectionProgress(items, now), [items, now]);
  const activity = useMemo(() => getRecentActivity(items, now), [items, now]);
  const lastCoins = useMemo(() => getLastCoins(items), [items]);
  const pickableSets = useMemo(
    () =>
      getPickableSets(memberships).sort((a, b) =>
        resolveLocalizedText(a.name, locale).localeCompare(
          resolveLocalizedText(b.name, locale),
          locale,
        ),
      ),
    [memberships, locale],
  );
  const countries = useMemo(() => countCountries(items), [items]);
  const decades = useMemo(() => getDecades(items), [items]);
  const metals = useMemo(() => countMetals(items), [items]);
  const grades = useMemo(() => getGradeStats(items, memberships), [items, memberships]);

  // A picked value that is gone after a refetch falls back to the default.
  const pickedSet = pickableSets.find((set) => set.id === pickedSetId) ?? null;
  const country = countries.find(({ name }) => name === pickedCountry)?.name ?? countries[0].name;
  const currency = (paid.find((total) => total.currency === pickedCurrency) ?? paid.at(0))?.currency;

  const setProgress = useMemo(
    () => pickedSet && getSetProgress(items, pickedSet, now),
    [items, pickedSet, now],
  );
  const denominations = useMemo(() => countDenominations(items, country), [items, country]);
  const spending = useMemo(
    () => (currency ? getSpending(items, memberships, currency, now) : null),
    [items, memberships, currency, now],
  );

  return (
    <>
      <SectionChips section={section} showSpending={paid.length > 0} onChange={selectSection} />
      {section === 'progress' && (
        <div className="flex min-w-0 flex-col gap-[20px]">
          <ProgressCard
            collection={progress}
            sets={pickableSets}
            selectedSetId={pickedSet?.id ?? null}
            setProgress={setProgress}
            onSelectSet={setPickedSetId}
          />
          <RecentCard activity={activity} coins={lastCoins} now={now} />
        </div>
      )}
      {section === 'countries' && (
        <CountriesSection
          countries={countries}
          total={items.length}
          selectedCountry={country}
          denominations={denominations}
          onSelectCountry={setPickedCountry}
          decades={decades}
        />
      )}
      {section === 'metals' && <MetalsCard metals={metals} headline={headline} />}
      {section === 'grades' && <GradesCard grades={grades} />}
      {section === 'spending' && spending && (
        <SpendingCard paid={paid} spending={spending} onSelectCurrency={setPickedCurrency} />
      )}
    </>
  );
}

function LoadedStats({
  items,
  memberships,
  now,
}: StatsDataProps & { memberships: SetMembership[] }) {
  const headline = useMemo(() => getHeadline(items, now), [items, now]);
  return (
    <>
      <StatsTiles headline={headline} />
      {items.length < SMALL_COLLECTION_LIMIT ? (
        <SmallStats items={items} now={now} />
      ) : (
        <FullStats items={items} memberships={memberships} headline={headline} now={now} />
      )}
      <StatsImportLine />
    </>
  );
}

/** R33: one line under the charts pointing to the import. */
function StatsImportLine() {
  const { t } = useTranslation();
  return (
    <p data-testid="stats-import-line" className="text-sm text-neutral-600">
      {t('stats.importLine')}{' '}
      <Link
        data-testid="stats-import-link"
        href="/collection/import"
        className="text-accent-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700"
      >
        {t('stats.importLink')}
      </Link>
    </p>
  );
}

function StatsContent() {
  const { t } = useTranslation();
  const collection = useCollection();
  const memberships = useSetMemberships();
  const [now] = useState(() => new Date());

  // A failed refetch keeps the cached data on screen, so isError alone is never a failed load.
  const collectionFailed = collection.data === undefined && collection.isError;
  const membershipsFailed = memberships.data === undefined && memberships.isError;
  const failed = collectionFailed || membershipsFailed;
  const loading = !failed && (collection.data === undefined || memberships.data === undefined);
  const slow = useSlowLoading(loading);

  // Once per opening of the page, whatever its state. No numbers: they never leave the browser.
  useEffect(() => {
    track('stats_viewed', {});
  }, []);

  function retry() {
    if (collectionFailed) void collection.refetch();
    if (membershipsFailed) void memberships.refetch();
  }

  let body;
  if (failed) {
    body = <StatsError onRetry={retry} />;
  } else if (collection.data === undefined || memberships.data === undefined) {
    body = <StatsLoading slow={slow} />;
  } else if (collection.data.length === 0) {
    body = <StatsEmpty />;
  } else {
    body = <LoadedStats items={collection.data} memberships={memberships.data} now={now} />;
  }

  return (
    <main
      data-testid="stats-page"
      className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-[20px] px-[clamp(20px,5vw,48px)] py-10 text-text max-[899px]:py-6 min-[900px]:gap-[22px]"
    >
      <h1
        data-testid="stats-title"
        className="text-[30px] leading-[1.1] text-text min-[900px]:text-[40px]"
      >
        {t('stats.title')}
      </h1>
      {body}
    </main>
  );
}

export default function StatsPage() {
  return (
    <RequireAuth>
      <StatsContent />
    </RequireAuth>
  );
}
