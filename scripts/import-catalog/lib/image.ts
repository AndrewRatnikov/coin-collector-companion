import { detectSide } from './image-match';
import type { ImageManifest } from './image-manifest';
import { sanitizeIdentityField } from '@coin-collector/shared';
import type { RawCoinEntry, RawCoinImage, RawFixtureFile } from './types';

// One gated photo: what the licence gate below lets through (or nulls). Local to the import;
// toCoinImageFields maps it onto the per-side columns.
export interface GatedImageFields {
  imageUrl: string | null;
  imageSource: string | null;
  imageLicense: string | null;
}

// The fourteen photo columns of a Coin row (defaultSide is separate, see toDefaultSide):
// per side the photo, its source and licence, and the year and mint mark it shows.
export interface CoinImageFields {
  obverseImageUrl: string | null;
  obverseImageSource: string | null;
  obverseImageLicense: string | null;
  reverseImageUrl: string | null;
  reverseImageSource: string | null;
  reverseImageLicense: string | null;
  // The coin the photo shows, when the fixture records it (always for a design's shared photo).
  // Null year: not recorded. Null whenever the side has no photo.
  obverseImageYear: number | null;
  obverseImageMintMark: string | null;
  reverseImageYear: number | null;
  reverseImageMintMark: string | null;
  combinedImageUrl: string | null;
  combinedImageSource: string | null;
  combinedImageLicense: string | null;
  combinedObverseHalf: 'left' | 'right';
}

const NO_IMAGE: GatedImageFields = { imageUrl: null, imageSource: null, imageLicense: null };

// Gate per docs/catalog-data-licensing.md §2: only import an image tagged
// `Copyrighted: "False"` (covers pd/public-domain-dedication) or
// `AttributionRequired: "false"` (covers CC0 and similar) — anything else
// (e.g. CC BY/BY-SA, which requires per-image attribution UI this app doesn't
// have) is skipped rather than imported with a license we can't satisfy.
export function toImageFields(image: RawCoinImage | null | undefined): GatedImageFields {
  if (!image) return NO_IMAGE;
  const clearedForImport = image.copyrighted === false || image.attributionRequired === false;
  if (!clearedForImport) return NO_IMAGE;

  return {
    imageUrl: image.url,
    imageSource: image.source ?? null,
    imageLicense: image.license ?? null,
  };
}

// Where uploaded catalog images are served from (R2_PUBLIC_BASE_URL) and which fixture
// image URLs were uploaded (image-manifest.json, see lib/image-manifest.ts).
export interface ImageHosting {
  baseUrl: string;
  manifest: ImageManifest;
}

