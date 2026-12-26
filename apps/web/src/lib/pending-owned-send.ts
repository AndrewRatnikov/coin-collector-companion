import { track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';
import { setOwnershipBulk } from '@/lib/collection-api';
import {
  closeOpenMarks,
  confirmMarks,
  dropMark,
  sendableMarks,
  waitingMarks,
} from '@/lib/pending-owned';
import { currentAccountId } from '@/lib/quick-add-recent-sets';

/** Sends the coins marked on the want lists. The API skips coins already owned, so sending twice is safe. */

/** The Web Lock that keeps one tab sending at a time. */
export const SEND_LOCK = 'ccc-pending-owned-send';
/** The API's limit for one PATCH /collection. */
export const SEND_BATCH_SIZE = 1000;
/** Between coins sent one by one: the API allows 100 requests a minute, for the whole app. */
export const SINGLE_SEND_INTERVAL_MS = 1000;
export const SIGN_OUT_SEND_LIMIT_MS = 5000;
const BUSY_RETRY_MS = 250;

/** 'busy': another tab is sending. 'failed': the marks are kept for a later try. */
export type SendOutcome = 'done' | 'busy' | 'failed' | 'signed-out';

interface Run {
  accountId: string;
  /** Coins already sent in this run; none is sent twice. */
  tried: Set<string>;
  succeeded: boolean;
  /** Someone asked to send while this run was going: look at the queue once more. */
  again: boolean;
  result: Promise<SendOutcome>;
}

const sentListeners = new Set<() => void>();
let current: Run | null = null;
let lastSingleAt = 0;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function account(): string | null {
  try {
    return currentAccountId();
  } catch {
    return null;
  }
}

/** Called once at the end of a run in which at least one request succeeded. */
export function onMarksSent(listener: () => void): () => void {
  sentListeners.add(listener);
  return () => {
    sentListeners.delete(listener);
  };
}

/** One request. 'missing': a 404, so at least one of the coins no longer exists. */
async function send(run: Run, coinIds: string[]): Promise<'sent' | 'missing' | 'failed' | 'signed-out'> {
  if (account() !== run.accountId) return 'signed-out';
  for (const coinId of coinIds) run.tried.add(coinId);
  let failure: { error: unknown } | null = null;
  try {
    await setOwnershipBulk(coinIds, true);
  } catch (error) {
    failure = { error };
  }
  // The answer belongs to the account that asked.
  if (account() !== run.accountId) return 'signed-out';
  if (failure) {
    return failure.error instanceof ApiError && failure.error.status === 404 ? 'missing' : 'failed';
  }
  confirmMarks(run.accountId, coinIds, Date.now());
  run.succeeded = true;
  track('coins_marked_owned', { via: 'want_list', count: coinIds.length });
  return 'sent';
}

/** After a 404 for several coins: finds the missing ones by sending each on its own. */
async function sendOneByOne(run: Run, coinIds: string[]): Promise<SendOutcome> {
  for (const coinId of coinIds) {
    const wait = lastSingleAt + SINGLE_SEND_INTERVAL_MS - Date.now();
    // Never longer than the interval, also when the clock was set back.
    if (wait > 0) await sleep(Math.min(wait, SINGLE_SEND_INTERVAL_MS));
    if (account() !== run.accountId) return 'signed-out';
    if (!waitingMarks(run.accountId).some((mark) => mark.coinId === coinId)) continue;
    lastSingleAt = Date.now();
    const answer = await send(run, [coinId]);
    if (answer === 'missing') dropMark(run.accountId, coinId);
    else if (answer !== 'sent') return answer;
  }
  return 'done';
}

async function sendAll(run: Run): Promise<SendOutcome> {
  for (;;) {
    const sendable = await sendableMarks(run.accountId);
    const coinIds = sendable
      .map((mark) => mark.coinId)
      .filter((coinId) => !run.tried.has(coinId))
      .slice(0, SEND_BATCH_SIZE);
    if (coinIds.length === 0) return account() === run.accountId ? 'done' : 'signed-out';
    const answer = await send(run, coinIds);
    if (answer === 'failed' || answer === 'signed-out') return answer;
    if (answer === 'missing') {
      const [first] = coinIds;
      if (coinIds.length === 1 && first !== undefined) {
        dropMark(run.accountId, first);
      } else {
        const outcome = await sendOneByOne(run, coinIds);
        if (outcome !== 'done') return outcome;
      }
    }
  }
}

/** Runs `task` while no other tab does. Without Web Locks (plain http) it just runs. */
async function withSendLock(task: () => Promise<SendOutcome>): Promise<SendOutcome> {
  const locks = navigator.locks as LockManager | undefined;
  if (!locks) return task();
  return locks.request(SEND_LOCK, { ifAvailable: true }, (lock) =>
    lock ? task() : Promise.resolve<SendOutcome>('busy'),
  );
}

async function start(run: Run): Promise<SendOutcome> {
  let outcome: SendOutcome;
  try {
    do {
      run.again = false;
      outcome = await withSendLock(() => sendAll(run));
    } while (run.again && outcome === 'done');
  } catch {
    outcome = 'failed';
  }
  // No await from here on: a call that comes later must start its own run.
  current = null;
  if (run.succeeded) {
    for (const listener of [...sentListeners]) {
      try {
        listener();
      } catch {
        // One listener must not stop the others.
      }
    }
  }
  return outcome;
}

/** Sends the signed-in account's waiting marks, except those with an open undo toast. Never rejects. */
export function sendPendingOwned(): Promise<SendOutcome> {
  const accountId = account();
  if (accountId === null) return Promise.resolve('signed-out');
  if (waitingMarks(accountId).length === 0) return Promise.resolve('done');
  if (current) {
    current.again = true;
    return current.result;
  }
  const run: Run = {
    accountId,
    tried: new Set(),
    succeeded: false,
    again: false,
    result: Promise.resolve('done'),
  };
  current = run;
  run.result = start(run);
  return run.result;
}

/** Closes open undo toasts and tries to send every mark, for at most 5 seconds. Never rejects. */
export async function sendBeforeSignOut(): Promise<void> {
  closeOpenMarks();
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      expired = true;
      resolve();
    }, SIGN_OUT_SEND_LIMIT_MS);
  });
  const attempts = async () => {
    while (!expired && (await sendPendingOwned()) === 'busy') await sleep(BUSY_RETRY_MS);
  };
  await Promise.race([attempts(), limit]);
  clearTimeout(timer);
}
