import type { ImageManifest } from './image-manifest';
import type { RawCoinImage } from './types';

export interface CoinImageFields {
  imageUrl: string | null;
  imageSource: string | null;
  imageLicense: string | null;
}

const NO_IMAGE: CoinImageFields = { imageUrl: null, imageSource: null, imageLicense: null };

// Gate per docs/catalog-data-licensing.md §2: only import an image tagged
// `Copyrighted: "False"` (covers pd/public-domain-dedication) or
// `AttributionRequired: "false"` (covers CC0 and similar) — anything else
// (e.g. CC BY/BY-SA, which requires per-image attribution UI this app doesn't
// have) is skipped rather than imported with a license we can't satisfy.
export function toImageFields(image: RawCoinImage | null | undefined): CoinImageFields {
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
): CoinImageFields {
  const fields = toImageFields(image);
  if (fields.imageUrl === null || !hosting) return fields;
  const entry = hosting.manifest.get(fields.imageUrl);
  if (!entry) return fields;
  return { ...fields, imageUrl: r2ImageUrl(hosting.baseUrl, entry.key) };
}
