'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { getCoinName } from '@coin-collector/shared';
import type {
  BulkSetOwnershipResponse,
  CatalogCoin,
  CoinGrade,
  GapSlot,
  OwnershipPatch,
  OwnershipValues,
  SetOwnershipResponse,
} from '@coin-collector/shared';
import { RequireAuth } from '@/components/auth/require-auth';
import { NotFoundContent } from '@/components/ui/not-found-content';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import {
  useAddCoinsToSet,
  useDeleteSet,
  usePatchSetCoins,
  useRenameSet,
  useSetGaps,
  useUpdateSetMinGrade,
  useUserSets,
} from '@/lib/hooks/use-user-sets';
import { useBulkSetOwnership, useSetOwnership, type RestoreEntry } from '@/lib/hooks/use-collection';
import { ownershipValuesOf, restorePatch } from '@/lib/coin-details';
import { RemoveDetailsDialog, type RemoveDetailsRequest } from '@/components/ui/remove-details-dialog';
import { useCoinSwap } from '@/lib/hooks/use-coin-swap';
import { downloadMissingCsv } from '@/lib/missing-list';
import { track } from '@/lib/analytics';
import type { CoinCardStatus } from '@/components/ui/coin-card';
import { UndoToastProvider, useUndoToast } from '@/components/ui/undo-toast';
import { Sheet } from '@/components/ui/sheet';
import { QuickAddDetails } from '@/components/quick-add/quick-add-details';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { currentAccountId, recordRecentSet } from '@/lib/quick-add-recent-sets';
import { AddCoinsSheet } from '@/components/sets/add-coins-sheet';
import { SelectionActionBar } from '@/components/sets/selection-action-bar';
import { SetActionsMenu } from '@/components/sets/set-actions-menu';
import { SetCirculationSwitch } from '@/components/sets/set-circulation-switch';
import { SetShareDialog } from '@/components/sets/set-share-dialog';
import { SetSourceUpdatesPanel } from '@/components/sets/set-source-updates-panel';
import { SetPageDeleteDialog } from '@/components/set-page/set-page-delete-dialog';
import {
  SetPageCompleteEmpty,
  SetPageEmpty,
  SetPageNoCounted,
  SetPageUpgradeEmpty,
} from '@/components/set-page/set-page-empty-states';
import { SetPageHeader } from '@/components/set-page/set-page-header';
import { SetPageError, SetPageLoading } from '@/components/set-page/set-page-load-states';
import { PAGE_WRAPPER_CLASSNAME, type SetFilter } from '@/components/set-page/set-page-shared';
import { SetPageLiveRegion, SetPageSelectHint } from '@/components/set-page/set-page-status';
import { SetPageToolbar } from '@/components/set-page/set-page-toolbar';
import { SetPageYearGroups } from '@/components/set-page/set-page-year-groups';
import { fill } from '@/lib/fill-template';
import { gradeShortLabel } from '@/lib/grades';
import { markSetDeleted } from '@/lib/set-deleted-notice';
import { canUseCirculationSwitch, hasNoCountedCoins, isCounted, withEverySlotCounted } from '@/lib/not-counted';
import { isNotFoundError } from '@/lib/not-found-error';
import { buildYearGroups } from '@/lib/set-page';
import { buildSetViewSearch, parseSetView, type SetView } from '@/lib/set-view';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';

