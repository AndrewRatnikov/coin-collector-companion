import { FixtureImageError } from './image';
import type { RawCoinEntry, RawCoinImage, RawDesign, RawFixtureFile } from './types';

// Shared design photos (fixtures/README.md, "Shared design photos"). A fixture file lists each
// design of its series once, with one obverse and one reverse photo, and every coin whose year
// falls in the design's range gets them, unless the coin has its own photo of that side.
// The import stores the result per coin, so a design added, changed or removed reaches every
// coin of the design on the next import (removed: the photo columns are cleared).

const DESIGN_PHOTO_KEYS = ['obverseImage', 'reverseImage'] as const;

function isSet<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

function describeDesign(design: RawDesign, index: number): string {
  const name = typeof design?.name === 'string' && design.name.trim() !== '' ? design.name : `#${index + 1}`;
  return `design ${JSON.stringify(name)}`;
}

function width(design: RawDesign): number {
  return design.years.to - design.years.from;
}

function contains(outer: RawDesign, inner: RawDesign): boolean {
  return outer.years.from <= inner.years.from && inner.years.to <= outer.years.to;
}

// Stops the import (like any other bad fixture) on a design it can't apply unambiguously:
// no name, a bad year range, a photo key other than obverseImage/reverseImage, a photo without
// `shows` (a shared photo always shows one particular coin), or two ranges that partly overlap
// or are the same.
export function validateDesigns(file: RawFixtureFile): void {
  if (file.designs === undefined) return;
  if (!Array.isArray(file.designs)) throw new FixtureImageError('designs must be an array');
  const designs = file.designs;

  designs.forEach((design, index) => {
    const label = describeDesign(design, index);
    if (typeof design !== 'object' || design === null) throw new FixtureImageError(`${label}: must be an object`);
    if (typeof design.name !== 'string' || design.name.trim() === '') {
      throw new FixtureImageError(`${label}: name is required`);
    }
    const { from, to } = design.years ?? ({} as RawDesign['years']);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from > to) {
      throw new FixtureImageError(`${label}: years must be { "from": <year>, "to": <year> } with from <= to`);
    }
    for (const key of Object.keys(design)) {
      if (!['name', 'years', 'note', ...DESIGN_PHOTO_KEYS].includes(key)) {
        throw new FixtureImageError(`${label}: unknown key ${JSON.stringify(key)} (a design takes obverseImage and reverseImage only)`);
      }
    }
    for (const key of DESIGN_PHOTO_KEYS) {
      const image = design[key];
      if (isSet(image) && !isSet(image.shows)) {
        throw new FixtureImageError(`${label}: ${key} needs "shows" (the year and mint mark the photo shows)`);
      }
    }
  });

  for (let i = 0; i < designs.length; i += 1) {
    for (let j = i + 1; j < designs.length; j += 1) {
      const a = designs[i];
      const b = designs[j];
      const disjoint = a.years.to < b.years.from || b.years.to < a.years.from;
      if (disjoint) continue;
      const nested = (contains(a, b) || contains(b, a)) && width(a) !== width(b);
      if (!nested) {
        throw new FixtureImageError(
          `${describeDesign(a, i)} and ${describeDesign(b, j)}: year ranges must be disjoint or nested, not overlapping or equal`,
        );
      }
    }
  }
}

// The design a year belongs to: the narrowest range that contains it (validateDesigns makes
// that unique), or null.
export function designForYear(file: RawFixtureFile, year: number): RawDesign | null {
  let best: RawDesign | null = null;
  for (const design of file.designs ?? []) {
    if (year < design.years.from || year > design.years.to) continue;
    if (best === null || width(design) < width(best)) best = design;
  }
  return best;
}

// The coin with its design's photos filled in, side by side:
// - a side the coin sets itself (obverseImage / reverseImage, or the legacy `image` on the side
//   its file name names) keeps the coin's photo, even if the licence gate later drops it;
// - a coin with a combinedImage gets no design photo at all (a combined photo counts only when
//   there is no per-side photo, so a shared side would hide it);
// - otherwise the side takes the design's photo, when the design has one.
// The legacy `image` is turned into its side here, so the result never mixes it with a
// design photo. Pure; the entry is not modified.
export function withDesignPhotos(
  file: RawFixtureFile,
  entry: RawCoinEntry,
  legacySide: (url: string) => 'obverse' | 'reverse',
): RawCoinEntry {
  const design = designForYear(file, entry.year);
  if (!design || isSet(entry.combinedImage)) return entry;

  let ownObverse: RawCoinImage | null | undefined = entry.obverseImage;
  let ownReverse: RawCoinImage | null | undefined = entry.reverseImage;
  if (isSet(entry.image)) {
    if (isSet(ownObverse) || isSet(ownReverse)) return entry; // toCoinImageFields reports the clash
    if (legacySide(entry.image.url) === 'obverse') ownObverse = entry.image;
    else ownReverse = entry.image;
  }

  const result: RawCoinEntry = { ...entry, image: undefined };
  result.obverseImage = isSet(ownObverse) ? ownObverse : (design.obverseImage ?? undefined);
  result.reverseImage = isSet(ownReverse) ? ownReverse : (design.reverseImage ?? undefined);
  return result;
}

// Every photo a file's designs share, for the upload command.
export function designImages(file: RawFixtureFile): RawCoinImage[] {
  const images: RawCoinImage[] = [];
  for (const design of file.designs ?? []) {
    for (const key of DESIGN_PHOTO_KEYS) {
      const image = design[key];
      if (isSet(image)) images.push(image);
    }
  }
  return images;
}
