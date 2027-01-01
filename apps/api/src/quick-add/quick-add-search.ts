import { type CatalogCoin, coinTypeKey, compareMintMarks } from '@coin-collector/shared';

type SortFields = Pick<
  CatalogCoin,
  'id' | 'country' | 'denomination' | 'name' | 'year' | 'mintMark' | 'variety'
>;

function compareText(a: string, b: string): number {
  return a.localeCompare(b, 'en');
}

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * R10 and R17: coins of a recent type first, in the recents' order; then name, country,
 * denomination, year, mint mark order, variety (none first) and id.
 */
export function compareQuickAddCoins(
  a: SortFields,
  b: SortFields,
  recentTypeKeys: readonly string[],
): number {
  if (recentTypeKeys.length > 0) {
    const ra = recentTypeKeys.indexOf(coinTypeKey(a));
    const rb = recentTypeKeys.indexOf(coinTypeKey(b));
    if (ra !== rb) {
      if (ra === -1) return 1;
      if (rb === -1) return -1;
      return ra - rb;
    }
  }
  return (
    compareText(a.name, b.name) ||
    compareText(a.country, b.country) ||
    compareText(a.denomination, b.denomination) ||
    a.year - b.year ||
    compareMintMarks(a.mintMark, b.mintMark) ||
    compareText(a.variety, b.variety) ||
    compareCodeUnits(a.id, b.id)
  );
}
