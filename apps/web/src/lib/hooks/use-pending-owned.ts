import { useMemo, useSyncExternalStore } from 'react';
import {
  marksVersion,
  readDropped,
  readMarks,
  subscribeMarks,
  type DroppedCoin,
  type OwnedMark,
} from '@/lib/pending-owned';
import { currentAccountId } from '@/lib/quick-add-recent-sets';

/** The version on the server and while hydrating, when the device's marks can't be shown yet. */
const SERVER_VERSION = -1;

function signedInAccount(): string | null {
  try {
    return currentAccountId();
  } catch {
    return null;
  }
}

/** Reads something of the signed-in account again whenever the stored marks may have changed. */
function useStored<T>(read: (accountId: string | null) => T[]): T[] {
  const version = useSyncExternalStore(subscribeMarks, marksVersion, () => SERVER_VERSION);
  const accountId = version === SERVER_VERSION ? null : signedInAccount();
  // `version` stands for the stored entries, which `read` takes from localStorage.
  return useMemo(() => read(accountId), [read, accountId, version]);
}

/** The signed-in account's waiting and sent marks, oldest first. */
export function useOwnedMarks(): OwnedMark[] {
  return useStored(readMarks);
}

/** How many marked coins the server doesn't have yet. */
export function useWaitingCount(): number {
  return useOwnedMarks().filter((mark) => mark.sentAt === null).length;
}

/** Marked coins that couldn't be saved because they no longer exist, until dismissed. */
export function useDroppedCoins(): DroppedCoin[] {
  return useStored(readDropped);
}
