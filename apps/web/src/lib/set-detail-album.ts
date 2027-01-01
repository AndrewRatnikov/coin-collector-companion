import type { CanonicalSetCoinItem, GapSlot } from '@coin-collector/shared';
import { buildWantGroups, type WantGroup } from '@/lib/missing-list';

/** A checklist's or a public set's coin item; CanonicalSetCoinItem and UserSetCoinItem have this shape. */
export type SetDetailCoin = Pick<CanonicalSetCoinItem, 'id' | 'position' | 'coin'>;

/**
 * The album slots of a checklist or a collector's set: the set's own coins, with only the viewer's
 * owned flag and grade laid over them (matched by coin id). No other viewer field is copied, so the
 * owner's upgrade data, copies and "Collector only" marks never reach a card, and every coin counts.
 * viewerSlots null = visitor look (owned false, grade null). A coin with no viewer slot is missing.
 */
export function buildDetailSlots(
  coins: readonly SetDetailCoin[],
  viewerSlots: readonly GapSlot[] | null,
): GapSlot[] {
  const viewerByCoinId = new Map<string, GapSlot>();
  for (const slot of viewerSlots ?? []) viewerByCoinId.set(slot.coin.id, slot);
  return coins.map(({ id, position, coin }) => {
    const viewer = viewerByCoinId.get(coin.id);
    const owned = viewer?.owned === true;
    return { id, position, coin, owned, grade: owned ? (viewer?.grade ?? null) : null };
  });
}

/** Every coin, sorted by year then position, through buildWantGroups (no grade, no target). */
export function buildPrintGroups(coins: readonly SetDetailCoin[]): WantGroup[] {
  const sorted = [...coins].sort((a, b) => a.coin.year - b.coin.year || a.position - b.position);
  return buildWantGroups(sorted.map(({ coin }) => ({ coin })));
}
