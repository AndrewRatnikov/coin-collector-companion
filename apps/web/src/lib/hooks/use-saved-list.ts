import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WantListResponse } from '@coin-collector/shared';
import { ApiError } from '@/lib/api-client';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import { useOnlineStatus } from '@/lib/hooks/use-online-status';
import { useOwnedMarks } from '@/lib/hooks/use-pending-owned';
import { useSetGaps, useWantList } from '@/lib/hooks/use-user-sets';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { applyMarksToSetList, applyMarksToWantList, hiddenCoinIds } from '@/lib/marked-lists';
import { forgetSavedSet, keepShells, saveShell, shellVariant } from '@/lib/pwa/service-worker';
import { currentAccountId } from '@/lib/quick-add-recent-sets';
import { requestFailure, type RequestFailure } from '@/lib/request-failure';
import { requestedAtOf } from '@/lib/requested-at';
import {
  WANT_LIST_PATH,
  markListOpened,
  readSetList,
  readWantList,
  saveSetList,
  saveWantList,
  savedListPaths,
  setListPath,
  type SaveResult,
  type SavedCopy,
  type SetListData,
} from '@/lib/saved-lists';
import { useThemePreference } from '@/lib/theme/theme-context';

/** A request running longer than this counts as "the server didn't answer". */
export const SLOW_REQUEST_MS = 5000;
export const RETRY_INTERVAL_MS = 30000;

export interface SavedNotice {
  /** The device has no connection; otherwise the server didn't answer. */
  offline: boolean;
  savedAt: number;
}

export type ListView<T> = { retry: () => void } & (
  | { status: 'loading' | 'error' | 'not-saved'; data: undefined; notice: null }
  | { status: 'ready'; data: T; notice: SavedNotice | null }
);

/** The parts of a query result used here. Page tests mock the hooks with only the first three. */
interface ListQuery {
  data: unknown;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  isFetching?: boolean;
  isFetchedAfterMount?: boolean;
  dataUpdatedAt?: number;
  refetch?: (options?: { cancelRefetch?: boolean }) => unknown;
}

interface ListSource<T> {
  /** null for the combined list. */
  setId: string | null;
  path: string;
  queries: ListQuery[];
  /** The loaded list, once every request has data. Must keep its identity between renders. */
  live: T | undefined;
  /** When the request for `live` started; 0 when unknown. */
  requestedAt: number;
  read: () => SavedCopy<T> | null;
  save: (data: T, savedAt: number, requestedAt: number) => SaveResult;
  /** Takes the coins marked on this device out of a list. Must keep its identity. */
  applyMarks: (data: T, hidden: ReadonlySet<string>) => T;
}

/** The failure to act on when several requests failed: a real API error first. */
function worstFailure(queries: ListQuery[]): RequestFailure | null {
  const failures = queries.filter((q) => q.isError).map((q) => requestFailure(q.error));
  if (failures.includes('client')) return 'client';
  if (failures.includes('no-response')) return 'no-response';
  return failures.length > 0 ? 'server' : null;
}

/**
 * Decides what a want-list page shows: fresh data, the copy saved on this device, or a message.
 * Also saves each successful load, and keeps trying while the server can't be reached. Coins marked
 * on this device are taken out of what is shown, never out of what is saved.
 */
