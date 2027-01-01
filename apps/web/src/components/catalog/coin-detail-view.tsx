'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueries } from '@tanstack/react-query';
import {
  getCoinName,
  hasOwnershipDetails,
  type CatalogCoin,
  type OwnershipItem,
  type OwnershipPatch,
  type DataReportCategory,
} from '@coin-collector/shared';
import { useCoin } from '@/lib/hooks/use-catalog';
import {
  useCollection,
  useSaveCoinDetails,
  useSetOwnership,
  type SaveCoinDetailsVariables,
  type SetOwnershipVariables,
} from '@/lib/hooks/use-collection';
import { ownershipValuesOf } from '@/lib/coin-details';
import { defaultCurrency, readLastCurrency } from '@/lib/last-currency';
import { useAddCoinsToSet, useUserSets } from '@/lib/hooks/use-user-sets';
import { getSetGaps } from '@/lib/user-sets-api';
import { getStoredToken } from '@/lib/auth-token';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import { ServerWakingNotice } from '@/components/ui/server-waking-notice';
import { isNotFoundError } from '@/lib/not-found-error';
import {
  catalogCountryHref,
  getCoinSetRows,
  getCoinSpecRows,
  type CoinChecklistLink,
  type CoinSpecKey,
} from '@/lib/coin-page';
import { Skeleton } from '@/components/ui/skeleton';
import { NotFoundContent } from '@/components/ui/not-found-content';
import type { StatusToggleState } from '@/components/ui/status-toggle';
import { CoinOwnershipPanel } from '@/components/catalog/coin-ownership-panel';
import { SignupCta } from '@/components/auth/signup-cta';
import { YourCoinCard } from '@/components/catalog/your-coin-card';
import { RemoveDetailsDialog } from '@/components/ui/remove-details-dialog';
import { AddToSetMenu, type AddToSetMenuSet } from '@/components/catalog/add-to-set-menu';
import { CoinMeltValue } from '@/components/catalog/coin-melt-value';
import { CoinPlate } from '@/components/catalog/coin-plate';
import { ReportDrawer } from '@/components/reports/report-drawer';
import { ReportIssueLink } from '@/components/reports/report-issue-link';
import { YourReportsCard } from '@/components/reports/your-reports-card';
import { useMyDataReports } from '@/lib/hooks/use-data-reports';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';
import type { MessageKey } from '@/lib/i18n/locales/en';

function fill(template: string, values: Record<string, string | number>): string {
  let text = template;
  for (const [key, value] of Object.entries(values)) {
    text = text.split(`{${key}}`).join(String(value));
  }
  return text;
}

function withId(ids: ReadonlySet<string>, id: string, present: boolean): ReadonlySet<string> {
  if (ids.has(id) === present) return ids;
  const next = new Set(ids);
  if (present) next.add(id);
  else next.delete(id);
  return next;
}

const SPEC_LABEL_KEYS: Record<CoinSpecKey, MessageKey> = {
  diameter: 'coinDetail.diameter',
  weight: 'coinDetail.weight',
  thickness: 'coinDetail.thickness',
  material: 'coinDetail.material',
  mintage: 'coinDetail.mintage',
  mintMark: 'common.mintMark',
};

const SPEC_TEST_IDS: Record<CoinSpecKey, string> = {
  diameter: 'coin-detail-diameter',
  weight: 'coin-detail-weight',
  thickness: 'coin-detail-thickness',
  material: 'coin-detail-material',
  mintage: 'coin-detail-mintage',
  mintMark: 'coin-detail-mint-mark',
};

// Main's side padding, reused (negated) so the mobile ownership bar bleeds to the screen edges.
const MAIN_PADDING = 'px-[clamp(20px,5vw,48px)]';
const BAR_BLEED = '-mx-[clamp(20px,5vw,48px)]';

const SECTION_HEADING = 'text-[13px] font-semibold uppercase tracking-[.08em] text-neutral-700';