export function r2ImageUrl(baseUrl: string, key: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${key}`;
}

// The same gate as toImageFields, then the R2 URL for an image the upload command has
// copied. imageSource and imageLicense always stay the fixture's: Commons remains the
// image's source wherever the bytes are served from.
export function toHostedImageFields(
  image: RawCoinImage | null | undefined,
  hosting?: ImageHosting,
): GatedImageFields {
  const fields = toImageFields(image);
  if (fields.imageUrl === null || !hosting) return fields;
  const entry = hosting.manifest.get(fields.imageUrl);
  if (!entry) return fields;
  return { ...fields, imageUrl: r2ImageUrl(hosting.baseUrl, entry.key) };
}

// A fixture coin whose photo keys can't be imported as written (or a bad defaultSide).
// Stops the import like any other bad fixture file.
export class FixtureImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FixtureImageError';
  }
}

// The Commons file name of a photo URL: drop the query and fragment, take the last path
// segment, percent-decode it (keeping the raw segment when it can't be decoded). The SQL
// function coin_image_side in the add_coin_sides migration mirrors these steps.
export function commonsFileName(url: string): string {
  const path = url.split('#')[0].split('?')[0];
  const segment = path.slice(path.lastIndexOf('/') + 1);
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

// R6: a legacy single photo goes to the obverse only when its file name says obverse (and
// not reverse); anything else, including both or neither, goes to the reverse.
export function legacyImageSide(url: string): 'obverse' | 'reverse' {
  return detectSide(commonsFileName(url)) === 'obverse' ? 'obverse' : 'reverse';
}

function describeCoin(entry: RawCoinEntry): string {
  const parts = [String(entry.year)];
  if (entry.mintMark) parts.push(`mint mark ${entry.mintMark}`);
  if (entry.variety) parts.push(`variety ${entry.variety}`);
  return `coin ${parts.join(', ')}`;
}

function isSet<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

// The year and mint mark a stored photo shows. Both null when the side has no photo (after the
// gate) or the fixture doesn't say; the mint mark is sanitized like Coin.mintMark ('' = none).
function toShowsFields(
  entry: RawCoinEntry,
  image: RawCoinImage | null | undefined,
  storedUrl: string | null,
): { year: number | null; mintMark: string | null } {
  const shows = image?.shows;
  if (storedUrl === null || !isSet(shows)) return { year: null, mintMark: null };
  if (!Number.isInteger(shows.year)) {
    throw new FixtureImageError(`${describeCoin(entry)}: shows.year must be a whole year, got ${JSON.stringify(shows.year)}`);
  }
  if (shows.mintMark !== undefined && shows.mintMark !== null && typeof shows.mintMark !== 'string') {
    throw new FixtureImageError(`${describeCoin(entry)}: shows.mintMark must be a string or null`);
  }
  return { year: shows.year, mintMark: sanitizeIdentityField(shows.mintMark) };
}

// hosting, when given, points each cleared photo that the upload command copied at R2
// (toHostedImageFields); without it every URL stays the fixture's.
export function toCoinImageFields(entry: RawCoinEntry, hosting?: ImageHosting): CoinImageFields {
  const gate = (image: RawCoinImage | null | undefined): GatedImageFields =>
    toHostedImageFields(image, hosting);
  const hasObverse = isSet(entry.obverseImage);
  const hasReverse = isSet(entry.reverseImage);
  const hasCombined = isSet(entry.combinedImage);
  const hasLegacy = isSet(entry.image);

  // R1: a combined photo replaces both sides, so it can't sit beside a per-side photo.
  if (hasCombined && (hasObverse || hasReverse)) {
    throw new FixtureImageError(
      `${describeCoin(entry)}: combinedImage can't be set together with obverseImage or reverseImage`,
    );
  }
  if (hasLegacy && (hasObverse || hasReverse || hasCombined)) {
    throw new FixtureImageError(
      `${describeCoin(entry)}: legacy image can't be set together with obverseImage, reverseImage or combinedImage`,
    );
  }

  // `shows` describes one side; a combined photo has two, so it isn't read there.
  if (hasCombined && isSet(entry.combinedImage!.shows)) {
    throw new FixtureImageError(`${describeCoin(entry)}: shows can't be set on combinedImage`);
  }

  let obverseRaw = entry.obverseImage;
  let reverseRaw = entry.reverseImage;
  if (hasLegacy) {
    if (legacyImageSide(entry.image!.url) === 'obverse') obverseRaw = entry.image;
    else reverseRaw = entry.image;
  }
  const obverse = gate(obverseRaw);
  const reverse = gate(reverseRaw);
  const obverseShows = toShowsFields(entry, obverseRaw, obverse.imageUrl);
  const reverseShows = toShowsFields(entry, reverseRaw, reverse.imageUrl);
  const combined = gate(entry.combinedImage);

  return {
    obverseImageUrl: obverse.imageUrl,
    obverseImageSource: obverse.imageSource,
    obverseImageLicense: obverse.imageLicense,
    reverseImageUrl: reverse.imageUrl,
    reverseImageSource: reverse.imageSource,
    reverseImageLicense: reverse.imageLicense,
    obverseImageYear: obverseShows.year,
    obverseImageMintMark: obverseShows.mintMark,
    reverseImageYear: reverseShows.year,
    reverseImageMintMark: reverseShows.mintMark,
    combinedImageUrl: combined.imageUrl,
    combinedImageSource: combined.imageSource,
    combinedImageLicense: combined.imageLicense,
    combinedObverseHalf:
      combined.imageUrl !== null && entry.combinedImage?.obverseHalf === 'right' ? 'right' : 'left',
  };
}

// R4: the side a coin shows first. The entry overrides the file; obverse when neither says.
export function toDefaultSide(file: RawFixtureFile, entry: RawCoinEntry): 'obverse' | 'reverse' {
  const side: unknown = entry.defaultSide ?? file.defaultSide ?? 'obverse';
  if (side !== 'obverse' && side !== 'reverse') {
    throw new FixtureImageError(
      `${describeCoin(entry)}: defaultSide must be "obverse" or "reverse", got ${JSON.stringify(side)}`,
    );
  }
  return side;
}
