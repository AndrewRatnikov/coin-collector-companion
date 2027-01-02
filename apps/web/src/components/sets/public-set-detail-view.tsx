'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { UserSetDetail } from '@coin-collector/shared';
import { getStoredToken } from '@/lib/auth-token';
import { startSetPath } from '@/lib/auth-flow';
import { SignupCta } from '@/components/auth/signup-cta';
import { ACCENT_BUTTON_CLASS } from '@/components/ui/button-styles';
import { withEverySlotCounted } from '@/lib/not-counted';
import { isNotFoundError } from '@/lib/not-found-error';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import { useOwnerProgress } from '@/lib/hooks/use-owner-progress';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import { ServerWakingNotice } from '@/components/ui/server-waking-notice';
import { useSetGaps } from '@/lib/hooks/use-user-sets';
import { OwnerProgress } from '@/components/sets/owner-progress';
import { SetProgress, SetProgressSkeleton } from '@/components/sets/set-progress';
import { SetDetailAlbum } from '@/components/sets/set-detail-album';
import { SetPrintButton, SetPrintList } from '@/components/sets/set-print';
import { Skeleton } from '@/components/ui/skeleton';
import { NotFoundContent } from '@/components/ui/not-found-content';
import { formatOwnedOfTotal } from '@/lib/album-layout';
import { ownerStatusMap } from '@/lib/set-detail-album';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';

/**
 * Client view of a public set. The server page passes the set as initialSet (no browser refetch);
 * without it the existing browser query loads it. The stored token is read only after mount, so
 * the server HTML and the first client render match.
 */
export function PublicSetDetailView({ id, initialSet }: { id: string; initialSet?: UserSetDetail }) {
  const { t, locale } = useTranslation();
  const { data: set, isLoading, isError, error } = usePublicSet(
    id,
    initialSet ? { initialData: initialSet } : undefined,
  );
  const slow = useSlowLoading(isLoading);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    setIsLoggedIn(Boolean(getStoredToken()));
  }, []);

  const gapsQuery = useSetGaps(isLoggedIn ? id : '');

  // The viewer's own ownership from GET /sets/:id/gaps. That response also carries the set
  // owner's minGrade, upgradeCount and needsUpgrade: never read them here. This page always
  // counts every coin, also for an owner whose "Circulation coins only" is on.
  const gaps =
    isLoggedIn && gapsQuery.isSuccess && gapsQuery.data ? withEverySlotCounted(gapsQuery.data) : null;

  // What the owner chose to share, loaded after mount so it is never in the server HTML. Null also
  // when the request failed: nothing else on the page depends on it.
  const progress = useOwnerProgress(id);
  const ownerProgress = progress !== null && progress.coins.length > 0 ? progress : null;
  const [ownerMissingOnly, setOwnerMissingOnly] = useState(false);

  const showProgressArea = isLoggedIn && set !== undefined && set.coins.length > 0;
  const cloneLabel =
    gaps && gaps.ownedCount > 0
      ? formatOwnedOfTotal(t('setProgress.cloneCtaWithOwned'), gaps.ownedCount, gaps.totalCount)
      : t('publicSetDetail.cloneCta');

  return (
    <main
      data-testid="public-set-detail-page"
      className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-4 px-[clamp(20px,5vw,48px)] py-10 text-[var(--color-text)]"
    >
      {/* Screen content; hidden in print (display: none, so it takes no paper), where only the
          print list below is shown. `contents` keeps the flex layout on screen. */}
      <div className="contents print:hidden">
        <Link
          href="/sets/public"
          className="w-fit text-[13px] text-[var(--color-neutral-600)] hover:text-[var(--color-accent)]"
        >
          &larr; {t('publicSets.title')}
        </Link>

        {isLoading && (
          <div data-testid="public-set-detail-loading">
            <Skeleton className="h-6 w-48" />
            <ServerWakingNotice show={slow} className="mt-3" />
          </div>
        )}

        {isError && isNotFoundError(error) && <NotFoundContent variant="set" />}

        {isError && !isNotFoundError(error) && (
          <p data-testid="public-set-detail-error" className="text-sm text-danger">
            {t('publicSetDetail.errorLoading')}
          </p>
        )}

        {set && (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,300px)] items-end gap-x-6 gap-y-3 max-[899px]:grid-cols-1">
              <h1 data-testid="public-set-detail-name" className="text-[32px] font-normal [font-family:var(--font-heading)]">
                {resolveLocalizedText(set.name, locale)}
              </h1>
              {showProgressArea && gapsQuery.isLoading && (
                <SetProgressSkeleton testId="public-set-detail-progress-loading" />
              )}
              {showProgressArea && gaps && gaps.totalCount > 0 && (
                <SetProgress
                  testIdPrefix="public-set-detail"
                  className="self-end"
                  ownedTemplate={t('setProgress.youOwnOfTotal')}
                  owned={gaps.ownedCount}
                  total={gaps.totalCount}
                  percent={gaps.completionPercent}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {isLoggedIn ? (
                <Link href={startSetPath('user', id)} data-testid="public-set-clone-cta" className={ACCENT_BUTTON_CLASS}>
                  {cloneLabel}
                </Link>
              ) : (
                <SignupCta
                  page="public_set"
                  testIdPrefix="public-set"
                  label={t('publicSetDetail.signupCta')}
                  returnTo={startSetPath('user', id)}
                />
              )}
              {set.coins.length > 0 && (
                <SetPrintButton testId="public-set-print-button" label={t('publicSetDetail.printButton')} />
              )}
            </div>

            {ownerProgress && (
              <OwnerProgress
                progress={ownerProgress}
                missingOnly={ownerMissingOnly}
                onMissingOnlyChange={setOwnerMissingOnly}
              />
            )}

            <SetDetailAlbum
              coins={set.coins}
              viewerSlots={gaps ? gaps.slots : null}
              testId="public-set-album"
              owner={
                ownerProgress && {
                  statuses: ownerStatusMap(ownerProgress),
                  missingOnly: ownerMissingOnly && ownerProgress.totalCount > 0,
                }
              }
            />
          </>
        )}
      </div>

      {set && <SetPrintList name={resolveLocalizedText(set.name, locale)} coins={set.coins} />}
    </main>
  );
}