function SetEditor({ id }: { id: string }) {
  const router = useRouter();
  const { t, locale } = useTranslation();
  const toast = useUndoToast();

  const setQuery = usePublicSet(id);
  const gapsQuery = useSetGaps(id);
  const { data: set, isLoading: setLoading, isError: setIsError } = setQuery;
  const { data: gaps, isLoading: gapsLoading, isError: gapsIsError } = gapsQuery;
  const { data: userSets } = useUserSets();
  const isOwner = Boolean(userSets?.some((s) => s.id === id));
  const isDesktop = useMediaQuery('(min-width: 900px)');

  // R18: the owner's set counts as recently opened in Quick add, once per set id.
  const recordedSetRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isOwner || recordedSetRef.current === id) return;
    recordedSetRef.current = id;
    recordRecentSet(currentAccountId(), id);
  }, [isOwner, id]);

  // "Add details" from the toggle toast (R32): the coin and its values, in a sheet.
  const [detailsFor, setDetailsFor] = useState<{ coin: CatalogCoin; values: OwnershipValues } | null>(null);

  // In-flight coins (single toggles and bulk changes). The ref is the source of truth (a second
  // click can land before the state re-renders); the state copy drives rendering.
  const pendingRef = useRef(new Set<string>());
  const [pendingCoinIds, setPendingCoinIds] = useState<ReadonlySet<string>>(() => new Set());
  const [failedCoinIds, setFailedCoinIds] = useState<ReadonlySet<string>>(() => new Set());
  const [liveMessage, setLiveMessage] = useState('');

  function markPending(coinIds: readonly string[], pending: boolean) {
    for (const coinId of coinIds) {
      if (pending) pendingRef.current.add(coinId);
      else pendingRef.current.delete(coinId);
    }
    setPendingCoinIds(new Set(pendingRef.current));
  }

  function markFailed(coinIds: readonly string[], failed: boolean) {
    setFailedCoinIds((current) => {
      if (coinIds.every((coinId) => current.has(coinId) === failed)) return current;
      const next = new Set(current);
      for (const coinId of coinIds) {
        if (failed) next.add(coinId);
        else next.delete(coinId);
      }
      return next;
    });
  }

  function titleFor(coinId: string): string {
    const slot = gaps?.slots.find((s) => s.coin.id === coinId);
    return slot ? getCoinName(slot.coin).title : '';
  }

  // Values whose restore failed (R26): that coin's Retry repeats the restore, not a toggle.
  const failedRestoresRef = useRef(new Map<string, OwnershipPatch>());

  // The confirm before removing coins with details (R24), with what to do on confirm.
  const [removeRequest, setRemoveRequest] = useState<{
    request: RemoveDetailsRequest;
    onConfirm: () => void;
  } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  // The last failed save of "Show my progress", and the value it tried to save.
  const [shareFailure, setShareFailure] = useState<{ setId: string; value: boolean } | null>(null);
  // Read by the select-mode Escape listener: while either dialog is open, Escape only closes it.
  const removeDialogOpenRef = useRef(false);
  useEffect(() => {
    removeDialogOpenRef.current = removeRequest !== null || shareOpen;
  }, [removeRequest, shareOpen]);

  const ownershipMutation = useSetOwnership({
    onSettled: (error, { coinId, owned, coin, restore }) => {
      markPending([coinId], false);
      const title = coin ? getCoinName(coin).title : titleFor(coinId);
      if (restore && owned) {
        if (error) failedRestoresRef.current.set(coinId, restore);
        else failedRestoresRef.current.delete(coinId);
      }
      if (error) {
        markFailed([coinId], true);
        setLiveMessage(fill(t('setPage.liveFailed'), { title }));
      } else {
        setLiveMessage(fill(t(owned ? 'setPage.liveOwned' : 'setPage.liveMissing'), { title }));
      }
    },
  });
  const bulkMutation = useBulkSetOwnership({
    onSettled: (error, { coinIds, restore }, data) => {
      markPending(coinIds, false);
      // A restore that failed leaves the coin owned but marked failed; its Retry repeats it.
      const failedRestoreIds = error ? (restore ?? []).map((entry) => entry.coinId) : (data?.failedRestoreIds ?? []);
      for (const entry of restore ?? []) {
        if (failedRestoreIds.includes(entry.coinId)) failedRestoresRef.current.set(entry.coinId, entry.patch);
        else failedRestoresRef.current.delete(entry.coinId);
      }
      if (!error && failedRestoreIds.length > 0) markFailed(failedRestoreIds, true);
      if (error) {
        markFailed(coinIds, true);
        setLiveMessage(
          coinIds.length === 1
            ? t('setPage.liveBulkFailedOne')
            : fill(t('setPage.liveBulkFailed'), { n: coinIds.length }),
        );
      }
    },
  });
  const patchCoinsMutation = usePatchSetCoins(id);
  const addCoinsToSetMutation = useAddCoinsToSet();
  const renameMutation = useRenameSet();
  const deleteMutation = useDeleteSet();
  const minGradeMutation = useUpdateSetMinGrade();
  const [minGradeFailed, setMinGradeFailed] = useState(false);
  const [circulationOnlyFailed, setCirculationOnlyFailed] = useState(false);

  const [nameValue, setNameValue] = useState('');
  const [savedName, setSavedName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const renamingRef = useRef(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const syncedSetRef = useRef<typeof set>(undefined);

  const [filter, setFilter] = useState<SetFilter>('all');
  // Reading window here is safe: SetEditor only mounts on the client (after the params
  // effect sets `id`, inside RequireAuth), and a lazy initializer avoids an Album->List flash.
  const [view, setView] = useState<SetView>(() => parseSetView(window.location.search));
  const [selectMode, setSelectMode] = useState(false);
  // A Set keeps insertion order, so the bulk request lists coins in the order they were clicked.
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Adjust the name state during render (React's "adjust state" pattern) rather than in an
  // effect, so the first render with `set` already shows the right name.
  if (set && syncedSetRef.current !== set) {
    syncedSetRef.current = set;
    setNameValue(set.name);
    setSavedName(set.name);
  }

  useEffect(() => {
    if (!renaming) return;
    nameInputRef.current?.focus();
    nameInputRef.current?.select();
  }, [renaming]);

  useEffect(() => {
    if (!selectMode) return undefined;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      // Closing the remove or Share dialog with Escape must not also end select mode (R24).
      if (removeDialogOpenRef.current) return;
      setSelectMode(false);
      setSelected(new Set());
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectMode]);

  function statusFor(coinId: string): CoinCardStatus {
    if (pendingCoinIds.has(coinId)) return 'pending';
    if (failedCoinIds.has(coinId)) return 'failed';
    return 'idle';
  }

  // R31 to R33: after a single toggle on the owner's set, a toast with Undo (and "Add details"
  // after marking). Undo after unmarking puts the removed values back.
  function showToggleToast(coin: CatalogCoin, data: SetOwnershipResponse) {
    const coinId = coin.id;
    const title = getCoinName(coin).title;
    const undo = (vars: { owned: boolean; restore?: OwnershipPatch }) => {
      if (pendingRef.current.has(coinId)) return;
      markPending([coinId], true);
      markFailed([coinId], false);
      ownershipMutation.mutate({ coinId, coin, ...vars });
    };
    if (data.owned) {
      const values = ownershipValuesOf(data);
      toast.show({
        message: fill(t('setPage.toastOwned'), { coin: title }),
        onUndo: () => undo({ owned: false }),
        secondaryAction: {
          label: t('coinDetail.detailsAdd'),
          onClick: () => setDetailsFor({ coin, values }),
        },
      });
      return;
    }
    const restore = data.removed ? restorePatch(data.removed) : null;
    toast.show({
      message: fill(t('setPage.toastUnowned'), { coin: title }),
      onUndo: () => undo(restore ? { owned: true, restore } : { owned: true }),
    });
  }

  function handleToggle(slot: GapSlot) {
    const coinId = slot.coin.id;
    if (pendingRef.current.has(coinId)) return;

    // Retry after a failed restore (or a failed re-own that carried one): repeat it, no dialog.
    const pendingRestore = failedRestoresRef.current.get(coinId);
    if (pendingRestore && failedCoinIds.has(coinId)) {
      markPending([coinId], true);
      markFailed([coinId], false);
      ownershipMutation.mutate({ coinId, owned: true, coin: slot.coin, restore: pendingRestore });
      return;
    }

    const send = () => {
      if (pendingRef.current.has(coinId)) return;
      markPending([coinId], true);
      markFailed([coinId], false);
      ownershipMutation.mutate(
        { coinId, owned: !slot.owned, coin: slot.coin },
        isOwner ? { onSuccess: (data) => showToggleToast(slot.coin, data) } : undefined,
      );
    };
    if (slot.owned && slot.hasDetails === true) {
      setRemoveRequest({ request: { kind: 'one', title: getCoinName(slot.coin).title }, onConfirm: send });
      return;
    }
    send();
  }

  function runBulk(
    coinIds: string[],
    owned: boolean,
    onSuccess?: (data: BulkSetOwnershipResponse) => void,
    restore?: RestoreEntry[],
  ) {
    if (coinIds.length === 0) return;
    markPending(coinIds, true);
    markFailed(coinIds, false);
    const variables = restore && restore.length > 0 ? { coinIds, owned, restore } : { coinIds, owned };
    bulkMutation.mutate(variables, onSuccess ? { onSuccess } : undefined);
  }

  function markAllOwned(coinIds: string[], message: string) {
    runBulk(coinIds, true, () => {
      toast.show({ message, onUndo: () => runBulk(coinIds, false) });
    });
  }

  function handleMarkYear(year: number, coinIds: string[]) {
    const message =
      coinIds.length === 1
        ? fill(t('setPage.toastMarkedYearOne'), { year })
        : fill(t('setPage.toastMarkedYear'), { n: coinIds.length, year });
    markAllOwned(coinIds, message);
  }

  function handleMarkWholeSet(coinIds: string[]) {
    const message =
      coinIds.length === 1 ? t('setPage.toastMarkedOwnedOne') : fill(t('setPage.toastMarkedOwned'), { n: coinIds.length });
    markAllOwned(coinIds, message);
  }

  function enterSelectMode() {
    setSelected(new Set());
    setSelectMode(true);
  }

  function leaveSelectMode() {
    setSelectMode(false);
    setSelected(new Set());
  }

  function toggleSelected(coinId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(coinId)) next.delete(coinId);
      else next.add(coinId);
      return next;
    });
  }

  function handleMarkSelected(owned: boolean) {
    const ids = [...selected];
    if (ids.length === 0) return;
    if (!owned) {
      // One dialog for the whole action when a selected coin that is owned now has details.
      const slotsById = new Map((gaps?.slots ?? []).map((slot) => [slot.coin.id, slot]));
      const ownedNow = ids.filter((coinId) => slotsById.get(coinId)?.owned === true);
      const withDetails = ownedNow.filter((coinId) => slotsById.get(coinId)?.hasDetails === true).length;
      if (withDetails > 0) {
        setRemoveRequest({
          request: { kind: 'many', coins: ownedNow.length, withDetails },
          onConfirm: () => markSelected(ids, false),
        });
        return;
      }
    }
    markSelected(ids, owned);
  }

  function markSelected(ids: string[], owned: boolean) {
    const ownedBefore = new Map((gaps?.slots ?? []).map((slot) => [slot.coin.id, slot.owned]));
    const changed = ids.filter((coinId) => ownedBefore.get(coinId) !== owned);
    leaveSelectMode();

    let message: string;
    if (owned) {
      message = ids.length === 1 ? t('setPage.toastMarkedOwnedOne') : fill(t('setPage.toastMarkedOwned'), { n: ids.length });
    } else {
      message =
        ids.length === 1 ? t('setPage.toastMarkedMissingOne') : fill(t('setPage.toastMarkedMissing'), { n: ids.length });
    }
    runBulk(ids, owned, (data) => {
      // Undo of Mark missing re-owns the coins, then restores the values of those that had any (R26).
      const changedIds = new Set(changed);
      const restore: RestoreEntry[] = [];
      if (!owned) {
        for (const removedValues of data?.removed ?? []) {
          if (!changedIds.has(removedValues.coinId)) continue;
          const patch = restorePatch(removedValues);
          if (patch) restore.push({ coinId: removedValues.coinId, patch });
        }
      }
      toast.show({
        message,
        onUndo: () => {
          if (changed.length > 0) runBulk(changed, !owned, undefined, restore);
        },
      });
    });
  }

  function handleViewChange(next: SetView) {
    setView(next);
    if (next !== 'album') leaveSelectMode();
    // replace, not push: switching views shouldn't add Back-button entries.
    const { pathname, search, hash } = window.location;
    window.history.replaceState(null, '', `${pathname}${buildSetViewSearch(search, next)}${hash}`);
  }

  function handleRemove(slot: GapSlot) {
    const coinId = slot.coin.id;
    const title = getCoinName(slot.coin).title;
    patchCoinsMutation.mutate(
      { remove: [coinId] },
      {
        onSuccess: () => {
          toast.show({
            message: fill(t('setPage.toastRemoved'), { title }),
            onUndo: () => patchCoinsMutation.mutate({ add: [coinId] }),
          });
        },
        onError: () => setLiveMessage(fill(t('setPage.liveRemoveFailed'), { title })),
      },
    );
  }

  function handleAddToSet(slot: GapSlot, setId: string) {
    const title = getCoinName(slot.coin).title;
    const target = userSets?.find((s) => s.id === setId);
    const setName = target ? resolveLocalizedText(target.name, locale) : '';
    addCoinsToSetMutation.mutate(
      { setId, coinIds: [slot.coin.id] },
      { onSuccess: () => setLiveMessage(fill(t('setPage.liveAddedToSet'), { title, set: setName })) },
    );
  }

  function startRename() {
    setNameValue(savedName);
    renamingRef.current = true;
    setRenaming(true);
  }

  function commitRename() {
    if (!renamingRef.current) return;
    renamingRef.current = false;
    setRenaming(false);
    if (nameValue.trim() === '') {
      setNameValue(savedName);
      return;
    }
    if (nameValue !== savedName) {
      setSavedName(nameValue);
      renameMutation.mutate({ id, name: nameValue });
    }
  }

  function cancelRename() {
    if (!renamingRef.current) return;
    renamingRef.current = false;
    setRenaming(false);
    setNameValue(savedName);
  }

  function handleDelete() {
    setDeleteConfirmOpen(false);
    deleteMutation.mutate(id, {
      onSuccess: () => {
        markSetDeleted(set?.name ?? '');
        router.push('/dashboard');
      },
    });
  }

  function retryLoad() {
    void setQuery.refetch();
    void gapsQuery.refetch();
  }

  // Upgrade states come only from the API (upgradeCount is present only when the set has a
  // minimum grade), and only the owner sees them.
  const showUpgrades = isOwner && gaps?.upgradeCount !== undefined;
  const activeFilter: SetFilter = filter === 'upgrade' && !showUpgrades ? 'all' : filter;
  const busyCoinIds = new Set<string>([...pendingCoinIds, ...failedCoinIds]);
  const groups = gaps
    ? buildYearGroups(gaps.slots, {
        missingOnly: activeFilter === 'missing',
        needsUpgradeOnly: activeFilter === 'upgrade',
        busyCoinIds,
      })
    : [];
  // The page's swap state (R9), before any early return: the coins on screen after the active
  // filter, so a coin that is filtered out starts unswapped when it comes back. View switches,
  // select mode and refetches keep it.
  const coinSwap = useCoinSwap(groups.flatMap((group) => group.slots.map((slot) => slot.coin.id)));

  // The set itself doesn't exist (404, or 400 for a malformed id): checked before the gaps
  // query's loading/error state, which must not hide it.
  if (setIsError && isNotFoundError(setQuery.error)) {
    return (
      <main data-testid="set-editor-page" className={PAGE_WRAPPER_CLASSNAME}>
        <NotFoundContent variant="set" />
      </main>
    );
  }

  if (setLoading || gapsLoading) {
    return <SetPageLoading />;
  }

  if (setIsError || gapsIsError) {
    return <SetPageError onRetry={retryLoad} />;
  }

  if (!set || !gaps) {
    return <main data-testid="set-editor-page" className={PAGE_WRAPPER_CLASSNAME} />;
  }

  // Adjust state during render: the upgrade filter can't outlive the minimum it filters by.
  if (filter === 'upgrade' && !showUpgrades) setFilter('all');
  const upgradeCount = gaps.upgradeCount ?? 0;
  // Loose `!= null`: a set read without the clone FK fields counts as having no source.
  const hasSource = set.clonedFromCanonicalId != null || set.clonedFromUserSetId != null;

  const shownMinGrade: CoinGrade | null =
    minGradeMutation.isPending && minGradeMutation.variables ? minGradeMutation.variables.minGrade : gaps.minGrade;

  function handleMinGradeChange(next: CoinGrade | null) {
    if (next === shownMinGrade) return;
    setMinGradeFailed(false);
    minGradeMutation.mutate(
      { id, minGrade: next },
      {
        onSuccess: () =>
          setLiveMessage(
            next === null
              ? t('setEditor.minGradeCleared')
              : fill(t('setEditor.minGradeSaved'), { grade: gradeShortLabel(t, next) }),
          ),
        onError: () => setMinGradeFailed(true),
      },
    );
  }

  const progressShared = gaps.shareProgress === true;
  // Once the saved value is the one that "failed", the save did land and there is nothing to report.
  const shareFailed = shareFailure !== null && shareFailure.setId === id && shareFailure.value !== progressShared;

  const isAlbum = view === 'album';
  const selecting = isAlbum && selectMode;
  const countedSlots = gaps.slots.filter(isCounted);
  const missingCount = countedSlots.filter((slot) => !slot.owned).length;
  const nothingMissing = missingCount === 0;
  // The delete dialog is about the whole set, coins that don't count included.
  const wholeSet = withEverySlotCounted(gaps);
  const wholeSetMarkable = countedSlots
    .filter((slot) => !slot.owned && !busyCoinIds.has(slot.coin.id))
    .sort((a, b) => a.position - b.position)
    .map((slot) => slot.coin.id);
  const otherSets = (userSets ?? [])
    .filter((s) => s.id !== id)
    .map((s) => ({ id: s.id, name: resolveLocalizedText(s.name, locale) }));

  let body: ReactNode;
  if (gaps.slots.length === 0) {
    body = <SetPageEmpty isOwner={isOwner} />;
  } else if (groups.length === 0 && hasNoCountedCoins(gaps)) {
    body = <SetPageNoCounted onShowAll={() => setFilter('all')} />;
  } else if (groups.length === 0 && activeFilter === 'upgrade') {
    body = <SetPageUpgradeEmpty onShowAll={() => setFilter('all')} />;
  } else if (groups.length === 0) {
    body = <SetPageCompleteEmpty onShowAll={() => setFilter('all')} />;
  } else {
    body = (
      <SetPageYearGroups
        groups={groups}
        isOwner={isOwner}
        isAlbum={isAlbum}
        selecting={selecting}
        activeFilter={activeFilter}
        selected={selected}
        statusFor={statusFor}
        onToggle={handleToggle}
        onSelect={toggleSelected}
        otherSets={otherSets}
        onRemove={handleRemove}
        onAddToSet={handleAddToSet}
        onMarkYear={handleMarkYear}
        isSwapped={coinSwap.isSwapped}
        onSwap={coinSwap.toggle}
      />
    );
  }

  return (
    <main data-testid="set-editor-page" className={PAGE_WRAPPER_CLASSNAME}>
      <SetPageHeader
        isOwner={isOwner}
        set={set}
        gaps={gaps}
        renaming={renaming}
        nameInputRef={nameInputRef}
        nameValue={nameValue}
        savedName={savedName}
        onNameChange={setNameValue}
        onCommitRename={commitRename}
        onCancelRename={cancelRename}
        showUpgrades={showUpgrades}
        upgradeCount={upgradeCount}
      >
        <SetPageToolbar
          activeFilter={activeFilter}
          onFilterChange={setFilter}
          totalCount={gaps.totalCount}
          missingCount={missingCount}
          showUpgrades={showUpgrades}
          upgradeCount={upgradeCount}
          view={view}
          onViewChange={handleViewChange}
          isOwner={isOwner}
          isAlbum={isAlbum}
          selectMode={selectMode}
          onEnterSelectMode={enterSelectMode}
          onLeaveSelectMode={leaveSelectMode}
          pickerOpen={pickerOpen}
          onOpenPicker={() => setPickerOpen(true)}
          actionsMenu={
            <SetActionsMenu
              onRename={startRename}
              onShare={() => setShareOpen(true)}
              onDelete={() => setDeleteConfirmOpen(true)}
              onDownloadMissing={() => {
                downloadMissingCsv(gaps, set.name);
                track('want_list_exported', { format: 'csv', scope: 'set' });
              }}
              printMissingHref={`/sets/${id}/missing`}
              nothingMissing={nothingMissing}
              onSelectCoins={isAlbum ? enterSelectMode : undefined}
              onMarkAllOwned={() => handleMarkWholeSet(wholeSetMarkable)}
              markAllCount={wholeSetMarkable.length}
              minGrade={shownMinGrade}
              minGradePending={minGradeMutation.isPending}
              onMinGradeChange={handleMinGradeChange}
              circulationSwitch={
                isOwner && canUseCirculationSwitch(gaps) ? (
                  <SetCirculationSwitch
                    setId={id}
                    checked={gaps.circulationOnly === true}
                    onSaving={() => setCirculationOnlyFailed(false)}
                    onSaved={(value) =>
                      setLiveMessage(t(value ? 'setEditor.circulationOnlyOn' : 'setEditor.circulationOnlyOff'))
                    }
                    onFailed={() => setCirculationOnlyFailed(true)}
                  />
                ) : undefined
              }
            />
          }
        />
      </SetPageHeader>

      {isOwner && hasSource && <SetSourceUpdatesPanel setId={id} />}

      {isOwner && minGradeFailed && (
        <p role="alert" data-testid="set-editor-min-grade-error" className="text-[13px] font-medium text-danger">
          {t('setEditor.minGradeSaveFailed')}
        </p>
      )}

      {isOwner && circulationOnlyFailed && (
        <p role="alert" data-testid="set-editor-circulation-only-error" className="text-[13px] font-medium text-danger">
          {t('setEditor.circulationOnlySaveFailed')}
        </p>
      )}

      {isOwner && shareFailed && !shareOpen && (
        <p role="alert" data-testid="set-editor-share-progress-error" className="text-[13px] font-medium text-danger">
          {t(progressShared ? 'setEditor.shareProgressFailedOn' : 'setEditor.shareProgressFailedOff')}
        </p>
      )}

      {selecting && <SetPageSelectHint />}

      {body}

      {selecting && (
        <SelectionActionBar
          count={selected.size}
          onMarkOwned={() => handleMarkSelected(true)}
          onMarkMissing={() => handleMarkSelected(false)}
          onCancel={leaveSelectMode}
        />
      )}

      <SetPageLiveRegion message={liveMessage} />

      {isOwner && pickerOpen && (
        <AddCoinsSheet
          setId={id}
          setName={resolveLocalizedText(savedName, locale)}
          slots={gaps.slots}
          onClose={() => setPickerOpen(false)}
        />
      )}

      {isOwner && shareOpen && (
        <SetShareDialog
          setId={id}
          shared={progressShared}
          failed={shareFailed}
          onClose={() => setShareOpen(false)}
          onSaving={() => setShareFailure(null)}
          onFailed={(value) => setShareFailure({ setId: id, value })}
        />
      )}

      <SetPageDeleteDialog
        open={deleteConfirmOpen}
        setName={set.name}
        ownedCount={wholeSet.ownedCount}
        totalCount={wholeSet.totalCount}
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirmOpen(false)}
      />

      <RemoveDetailsDialog
        request={removeRequest?.request ?? null}
        onConfirm={() => {
          const confirm = removeRequest?.onConfirm;
          removeDialogOpenRef.current = false;
          setRemoveRequest(null);
          confirm?.();
        }}
        onCancel={() => setRemoveRequest(null)}
      />

      {detailsFor && (
        <Sheet
          open
          onClose={() => setDetailsFor(null)}
          title={getCoinName(detailsFor.coin).title}
          side={isDesktop ? 'right' : 'bottom'}
          manageFocus
        >
          <QuickAddDetails
            coinId={detailsFor.coin.id}
            coinTitle={getCoinName(detailsFor.coin).title}
            values={detailsFor.values}
            onDone={() => setDetailsFor(null)}
          />
        </Sheet>
      )}
    </main>
  );
}

export default function SetEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    params.then((resolved) => {
      if (!cancelled) setId(resolved.id);
    });
    return () => {
      cancelled = true;
    };
  }, [params]);

  return (
    <RequireAuth>
      {id === null ? (
        <main data-testid="set-editor-page" className={PAGE_WRAPPER_CLASSNAME} />
      ) : (
        <UndoToastProvider>
          <SetEditor id={id} />
        </UndoToastProvider>
      )}
    </RequireAuth>
  );
}