/**
 * Client view of a catalog coin. The server page passes the coin as initialCoin (no browser
 * refetch); without it the existing browser query loads it. The stored token is read only after
 * mount, so the server HTML and the first client render match; ownership, grade and "Add to set"
 * attach once the visitor is known to be signed in.
 */
export function CoinDetailView({
  coinId,
  initialCoin,
  checklists = [],
}: {
  coinId: string;
  initialCoin?: CatalogCoin;
  checklists?: CoinChecklistLink[];
}) {
  const { t, locale } = useTranslation();

  const { data: coin, isLoading, isError, error } = useCoin(
    coinId,
    initialCoin ? { initialData: initialCoin } : undefined,
  );
  const slow = useSlowLoading(isLoading);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    setIsLoggedIn(Boolean(getStoredToken()));
  }, []);

  // Data reports: only on an approved coin; the user's own reports only when signed in.
  const reportable = coin?.status === 'approved';
  const myReports = useMyDataReports(coinId, { enabled: isLoggedIn && reportable });
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<DataReportCategory | null>(null);
  const reportTriggerRef = useRef<HTMLAnchorElement | null>(null);
  const reportWasOpenRef = useRef(false);

  function openReport(trigger: HTMLAnchorElement, category: DataReportCategory | null) {
    reportTriggerRef.current = trigger;
    setReportCategory(category);
    setReportOpen(true);
  }

  function closeReport() {
    setReportOpen(false);
  }

  // After the drawer has gone, focus goes back to the link that opened it (also in browsers
  // that don't focus a clicked link).
  useEffect(() => {
    if (reportOpen) {
      reportWasOpenRef.current = true;
      return;
    }
    if (!reportWasOpenRef.current) return;
    reportWasOpenRef.current = false;
    const trigger = reportTriggerRef.current;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  }, [reportOpen]);

  const coinName = coin ? getCoinName(coin) : null;
  const coinTitle = coinName?.title ?? '';

  // One polite live region for the page: ownership saves, details saves and set adds announce here.
  const [liveMessage, setLiveMessage] = useState('');

  // Both are authenticated endpoints: gate them on isLoggedIn so an anonymous visitor
  // doesn't fire two requests that can only 401 on this public page.
  const { data: collection, isError: collectionFailed } = useCollection({}, { enabled: isLoggedIn });
  const ownership = useSetOwnership({
    onSettled: (error: Error | null, vars: SetOwnershipVariables) => {
      if (vars.coinId !== coinId) return;
      let key: MessageKey;
      if (error) key = 'coinDetail.liveFailed';
      else key = vars.owned ? 'coinDetail.liveOwned' : 'coinDetail.liveRemoved';
      setLiveMessage(fill(t(key), { title: coinTitle }));
    },
  });
  // Not optimistic: a failed save announces nothing here, the form shows its own alert.
  const saveDetails = useSaveCoinDetails({
    onSettled: (error: Error | null, vars: SaveCoinDetailsVariables) => {
      if (vars.coinId !== coinId || error) return;
      setLiveMessage(fill(t('coinDetail.liveDetailsSaved'), { title: coinTitle }));
    },
  });
  const addToSet = useAddCoinsToSet();
  const { data: userSets } = useUserSets({ enabled: isLoggedIn });

  const setsToCheck = isLoggedIn ? (userSets ?? []) : [];
  const gapQueries = useQueries({
    queries: setsToCheck.map((set) => ({
      queryKey: ['user-sets', set.id, 'gaps'],
      queryFn: () => getSetGaps(set.id),
      enabled: isLoggedIn,
    })),
  });

  // The value the last toggle asked for, so Try again re-issues that same change after the rollback.
  const lastTargetRef = useRef<boolean | null>(null);
  const [addingSetIds, setAddingSetIds] = useState<ReadonlySet<string>>(() => new Set());
  const [addedSetIds, setAddedSetIds] = useState<ReadonlySet<string>>(() => new Set());

  const currentCoinId = coinId;

  const ownedItem = collection?.find((item) => item.coinId === currentCoinId);
  const owned = ownedItem !== undefined;
  const pending = ownership.isPending;

  // Removing is optimistic, so the item leaves the cache at once. The card (and an open form)
  // stays, disabled, on the last owned item until the removal settles; it goes on success.
  // Updated during render (idempotent), so the pending render already sees the last item.
  const lastOwnedRef = useRef<OwnershipItem | null>(null);
  if (ownedItem !== undefined) lastOwnedRef.current = ownedItem;
  else if (!pending) lastOwnedRef.current = null;
  const lastOwnedItem = lastOwnedRef.current;
  const cardItem = ownedItem ?? (pending && lastOwnedItem?.coinId === currentCoinId ? lastOwnedItem : undefined);
  const cardValues = cardItem ? ownershipValuesOf(cardItem) : null;
  const showCard = isLoggedIn && Boolean(coin) && !collectionFailed && cardItem !== undefined;

  // A removal request asks first when the coin has details (R24).
  const [confirmRemove, setConfirmRemove] = useState(false);
  const failed = ownership.failedCoinIds.has(currentCoinId);
  const ownershipState: StatusToggleState = pending ? 'pending' : failed ? 'failed' : 'idle';
  const plateOwned = isLoggedIn && owned;

  function requestOwnership(target: boolean) {
    lastTargetRef.current = target;
    if (!target && cardValues !== null && hasOwnershipDetails(cardValues)) {
      setConfirmRemove(true);
      return;
    }
    ownership.mutate({ coinId: currentCoinId, owned: target });
  }

  function handleToggle() {
    requestOwnership(!owned);
  }

  function handleRetry() {
    requestOwnership(lastTargetRef.current ?? !owned);
  }

  function handleConfirmRemove() {
    setConfirmRemove(false);
    ownership.mutate({ coinId: currentCoinId, owned: false });
  }

  function handleSaveDetails(patch: OwnershipPatch) {
    return saveDetails.mutateAsync({ coinId: currentCoinId, patch });
  }

  const setRows = getCoinSetRows(
    setsToCheck.map((set) => ({ id: set.id, name: resolveLocalizedText(set.name, locale) })),
    gapQueries.map((query) => query.data),
    currentCoinId,
  );
  const containingRows = setRows.filter((row) => row.containsCoin);
  const menuSets: AddToSetMenuSet[] = setRows.map((row) => {
    let status: AddToSetMenuSet['status'];
    if (row.containsCoin || addedSetIds.has(row.id)) status = 'added';
    else if (addingSetIds.has(row.id)) status = 'adding';
    else if (!row.loaded) status = 'loading';
    else status = 'available';
    return { id: row.id, name: row.name, status };
  });

  function handleAdd(setId: string) {
    const setName = setRows.find((row) => row.id === setId)?.name ?? '';
    setAddingSetIds((ids) => withId(ids, setId, true));
    addToSet
      .mutateAsync({ setId, coinIds: [currentCoinId] })
      .then(() => {
        setAddedSetIds((ids) => withId(ids, setId, true));
        setLiveMessage(fill(t('coinDetail.liveAddedToSet'), { title: coinTitle, set: setName }));
      })
      .catch(() => {
        setLiveMessage(fill(t('coinDetail.liveAddFailed'), { title: coinTitle, set: setName }));
      })
      .finally(() => {
        setAddingSetIds((ids) => withId(ids, setId, false));
      });
  }

  const addToSetMenu = <AddToSetMenu coinTitle={coinTitle} sets={menuSets} onAdd={handleAdd} />;
  const showBar = isLoggedIn && Boolean(coin);
  const specRows = coin ? getCoinSpecRows(coin, locale) : [];

  return (
    <main
      data-testid="coin-detail-page"
      className={`mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-6 ${MAIN_PADDING} py-6${showBar ? ' max-[899px]:pb-0' : ''}`}
    >
      <nav
        aria-label={t('coinDetail.breadcrumbLabel')}
        data-testid="coin-detail-breadcrumb"
        className="flex flex-wrap gap-1.5 text-[13px] text-neutral-700"
      >
        <Link
          href="/catalog"
          data-testid="coin-detail-breadcrumb-catalog"
          className="underline-offset-2 hover:text-accent-700 hover:underline"
        >
          {t('catalog.title')}
        </Link>
        {coin && (
          <>
            <span aria-hidden="true">/</span>
            <Link
              href={catalogCountryHref(coin.country)}
              data-testid="coin-detail-breadcrumb-country"
              className="underline-offset-2 hover:text-accent-700 hover:underline"
            >
              {resolveLocalizedText(coin.country, locale)}
            </Link>
          </>
        )}
        {coinName && coinName.eyebrow !== '' && (
          <>
            <span aria-hidden="true">/</span>
            <span data-testid="coin-detail-breadcrumb-series" className="text-neutral-800 [overflow-wrap:anywhere]">
              {coinName.eyebrow}
            </span>
          </>
        )}
      </nav>

      {isLoading && (
        <div
          data-testid="coin-detail-loading"
          className="grid grid-cols-1 items-start gap-10 min-[900px]:grid-cols-[minmax(280px,600px)_minmax(0,1fr)]"
        >
          <Skeleton className="aspect-[5/4] w-full" />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-12 w-3/4" />
            <Skeleton className="h-5 w-56" />
          </div>
          <ServerWakingNotice show={slow} className="min-[900px]:col-span-2" />
        </div>
      )}

      {isError && isNotFoundError(error) && <NotFoundContent variant="coin" />}

      {isError && !isNotFoundError(error) && (
        <p data-testid="coin-detail-error" className="text-sm text-[color:var(--color-accent-800)]">
          {t('coinDetail.errorLoading')}
        </p>
      )}

      {coin && (
        // One DOM order on both widths (photo, heading and ownership, card, the rest), placed by
        // the grid only. Desktop rows auto/auto/1fr: the card starts 24px under the photo even
        // when the right column is taller. Under 900px: one column, 40px under the photo.
        <div className="grid grid-cols-1 items-start gap-x-10 gap-y-6 min-[900px]:grid-cols-[minmax(280px,600px)_minmax(0,1fr)] min-[900px]:grid-rows-[auto_auto_1fr] min-[900px]:gap-y-[24px]">
          <div className="min-w-0 min-[900px]:col-start-1 min-[900px]:row-span-2 min-[900px]:row-start-1">
            <CoinPlate
              coin={coin}
              owned={plateOwned}
              photoReportLink={
                reportable ? (
                  <ReportIssueLink
                    variant="photo"
                    signedIn={isLoggedIn}
                    onOpen={(trigger) => openReport(trigger, 'photo')}
                  />
                ) : undefined
              }
            />
          </div>

          <div className="flex min-w-0 flex-col gap-6 max-[899px]:mt-[12.4px] min-[900px]:col-start-2 min-[900px]:row-start-1">
            <div className="flex flex-col gap-2">
              {coinName && coinName.eyebrow !== '' && (
                <p data-testid="coin-detail-eyebrow" className="text-[13px] font-medium text-neutral-700">
                  {coinName.eyebrow}
                </p>
              )}
              <h1
                data-testid="coin-detail-label"
                className="font-[family-name:var(--font-heading)] text-[36px] font-semibold leading-[1.05] text-text [overflow-wrap:anywhere] min-[900px]:text-[48px]"
              >
                {coinName?.title}
              </h1>
              <p data-testid="coin-detail-subtitle" className="text-base text-neutral-800">
                {coinName?.subtitle}
              </p>
              {coin.collectorOnly === true && (
                <p data-testid="coin-detail-collector-only" className="text-sm text-neutral-700">
                  {t('coinDetail.collectorOnly')}
                </p>
              )}
              {coin.status !== 'approved' && (
                <span
                  data-testid="coin-detail-pending-badge"
                  className="w-fit rounded-[2px] bg-[color:var(--color-accent-100)] px-2 py-1 text-xs font-medium text-[color:var(--color-accent-800)]"
                >
                  {t('coinDetail.pendingBadge')}
                </span>
              )}
            </div>

            {isLoggedIn ? (
              <CoinOwnershipPanel
                layout="panel"
                coinTitle={coinTitle}
                owned={owned}
                state={ownershipState}
                onToggle={handleToggle}
                onRetry={handleRetry}
                disabled={saveDetails.isPending}
                collectorOnly={coin.collectorOnly === true}
              />
            ) : (
              <div data-testid="coin-detail-login-prompt">
                <SignupCta
                  page="coin"
                  testIdPrefix="coin-detail"
                  label={t('coinDetail.signupCta')}
                  returnTo={`/catalog/${coin.id}`}
                />
              </div>
            )}
          </div>

          {showCard && cardItem && cardValues && (
            <div className="min-w-0 min-[900px]:col-start-1 min-[900px]:row-start-3">
              <YourCoinCard
                coinTitle={coinTitle}
                values={cardValues}
                ownedAt={cardItem.ownedAt}
                fallbackCurrency={defaultCurrency(collection, readLastCurrency())}
                saving={saveDetails.isPending}
                disabled={pending}
                onSave={handleSaveDetails}
              />
            </div>
          )}

          <div className="flex min-w-0 flex-col gap-6 min-[900px]:col-start-2 min-[900px]:row-span-2 min-[900px]:row-start-2">

            {isLoggedIn &&
              (containingRows.length > 0 ? (
                <section
                  data-testid="coin-detail-sets"
                  aria-labelledby="coin-detail-sets-heading"
                  className="flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 id="coin-detail-sets-heading" className={SECTION_HEADING}>
                      {t('coinDetail.inYourSets')}
                    </h2>
                    {addToSetMenu}
                  </div>
                  <ul
                    data-testid="coin-detail-sets-list"
                    className="flex flex-col divide-y divide-neutral-200 rounded-[var(--radius-lg)] border border-neutral-300 bg-card"
                  >
                    {containingRows.map((row) => {
                      const progressText = fill(t('coinDetail.setProgress'), {
                        owned: row.ownedCount,
                        total: row.totalCount,
                        pct: row.percent,
                      });
                      return (
                        <li
                          key={row.id}
                          data-testid="coin-detail-set-item"
                          className="grid grid-cols-1 items-center gap-2 px-4 py-3 min-[900px]:grid-cols-[minmax(0,1fr)_180px] min-[900px]:gap-4"
                        >
                          <Link
                            href={`/sets/${row.id}`}
                            data-testid="coin-detail-set-link"
                            className="min-w-0 text-[15px] font-medium text-text [overflow-wrap:anywhere] hover:text-accent-700 hover:underline"
                          >
                            {row.name}
                          </Link>
                          {row.noCounted ? (
                            <p data-testid="coin-detail-set-no-counted" className="text-xs text-neutral-700">
                              {t('setProgress.noCounted')}
                            </p>
                          ) : (
                            <div className="flex flex-col gap-1">
                              <div
                                role="progressbar"
                                aria-valuenow={row.percent}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-label={`${row.name}: ${progressText}`}
                                data-testid="coin-detail-set-progress"
                                className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-300"
                              >
                                <div
                                  className="h-full rounded-full bg-accent motion-safe:transition-[width]"
                                  style={{ width: `${row.percent}%` }}
                                />
                              </div>
                              <span
                                data-testid="coin-detail-set-progress-label"
                                className="font-mono text-xs tabular-nums text-neutral-700"
                              >
                                {progressText}
                              </span>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : (
                addToSetMenu
              ))}

            {coin.melt !== undefined && <CoinMeltValue coinId={coin.id} melt={coin.melt} />}

            <section aria-labelledby="coin-detail-specs-heading" className="flex flex-col gap-3">
              <h2 id="coin-detail-specs-heading" className={SECTION_HEADING}>
                {t('coinDetail.specifications')}
              </h2>
              <table data-testid="coin-detail-specs" className="w-full border-collapse text-sm">
                <tbody>
                  {specRows.map((row) => (
                    <tr key={row.key} className="border-b border-[var(--color-divider)] first:border-t">
                      <th scope="row" className="py-2.5 pr-4 text-left font-normal text-neutral-700">
                        {t(SPEC_LABEL_KEYS[row.key])}
                      </th>
                      {row.value === null ? (
                        <td data-testid={SPEC_TEST_IDS[row.key]} className="italic text-neutral-700 py-2.5 text-right">
                          {t('coinDetail.notRecorded')}
                        </td>
                      ) : (
                        <td
                          data-testid={SPEC_TEST_IDS[row.key]}
                          className="font-mono tabular-nums py-2.5 text-right text-text [overflow-wrap:anywhere]"
                        >
                          {row.value}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p data-testid="coin-detail-specs-attribution" className="text-xs text-neutral-700">
                {t('footer.attributionPrefix')}{' '}
                <a
                  href="https://en.wikipedia.org/wiki/Wikipedia:Reusing_Wikipedia_content"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-accent-700"
                >
                  {t('footer.wikipediaLinkText')}
                </a>
                {t('footer.attributionSuffix')}
              </p>
              {reportable && (
                <div>
                  <ReportIssueLink
                    variant="specs"
                    signedIn={isLoggedIn}
                    onOpen={(trigger) => openReport(trigger, null)}
                  />
                </div>
              )}
            </section>

            {isLoggedIn && reportable && myReports.data && <YourReportsCard reports={myReports.data} />}

            {checklists.length > 0 && (
              <section
                data-testid="coin-detail-checklists"
                aria-labelledby="coin-detail-checklists-heading"
                className="flex flex-col gap-3"
              >
                <h2 id="coin-detail-checklists-heading" className={SECTION_HEADING}>
                  {t('coinDetail.inChecklists')}
                </h2>
                <ul
                  data-testid="coin-detail-checklists-list"
                  className="flex flex-col divide-y divide-neutral-200 rounded-[var(--radius-lg)] border border-neutral-300 bg-card"
                >
                  {checklists.map((checklist) => (
                    <li key={checklist.id} data-testid="coin-detail-checklist-item" className="px-4 py-3">
                      <Link
                        href={`/sets/canonical/${checklist.id}`}
                        data-testid="coin-detail-checklist-link"
                        className="text-[15px] font-medium text-text [overflow-wrap:anywhere] hover:text-accent-700 hover:underline"
                      >
                        {checklist.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}

      <p data-testid="coin-detail-live" role="status" aria-live="polite" className="sr-only">
        {liveMessage}
      </p>

      {showBar && (
        <CoinOwnershipPanel
          layout="bar"
          coinTitle={coinTitle}
          owned={owned}
          state={ownershipState}
          onToggle={handleToggle}
          onRetry={handleRetry}
          disabled={saveDetails.isPending}
          collectorOnly={coin?.collectorOnly === true}
          className={BAR_BLEED}
        />
      )}

      {isLoggedIn && reportable && coin && (
        <ReportDrawer
          open={reportOpen}
          coin={coin}
          initialCategory={reportCategory}
          reports={myReports.data}
          reportsLoading={myReports.isLoading}
          reportsFailed={myReports.isError}
          onClose={closeReport}
        />
      )}

      <RemoveDetailsDialog
        request={confirmRemove ? { kind: 'one', title: coinTitle } : null}
        onConfirm={handleConfirmRemove}
        onCancel={() => setConfirmRemove(false)}
      />
    </main>
  );
}
