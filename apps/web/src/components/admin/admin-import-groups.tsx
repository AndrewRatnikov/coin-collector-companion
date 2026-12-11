'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { AdminImportGroup } from '@coin-collector/shared';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ListSkeleton } from '@/components/ui/list-skeleton';
import { fill } from '@/lib/fill-template';
import { useApproveImportGroup, useImportGroups } from '@/lib/hooks/use-admin';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatImportCount } from '@/lib/import-own-coins';

const GROUPS_PAGE_SIZE = 10;
const STATUS_VISIBLE_MS = 5000;

function groupKeyOf(group: AdminImportGroup): string {
  return `${group.country}\u0000${group.denomination}`;
}

function groupLabel(group: AdminImportGroup): string {
  return `${group.country} · ${group.denomination}`;
}

const linkButtonClassName =
  'inline-flex min-h-11 items-center rounded-[var(--radius-md)] px-3 text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9';

/**
 * Pending import submissions grouped by exact country and denomination: Show narrows the list
 * below to a group, Approve all approves the whole group after a question (inline panel at
 * 768px and up, a dialog below).
 */
export function AdminImportGroups({
  shown,
  onShow,
}: {
  shown: AdminImportGroup | null;
  onShow: (group: AdminImportGroup | null) => void;
}) {
  const { t, locale } = useTranslation();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const titleId = useId();
  const questionId = useId();
  const { data, isLoading, isError } = useImportGroups(true);
  const approve = useApproveImportGroup();

  const [showAll, setShowAll] = useState(false);
  const [asking, setAsking] = useState<AdminImportGroup | null>(null);
  const [approveFailed, setApproveFailed] = useState(false);
  const [approvedCount, setApprovedCount] = useState<number | null>(null);
  const approveButtons = useRef(new Map<string, HTMLButtonElement>());
  const cancelRef = useRef<HTMLButtonElement>(null);

  const formatCount = (value: number) => formatImportCount(value, locale);

  // The inline question takes focus on its Cancel button.
  useEffect(() => {
    if (asking !== null && isDesktop) cancelRef.current?.focus();
  }, [asking, isDesktop]);

  // "Approved {n} coins." shows for five seconds.
  useEffect(() => {
    if (approvedCount === null) return;
    const timer = setTimeout(() => setApprovedCount(null), STATUS_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [approvedCount]);

  function openQuestion(group: AdminImportGroup) {
    setApproveFailed(false);
    setAsking(group);
  }

  function closeQuestion() {
    if (approve.isPending) return;
    const group = asking;
    setAsking(null);
    setApproveFailed(false);
    if (group) approveButtons.current.get(groupKeyOf(group))?.focus();
  }

  async function confirmApprove() {
    if (asking === null || approve.isPending) return;
    const group = asking;
    setApproveFailed(false);
    try {
      const response = await approve.mutateAsync({
        country: group.country,
        denomination: group.denomination,
      });
      setAsking(null);
      if (shown && groupKeyOf(shown) === groupKeyOf(group)) onShow(null);
      setApprovedCount(response.count);
    } catch {
      setApproveFailed(true);
    }
  }

  const groups = data ?? [];
  const visible = showAll ? groups : groups.slice(0, GROUPS_PAGE_SIZE);
  const hidden = groups.length - visible.length;

  const questionTitle = (group: AdminImportGroup) =>
    fill(t(group.count === 1 ? 'admin.approveGroupTitleOne' : 'admin.approveGroupTitleOther'), {
      count: formatCount(group.count),
    });
  const questionBody = (group: AdminImportGroup) =>
    fill(t('admin.approveGroupBody'), { group: groupLabel(group) });
  const confirmLabel = (group: AdminImportGroup) =>
    fill(t(group.count === 1 ? 'admin.approveGroupConfirmOne' : 'admin.approveGroupConfirmOther'), {
      count: formatCount(group.count),
    });
  const approveError = approveFailed && (
    <span
      data-testid="admin-import-group-approve-error"
      role="alert"
      className="block text-sm text-[color:var(--color-accent-800)]"
    >
      {t('common.somethingWentWrong')}
    </span>
  );

  return (
    <section
      data-testid="admin-import-groups"
      aria-labelledby={titleId}
      className="flex flex-col gap-3"
    >
      <h2
        id={titleId}
        data-testid="admin-import-groups-title"
        className="text-[20px] font-normal [font-family:var(--font-heading)]"
      >
        {t('admin.importGroupsTitle')}
        {data && (
          <span className="ml-2 font-mono text-[15px] tabular-nums text-[var(--color-neutral-600)]">
            {formatCount(data.length)}
          </span>
        )}
      </h2>
      <p className="text-sm text-[var(--color-neutral-600)]">{t('admin.importGroupsIntro')}</p>

      {approvedCount !== null && (
        <p
          data-testid="admin-import-groups-status"
          role="status"
          className="text-sm text-accent-700"
        >
          {fill(t(approvedCount === 1 ? 'admin.approvedOne' : 'admin.approvedOther'), {
            count: formatCount(approvedCount),
          })}
        </p>
      )}

      {isLoading && (
        <div data-testid="admin-import-groups-loading">
          <ListSkeleton rows={3} />
        </div>
      )}

      {isError && (
        <p
          data-testid="admin-import-groups-error"
          className="text-sm text-[color:var(--color-accent-800)]"
        >
          {t('admin.errorLoading')}
        </p>
      )}

      {data && data.length === 0 && (
        <p
          data-testid="admin-import-groups-empty"
          className="text-sm text-[var(--color-neutral-600)]"
        >
          {t('admin.importGroupsEmpty')}
        </p>
      )}

      {visible.length > 0 && (
        <div className="flex flex-col">
          <div
            aria-hidden="true"
            className="hidden grid-cols-[minmax(0,1fr)_120px_auto] gap-3 border-b border-[var(--color-divider)] px-2 py-2 text-[11px] uppercase tracking-[0.12em] text-[var(--color-neutral-600)] md:grid"
          >
            <span>{t('admin.importGroupsColumnGroup')}</span>
            <span className="text-right">{t('admin.importGroupsColumnCount')}</span>
            <span />
          </div>
          <ul className="flex flex-col">
            {visible.map((group) => {
              const key = groupKeyOf(group);
              const isShown = shown !== null && groupKeyOf(shown) === key;
              const isAsking = asking !== null && groupKeyOf(asking) === key;
              return (
                <li
                  key={key}
                  data-testid="admin-import-group"
                  className={`flex flex-col gap-2 border-b border-[var(--color-divider)] px-2 py-2 ${
                    isShown ? 'bg-accent-100' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-3 md:grid md:grid-cols-[minmax(0,1fr)_120px_auto]">
                    <span
                      data-testid="admin-import-group-label"
                      className="min-w-0 flex-1 text-sm font-medium"
                    >
                      {groupLabel(group)}
                    </span>
                    <span
                      data-testid="admin-import-group-count"
                      className="font-mono text-sm tabular-nums md:text-right"
                    >
                      {formatCount(group.count)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="admin-import-group-show"
                        aria-pressed={isShown}
                        onClick={() => onShow(isShown ? null : group)}
                        className={`${linkButtonClassName} ${
                          isShown ? 'text-accent-700' : 'text-[var(--color-accent)] hover:underline'
                        }`}
                      >
                        {t(isShown ? 'admin.showingBelow' : 'admin.showGroup')}
                      </button>
                      <button
                        type="button"
                        data-testid="admin-import-group-approve"
                        ref={(element) => {
                          if (element) approveButtons.current.set(key, element);
                          else approveButtons.current.delete(key);
                        }}
                        onClick={() => openQuestion(group)}
                        className={`${linkButtonClassName} border border-accent-700 text-accent-700 hover:bg-accent-100`}
                      >
                        {t('admin.approveAll')}
                      </button>
                    </div>
                  </div>

                  {isDesktop && isAsking && (
                    <div
                      role="group"
                      aria-labelledby={questionId}
                      data-testid="admin-import-group-panel"
                      className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-neutral-100 p-3"
                    >
                      <p id={questionId} className="text-sm">
                        <span className="font-medium">{questionTitle(group)}</span>{' '}
                        {questionBody(group)}
                      </p>
                      {approveError}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          ref={cancelRef}
                          data-testid="admin-import-group-panel-cancel"
                          disabled={approve.isPending}
                          onClick={closeQuestion}
                          className={`${linkButtonClassName} border border-neutral-300`}
                        >
                          {t('common.cancel')}
                        </button>
                        <button
                          type="button"
                          data-testid="admin-import-group-panel-confirm"
                          disabled={approve.isPending}
                          onClick={() => void confirmApprove()}
                          className={`${linkButtonClassName} bg-accent-700 text-on-accent hover:bg-accent-800`}
                        >
                          {confirmLabel(group)}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {hidden > 0 && (
            <button
              type="button"
              data-testid="admin-import-groups-show-more"
              onClick={() => setShowAll(true)}
              className="mt-2 self-start text-[13px] text-[var(--color-accent)] underline-offset-4 hover:underline"
            >
              {fill(t(hidden === 1 ? 'admin.showMoreGroupsOne' : 'admin.showMoreGroupsOther'), {
                count: formatCount(hidden),
              })}
            </button>
          )}
        </div>
      )}

      {!isDesktop && (
        <ConfirmDialog
          open={asking !== null}
          title={asking ? questionTitle(asking) : ''}
          description={
            asking ? (
              <>
                {questionBody(asking)}
                {approveError}
              </>
            ) : undefined
          }
          confirmLabel={asking ? confirmLabel(asking) : ''}
          cancelLabel={t('common.cancel')}
          onConfirm={() => void confirmApprove()}
          onCancel={closeQuestion}
          testIdPrefix="admin-approve-group-dialog"
        />
      )}
    </section>
  );
}
