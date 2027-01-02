import type { SharedCoinStatus, SharedSetProgress } from '@coin-collector/shared';
import { isNotCounted } from './counted-coins';

// Pure part of GET /sets/public/:id/progress: no Nest or Prisma imports.

export interface SharedProgressSlot {
  coinId: string;
  coin: { collectorOnly?: boolean };
  /** Whether the set's owner (never the caller) owns the coin. */
  owned: boolean;
}

/**
 * What a set's owner shares with anyone who has the link: totals and one status per coin, with the
 * same numbers as the owner's own view. Anyone can read the result, so every key is named here and
 * nothing is spread from a row. Slots must already be in position order.
 */
export function buildSharedProgress(
  circulationOnly: boolean,
  slots: readonly SharedProgressSlot[],
): SharedSetProgress {
  const coins = slots.map(({ coinId, coin, owned }) => {
    let status: SharedCoinStatus = owned ? 'owned' : 'missing';
    if (isNotCounted(circulationOnly, coin)) status = 'notCounted';
    return { coinId, status };
  });
  const ownedCount = coins.filter(({ status }) => status === 'owned').length;
  const notCountedCount = coins.filter(({ status }) => status === 'notCounted').length;
  return { ownedCount, totalCount: coins.length - notCountedCount, notCountedCount, coins };
}

/**
 * The set without the owner's `shareProgress` switch, for public responses. Returns the same
 * object when the key is absent; never mutates its input.
 */
export function withoutShareProgress<T extends object>(set: T): Omit<T, 'shareProgress'> {
  if (!('shareProgress' in set)) return set;
  const rest: T & { shareProgress?: unknown } = { ...set };
  delete rest.shareProgress;
  return rest;
}
