import type {
  CanonicalSetCoinItem,
  CatalogCoin,
  GapSlot,
  SharedCoinStatus,
  SharedSetProgress,
} from '@coin-collector/shared';
import { collectorLabel } from '@/lib/landing/lincoln-sample';
import { buildWantGroups, type WantGroup } from '@/lib/missing-list';
import type { YearGroup } from '@/lib/set-page';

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

/** An album card's title (date, mint mark and variety) and the smaller series line below it. */
export interface AlbumCardName {
  title: string;
  series: string;
}

/**
 * The card name of a checklist or collector's set album: "1909-S VDB" over "Lincoln Wheat Cent".
 * Null for a design series coin (shown reverse first, e.g. State quarters), whose design name tells
 * it apart; its card keeps the usual name. A coin with no defaultSide counts as obverse.
 */
export function albumCardName(
  coin: Pick<CatalogCoin, 'year' | 'mintMark' | 'variety' | 'name' | 'denomination' | 'defaultSide'>,
): AlbumCardName | null {
  if (coin.defaultSide === 'reverse') return null;
  return {
    title: collectorLabel(coin),
    series: (coin.name ?? '').trim() || (coin.denomination ?? '').trim(),
  };
}

/** The set owner's status of each coin, by coin id. */
export function ownerStatusMap(progress: SharedSetProgress): ReadonlyMap<string, SharedCoinStatus> {
  return new Map(progress.coins.map(({ coinId, status }) => [coinId, status]));
}

/**
 * "Missing only": keeps the cards of coins the set's owner is missing and drops years left empty.
 * Each group's counts stay as they are.
 */
export function keepOwnerMissing(
  groups: readonly YearGroup[],
  statuses: ReadonlyMap<string, SharedCoinStatus>,
): YearGroup[] {
  return groups
    .map((group) => ({ ...group, slots: group.slots.filter((slot) => statuses.get(slot.coin.id) === 'missing') }))
    .filter((group) => group.slots.length > 0);
}

/** Every coin, sorted by year then position, through buildWantGroups (no grade, no target). */
export function buildPrintGroups(coins: readonly SetDetailCoin[]): WantGroup[] {
  const sorted = [...coins].sort((a, b) => a.coin.year - b.coin.year || a.position - b.position);
  return buildWantGroups(sorted.map(({ coin }) => ({ coin })));
}
