// Shape of the raw, pre-sanitization fixture JSON under ../fixtures/*.json
// (see fixtures/README.md) — mintMark/variety may still be null/placeholder
// strings here; import-coins.ts is what normalizes them before they reach Prisma.

export interface RawCoinImage {
  url: string;
  source?: string | null;
  license?: string | null;
  // Wikimedia Commons `imageinfo`/`extmetadata` fields (docs/catalog-data-licensing.md §2) —
  // an image only clears the import gate if it's untagged as copyrighted, or explicitly
  // marked as not requiring attribution (CC0 and similar).
  copyrighted?: boolean;
  attributionRequired?: boolean;
  // The coin the photo really shows, when it isn't the coin it is attached to. Required on a
  // design's shared photo, optional on a coin's own photo. mintMark null or absent: no mark.
  shows?: RawPhotoShows;
}

export interface RawPhotoShows {
  year: number;
  mintMark?: string | null;
}

// One design of a series (fixtures/README.md, "Shared design photos"): an obverse and reverse
// photo shared by every coin of the file whose year is in `years` (inclusive). Ranges may nest
// (the innermost wins, e.g. the 1976 Bicentennial reverse inside 1965-1998) but never partly
// overlap. A design with no photo is allowed: its coins get no shared photo, which keeps an
// outer design's photo off a design that looks different.
export interface RawDesign {
  name: string;
  years: { from: number; to: number };
  obverseImage?: RawCoinImage | null;
  reverseImage?: RawCoinImage | null;
  // Free text for reviewers (why this photo, what it shows); the import ignores it.
  note?: string;
}

// One photo showing both sides of the coin. `obverseHalf` says which half holds the obverse
// (default 'left').
export type RawCombinedImage = RawCoinImage & { obverseHalf?: 'left' | 'right' };

// Physical specs. Set once at file level (the common case: a coin type shares one
// spec for most years) and overridden per coin where it differs (e.g. the 1943
// steel cent). A missing field means "unknown" and imports as null.
export interface RawCoinSpecs {
  diameterMm?: number | null;
  weightG?: number | null;
  thicknessMm?: number | null;
  material?: string | null;
}

export interface RawCoinEntry {
  year: number;
  mintMark?: string | null;
  variety?: string | null;
  isKeyDate?: boolean;
  // Coins struck for this exact year/mint/variety; null when unknown or not
  // separately recorded (e.g. error varieties counted inside their parent mintage).
  mintage?: number | null;
  specs?: RawCoinSpecs;
  // Legacy single photo (written by find-images): the import puts it on the side its file
  // name names, or on the reverse when the name doesn't say obverse. Can't be combined with
  // the per-side or combined keys below.
  image?: RawCoinImage | null;
  obverseImage?: RawCoinImage | null;
  reverseImage?: RawCoinImage | null;
  // A combined photo can't be set together with obverseImage or reverseImage.
  combinedImage?: RawCombinedImage | null;
  // Overrides the file-level defaultSide for this coin.
  defaultSide?: 'obverse' | 'reverse';
  // Never issued for circulation, only sold to collectors. Overrides the file-level value.
  // Set it only when the file's collectorOnlySource says so, never from a low mintage.
  collectorOnly?: boolean;
}

// Where a file's collectorOnly marks come from; required in every file that uses them.
// import-coins.ts ignores this block.
export interface CollectorOnlySource {
  // The saved raw API response, relative to scripts/import-catalog.
  source: string;
  url: string;
  revisionId: number;
  fetchedAt: string;
  // An exact substring of the saved response's `parse.wikitext`.
  quote: string;
  note?: string;
}

// One entry of a fixture file's `sources` block: where the data came from and under
// which licence. Hand-written fixtures fill type/origin/license/note; files written by
// `pnpm run generate` also record the article URL, revision id, fetch date and the
// path of the saved raw API response. import-coins.ts ignores this block.
export interface FixtureSource {
  type: string;
  origin: string;
  license: string;
  note?: string;
  url?: string;
  revisionId?: number;
  fetchedAt?: string;
  rawResponse?: string;
}

export interface RawFixtureFile {
  country: string;
  denomination: string;
  name: string;
  // The side the coins show first; 'obverse' when absent. Design series set 'reverse'.
  defaultSide?: 'obverse' | 'reverse';
  // Every coin of the file is collector only, unless a coin says otherwise; false when absent.
  collectorOnly?: boolean;
  collectorOnlySource?: CollectorOnlySource;
  sources?: FixtureSource[];
  specs?: RawCoinSpecs;
  // Shared photos per design; a coin's own photo of a side wins over its design's.
  designs?: RawDesign[];
  coins: RawCoinEntry[];
}
