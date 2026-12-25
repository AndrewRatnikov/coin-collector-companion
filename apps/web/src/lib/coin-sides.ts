import type { CatalogCoin, CoinImageHalf, CoinSide } from '@coin-collector/shared';

/**
 * Which side of a coin to show and which photo to draw on it. Pure rules over CatalogCoin's photo
 * fields: the shown side (R2), the disc image (R3), the shared source (R5) and the captions.
 * A URL counts only when it is non-empty after trimming. A combined photo counts only when the
 * coin has no per-side photo.
 */

export interface CoinPhoto {
  url: string;
  source: string | null;
  license: string | null;
}

export interface DiscImage {
  url: string;
  /** The half of a combined photo to show; null for a side's own photo. */
  half: CoinImageHalf | null;
}

export type SideCaption =
  | { kind: 'photo'; photo: CoinPhoto }
  | { kind: 'both'; photo: CoinPhoto }
  | { kind: 'combined'; photo: CoinPhoto }
  | { kind: 'none' };

function toPhoto(url: string | null, source: string | null, license: string | null): CoinPhoto | null {
  const trimmed = url?.trim();
  return trimmed ? { url: trimmed, source, license } : null;
}

/** The side's own photo (never the combined one). */
export function getSidePhoto(coin: CatalogCoin, side: CoinSide): CoinPhoto | null {
  return side === 'reverse'
    ? toPhoto(coin.reverseImageUrl, coin.reverseImageSource, coin.reverseImageLicense)
    : toPhoto(coin.obverseImageUrl, coin.obverseImageSource, coin.obverseImageLicense);
}

/** The combined two-sided photo, only when the coin has no per-side photo. */
export function getCombinedPhoto(coin: CatalogCoin): CoinPhoto | null {
  if (getSidePhoto(coin, 'obverse') || getSidePhoto(coin, 'reverse')) return null;
  return toPhoto(coin.combinedImageUrl, coin.combinedImageSource, coin.combinedImageLicense);
}

/** The side has a photo: its own, or its half of the combined photo. */
export function hasSidePhoto(coin: CatalogCoin, side: CoinSide): boolean {
  return getSidePhoto(coin, side) !== null || getCombinedPhoto(coin) !== null;
}

export function getOtherSide(side: CoinSide): CoinSide {
  return side === 'reverse' ? 'obverse' : 'reverse';
}

/** R2: the default side, unless it has no photo and the other side has one. */
export function getShownSide(coin: CatalogCoin): CoinSide {
  const preferred: CoinSide = coin.defaultSide === 'reverse' ? 'reverse' : 'obverse';
  const other = getOtherSide(preferred);
  if (!hasSidePhoto(coin, preferred) && hasSidePhoto(coin, other)) return other;
  return preferred;
}

/** The side in front: the shown side, or the other side when the user swapped the coin. */
export function getFrontSide(coin: CatalogCoin, swapped: boolean): CoinSide {
  const shown = getShownSide(coin);
  return swapped ? getOtherSide(shown) : shown;
}

/** R3: the side's own photo whole, or its half of the combined photo, or null. */
export function getDiscImage(coin: CatalogCoin, side: CoinSide): DiscImage | null {
  const own = getSidePhoto(coin, side);
  if (own) return { url: own.url, half: null };
  const combined = getCombinedPhoto(coin);
  if (!combined) return null;
  const obverseHalf: CoinImageHalf = coin.combinedObverseHalf === 'right' ? 'right' : 'left';
  const half: CoinImageHalf = side === 'obverse' ? obverseHalf : obverseHalf === 'left' ? 'right' : 'left';
  return { url: combined.url, half };
}

function filled(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** R5: both sides have their own photo, from the same non-empty source under the same licence. */
export function hasSameSource(coin: CatalogCoin): boolean {
  const obverse = getSidePhoto(coin, 'obverse');
  const reverse = getSidePhoto(coin, 'reverse');
  if (!obverse || !reverse) return false;
  const sources = [filled(obverse.source), filled(reverse.source)];
  const licenses = [filled(obverse.license), filled(reverse.license)];
  if (sources.includes(null) || licenses.includes(null)) return false;
  return sources[0] === sources[1] && licenses[0] === licenses[1];
}

export function getSideCaption(coin: CatalogCoin, side: CoinSide): SideCaption {
  const combined = getCombinedPhoto(coin);
  if (combined) return { kind: 'combined', photo: combined };
  const own = getSidePhoto(coin, side);
  if (!own) return { kind: 'none' };
  return hasSameSource(coin) ? { kind: 'both', photo: own } : { kind: 'photo', photo: own };
}

/** The coin a side's example photo shows: another year or mint mark than the coin itself. */
export interface ExamplePhoto {
  year: number;
  /** '' when the coin in the photo has no mint mark. */
  mintMark: string;
}

/**
 * R7: the side's own photo shows another coin of the same design (the catalog's shared design
 * photos record which one). Null when the side has no own photo, the photo's coin isn't
 * recorded, or it is this coin's year and mint mark. Variety is not compared.
 */
export function getExamplePhoto(coin: CatalogCoin, side: CoinSide): ExamplePhoto | null {
  if (!getSidePhoto(coin, side)) return null;
  const year = side === 'reverse' ? coin.reverseImageYear : coin.obverseImageYear;
  if (year === null || year === undefined) return null;
  const mintMark = ((side === 'reverse' ? coin.reverseImageMintMark : coin.obverseImageMintMark) ?? '').trim();
  if (year === coin.year && mintMark === (coin.mintMark ?? '').trim()) return null;
  return { year, mintMark };
}

/** The coin in an example photo, named like the catalog does: "1921 Morgan Dollar", "1880-S Morgan Dollar". */
export function formatExamplePhotoCoin(coin: Pick<CatalogCoin, 'name'>, example: ExamplePhoto): string {
  const notation = example.mintMark ? `${example.year}-${example.mintMark}` : String(example.year);
  const name = coin.name?.trim() ?? '';
  return name ? `${notation} ${name}` : notation;
}