function useListView<T>({
  setId,
  path,
  queries,
  live,
  requestedAt,
  read,
  save,
  applyMarks,
}: ListSource<T>): ListView<T> {
  const online = useOnlineStatus();
  const { locale } = useTranslation();
  const { preference } = useThemePreference();
  const [accountAtMount] = useState(currentAccountId);

  // React Query forgets the error when it retries a request with no data. Keep the last failure
  // until everything has loaded, so the message stays on screen during a retry.
  const [lastFailure, setLastFailure] = useState<RequestFailure | null>(null);
  const failure = worstFailure(queries) ?? (live === undefined ? lastFailure : null);
  if (failure !== lastFailure) setLastFailure(failure);

  const fetching = queries.some((q) => q.isFetching ?? q.isLoading);
  const slow = useSlowLoading(fetching, SLOW_REQUEST_MS);
  const unreachable = failure === 'no-response' || failure === 'server';
  const stale = !online || unreachable || slow;

  const needsSaved = live === undefined && stale && failure !== 'client';
  const readRef = useRef(read);
  readRef.current = read;
  // Reading parses the whole list, so do it once each time the copy is needed.
  const saved = useMemo(
    () => (needsSaved ? readRef.current() : null),
    // `path` is what `read` depends on.
    [needsSaved, path],
  );

  const marks = useOwnedMarks();
  const listed = live ?? saved?.data;
  const listedAt = live !== undefined ? requestedAt : (saved?.requestedAt ?? 0);
  const shown = useMemo(
    () => (listed === undefined ? undefined : applyMarks(listed, hiddenCoinIds(marks, listedAt))),
    [listed, listedAt, marks, applyMarks],
  );

  const updatedAt = Math.min(...queries.map((q) => q.dataUpdatedAt ?? 0));

  const refetchAll = useRef(() => {});
  refetchAll.current = () => {
    // Never cancel a running request: a slow server may be about to answer.
    for (const query of queries) void query.refetch?.({ cancelRefetch: false });
  };
  const retry = useCallback(() => refetchAll.current(), []);

  // Save each fresh load, then ask the worker to store the page itself.
  const canSave =
    live !== undefined &&
    failure === null &&
    !fetching &&
    queries.every((q) => q.isFetchedAfterMount === true);
  const savedVersion = useRef<number | null>(null);
  useEffect(() => {
    if (!canSave || live === undefined || savedVersion.current === updatedAt) return;
    savedVersion.current = updatedAt;
    // The answer belongs to the account that asked for it.
    if (accountAtMount === null || currentAccountId() !== accountAtMount) return;
    const result = save(live, updatedAt, requestedAt);
    if (result.evicted.length > 0) void keepShells(savedListPaths());
    if (result.saved) void saveShell(path, shellVariant(locale, preference));
  }, [canSave, live, updatedAt, requestedAt, accountAtMount, save, path, locale, preference]);

  // Opening a list, also a saved copy, keeps it among the most recently opened ones.
  const ready = failure !== 'client' && (live !== undefined || saved !== null);
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    markListOpened(setId);
  }, [ready, setId]);

  useEffect(() => {
    if (!unreachable) return undefined;
    const retryIfVisible = () => {
      if (document.visibilityState === 'visible') retry();
    };
    const timer = setInterval(retryIfVisible, RETRY_INTERVAL_MS);
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retryIfVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retryIfVisible);
    };
  }, [unreachable, retry]);

  const notFound = queries.some(
    (q) => q.isError && q.error instanceof ApiError && q.error.status === 404,
  );
  useEffect(() => {
    if (notFound && setId !== null) forgetSavedSet(setId);
  }, [notFound, setId]);

  const without = (status: 'loading' | 'error' | 'not-saved'): ListView<T> => ({
    status,
    data: undefined,
    notice: null,
    retry,
  });

  if (failure === 'client') return without('error');
  if (live !== undefined && shown !== undefined) {
    const notice = stale ? { offline: !online, savedAt: updatedAt } : null;
    return { status: 'ready', data: shown, notice, retry };
  }
  if (saved && shown !== undefined) {
    const notice = { offline: !online, savedAt: saved.savedAt };
    return { status: 'ready', data: shown, notice, retry };
  }
  if (!online || failure === 'no-response') return without('not-saved');
  if (failure === 'server') return without('error');
  return without('loading');
}

export function useWantListView(): ListView<WantListResponse> {
  const query = useWantList();
  return useListView({
    setId: null,
    path: WANT_LIST_PATH,
    queries: [query],
    live: query.data,
    requestedAt: requestedAtOf(query.data),
    read: readWantList,
    save: saveWantList,
    applyMarks: applyMarksToWantList,
  });
}

export function useSetListView(setId: string): ListView<SetListData> {
  const setQuery = usePublicSet(setId, { offlineReady: true });
  const gapsQuery = useSetGaps(setId, { offlineReady: true });
  const name = setQuery.data?.name;
  const gaps = gapsQuery.data;
  const live = useMemo(
    () => (name !== undefined && gaps ? { name, gaps } : undefined),
    [name, gaps],
  );
  const save = useCallback(
    (data: SetListData, savedAt: number, requestedAt: number) =>
      saveSetList(setId, data, savedAt, requestedAt),
    [setId],
  );
  return useListView({
    setId,
    path: setListPath(setId),
    queries: [setQuery, gapsQuery],
    live,
    // The marks only concern the gaps; the other request brings the set's name.
    requestedAt: requestedAtOf(gaps),
    read: () => readSetList(setId),
    save,
    applyMarks: applyMarksToSetList,
  });
}
