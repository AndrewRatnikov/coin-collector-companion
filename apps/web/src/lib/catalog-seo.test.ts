/**
 * Tests for: coin and catalog metadata and JSON-LD builders (apps/web/src/lib/catalog-seo.ts)
 * Contract source: runs/run_20261127_133045/plan.md § Interface Contract → Module: catalog-seo (CREATE),
 *                  Module: set-page-seo (MODIFY)
 *                  runs/run_20261128_165203/plan.md § Interface Contract → Module: catalog-seo (MODIFY)
 *                  runs/run_20261203_215929/plan.md § Interface Contract → SEO (catalog-seo.ts)
 * Covers criteria: #6, #7, #8, #9, #10, #13, #14 (from run_20261127_133045 prd.md);
 *                  #9, #10, #12, #13, #14, #15 (from run_20261128_165203 prd.md);
 *                  #17 (from run_20261203_215929 prd.md, R8: the shown side's licensed photo)
 *
 * The expected titles follow the template in plan.md § Approach §2. Fixtures were checked against the
 * real getCoinName: a key date with variety VDB is titled "1909-S VDB", a 1984-D coin with variety
 * "Type 2" is titled "Type 2".
 *
 * run_20261128_165203: the coin title is "{coinPageName} · {country display name} · Coin Companion", where
 * coinPageName adds the denomination after the heading only when the heading lacks it as a whole word.
 * The breadcrumb's last crumb and the Thing name are coinPageName. A filtered catalog view has a self
 * canonical (its own normalised query) with noindex,follow.
 *
 * run_20261203_215929: the single imageUrl is gone. hasLicensedImage takes a photo (or null) and a new
 * getSeoImage picks the shown side's licensed photo, then the other side's, then a licensed combined photo.
 * The old image tests are rewritten with the obverse photo as "the coin image"; the rest is unchanged.
 *
 * CONTRACT_GAPs: none
 */

import { describe, expect, it } from 'vitest';
import type { CatalogCoin } from '@coin-collector/shared';
import { NO_COIN_PHOTOS, getCoinName } from '@coin-collector/shared';
import {
  CATALOG_CRUMB_NAME,
  CATALOG_DESCRIPTION,
  CATALOG_TITLE,
  COIN_FALLBACK_DESCRIPTION,
  COIN_FALLBACK_TITLE,
  buildCoinThingJsonLd,
  catalogPageMetadata,
  coinBreadcrumb,
  coinCountryDisplayName,
  coinNotation,
  coinPageDescription,
  coinPageHeading,
  coinPageMetadata,
  coinPageName,
  coinPageTitle,
  getSeoImage,
  hasLicensedImage,
} from '@/lib/catalog-seo';
import { EMPTY_CATALOG_VIEW_STATE, parseCatalogSearchParams } from '@/lib/catalog-view';
import {
  buildBreadcrumbJsonLd,
  defaultOpenGraphImage,
  defaultTwitterImage,
  SOCIAL_IMAGE_ALT,
} from '@/lib/set-page-seo';

const ORIGIN = 'https://site.example';
const ID = '7e57c011-0000-4000-8000-000000000001';
const IMAGE = 'https://upload.wikimedia.org/vdb.jpg';
const REVERSE_IMAGE = 'https://upload.wikimedia.org/vdb-reverse.jpg';
const COMBINED_IMAGE = 'https://upload.wikimedia.org/vdb-both.jpg';

function makeCoin(overrides: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id: ID,
    country: 'United States',
    denomination: '1 Cent',
    year: 1909,
    mintMark: 'S',
    variety: 'VDB',
    name: 'Lincoln Wheat Cent',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: true,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

const FULL = makeCoin({
  obverseImageUrl: IMAGE,
  obverseImageSource: 'Wikimedia Commons',
  obverseImageLicense: 'CC BY-SA 4.0',
  diameterMm: 19.05,
  weightG: 3.11,
  thicknessMm: 1.55,
  material: 'Bronze',
  mintage: 484000,
});

const PLAIN = makeCoin({
  year: 1984,
  mintMark: 'D',
  variety: 'Type 2',
  name: 'Lincoln Memorial Cent',
  isKeyDate: false,
});

// The four fixture coins from the plan (fields as stored in scripts/import-catalog/fixtures).
const MORGAN = makeCoin({
  country: 'USA',
  denomination: 'Dollar',
  year: 1878,
  mintMark: 'CC',
  variety: '',
  name: 'Morgan Dollar',
  isKeyDate: false,
});

const WHEAT_VDB = makeCoin({
  country: 'USA',
  denomination: 'Cent',
  year: 1909,
  mintMark: 'S',
  variety: 'VDB',
  name: 'Lincoln Wheat Cent',
  isKeyDate: true,
});

const UKRAINE = makeCoin({
  country: 'Ukraine',
  denomination: '25 Kopiyok',
  year: 1992,
  mintMark: '',
  variety: '',
  name: 'Ukraine 25 Kopiyok',
  isKeyDate: false,
});

const DELAWARE_QUARTER = makeCoin({
  country: 'USA',
  denomination: 'Quarter',
  year: 1999,
  mintMark: 'P',
  variety: 'Delaware',
  name: '50 State Quarters',
  isKeyDate: false,
});

/** Words of a title, lower-cased, split on spaces and the middle dot. */
function titleWords(title: string): string[] {
  return title
    .toLowerCase()
    .split(/[\s·]+/)
    .filter((word) => word !== '');
}

describe('constants', () => {
  it('has the fixed strings', () => {
    expect(CATALOG_TITLE).toBe('Coin catalog · Coin Companion');
    expect(CATALOG_DESCRIPTION).toBe(
      'Browse the Coin Companion coin catalog by country, denomination and year, with mintages, specs and key dates.',
    );
    expect(COIN_FALLBACK_TITLE).toBe('Catalog coin · Coin Companion');
    expect(COIN_FALLBACK_DESCRIPTION).toBe('A coin in the Coin Companion catalog.');
    expect(CATALOG_CRUMB_NAME).toBe('Catalog');
  });
});

describe('coinNotation', () => {
  it('is year-mintMark with a mint mark', () => {
    expect(coinNotation(FULL)).toBe('1909-S');
    expect(coinNotation(PLAIN)).toBe('1984-D');
  });

  it.each([[''], ['   ']])('is the bare year for the mint mark %j', (mintMark) => {
    expect(coinNotation(makeCoin({ mintMark }))).toBe('1909');
    expect(coinNotation(makeCoin({ mintMark, year: 1958 }))).toBe('1958');
  });
});

describe('coinPageHeading', () => {
  it('prefixes the collector notation to the getCoinName title', () => {
    expect(getCoinName(PLAIN).title).toBe('Type 2');
    expect(coinPageHeading(PLAIN)).toBe('1984-D Type 2');
  });

  it('does not repeat the notation when the title already starts with it (key date)', () => {
    expect(getCoinName(FULL).title).toBe('1909-S VDB');
    expect(coinPageHeading(FULL)).toBe('1909-S VDB');
  });

  it('returns the title when it equals the notation', () => {
    const coin = makeCoin({ variety: '', name: 'Lincoln Wheat Cent' });
    expect(getCoinName(coin).title).toBe('1909-S');
    expect(coinPageHeading(coin)).toBe('1909-S');
  });

  it('keeps a title that starts with the year-only notation followed by a space', () => {
    const coin = makeCoin({ mintMark: '', variety: '1955 Doubled Die Obverse', year: 1955 });
    expect(getCoinName(coin).title).toBe('1955 Doubled Die Obverse');
    expect(coinPageHeading(coin)).toBe('1955 Doubled Die Obverse');
  });

  it('returns the notation alone when there is no title', () => {
    const coin = makeCoin({ year: 1984, mintMark: '', variety: '', name: '', denomination: '', isKeyDate: false });
    expect(getCoinName(coin).title).toBe('');
    expect(coinPageHeading(coin)).toBe('1984');
  });

  it('does not use the eyebrow or the subtitle', () => {
    const { eyebrow, subtitle } = getCoinName(PLAIN);
    expect(eyebrow).not.toBe('');
    expect(coinPageHeading(PLAIN)).not.toContain(eyebrow);
    expect(coinPageHeading(PLAIN)).not.toContain(subtitle);
  });
});

describe('coinCountryDisplayName', () => {
  it('spells USA out as United States', () => {
    expect(coinCountryDisplayName('USA')).toBe('United States');
  });

  it('trims the value before looking at it', () => {
    expect(coinCountryDisplayName('  USA ')).toBe('United States');
    expect(coinCountryDisplayName(' Ukraine ')).toBe('Ukraine');
  });

  it.each([['Ukraine'], ['Canada'], ['United States'], ['Austria']])('returns %j as stored', (country) => {
    expect(coinCountryDisplayName(country)).toBe(country);
  });

  it('gives different outputs for different inputs', () => {
    expect(coinCountryDisplayName('USA')).not.toBe(coinCountryDisplayName('Ukraine'));
  });

  it.each([[''], ['   '], [null], [undefined]])('returns an empty string for %j', (country) => {
    expect(coinCountryDisplayName(country)).toBe('');
  });
});

describe('coinPageName', () => {
  it('is the heading when the denomination word is already in it (Morgan Dollar)', () => {
    expect(coinPageHeading(MORGAN)).toBe('1878-CC Morgan Dollar');
    expect(coinPageName(MORGAN)).toBe('1878-CC Morgan Dollar');
  });

  it('adds the denomination word once for a Lincoln Wheat Cent with a variety (the heading is only "1909-S VDB")', () => {
    expect(coinPageHeading(WHEAT_VDB)).toBe('1909-S VDB');
    expect(coinPageName(WHEAT_VDB)).toBe('1909-S VDB Cent');
  });

  it('adds the denomination after the heading when it is missing (Ukrainian coin)', () => {
    expect(coinPageName(UKRAINE)).toBe('1992 25 Kopiyok');
  });

  it('adds the denomination after the heading when it is missing (quarter with a design variety)', () => {
    expect(coinPageName(DELAWARE_QUARTER)).toBe('1999-P Delaware Quarter');
  });

  it('adds the denomination after a heading that lacks it', () => {
    expect(coinPageHeading(FULL)).toBe('1909-S VDB');
    expect(coinPageName(FULL)).toBe('1909-S VDB 1 Cent');
    expect(coinPageName(PLAIN)).toBe('1984-D Type 2 1 Cent');
  });

  it('adds nothing for an empty or blank denomination', () => {
    expect(coinPageName(makeCoin({ ...PLAIN, denomination: '' }))).toBe(coinPageHeading(PLAIN));
    expect(coinPageName(makeCoin({ ...PLAIN, denomination: '   ' }))).toBe(coinPageHeading(PLAIN));
  });

  it('trims the denomination before adding it', () => {
    expect(coinPageName(makeCoin({ ...PLAIN, denomination: ' 1 Cent ' }))).toBe('1984-D Type 2 1 Cent');
  });

  it('matches the denomination case-insensitively', () => {
    const coin = makeCoin({ ...PLAIN, variety: 'Dollar Reverse', denomination: 'dollar' });
    const heading = coinPageHeading(coin);
    expect(heading.toLowerCase()).toContain('dollar');
    expect(coinPageName(coin)).toBe(heading);
  });

  it('matches whole words only: Centennial and Cents do not count as Cent', () => {
    for (const variety of ['Centennial', 'Silver Cents']) {
      const coin = makeCoin({ ...PLAIN, variety, denomination: 'Cent' });
      const heading = coinPageHeading(coin);
      expect(heading).toContain(variety);
      expect(coinPageName(coin)).toBe(`${heading} Cent`);
    }
  });

  it('matches whole words only: Quarters does not count as Quarter, Quarter does', () => {
    const plural = makeCoin({ ...PLAIN, variety: 'State Quarters', denomination: 'Quarter' });
    expect(coinPageName(plural)).toBe(`${coinPageHeading(plural)} Quarter`);
    const singular = makeCoin({ ...PLAIN, variety: 'State Quarter', denomination: 'Quarter' });
    expect(coinPageName(singular)).toBe(coinPageHeading(singular));
  });

  it('matches a multi-word denomination as a phrase', () => {
    const present = makeCoin({ ...PLAIN, variety: '25 Kopiyok Jubilee', denomination: '25 Kopiyok' });
    expect(coinPageName(present)).toBe(coinPageHeading(present));
    const absent = makeCoin({ ...PLAIN, variety: 'Jubilee', denomination: '25 Kopiyok' });
    expect(coinPageName(absent)).toBe(`${coinPageHeading(absent)} 25 Kopiyok`);
  });

  it('does not treat denomination text as a pattern', () => {
    const coin = makeCoin({ ...PLAIN, variety: 'Type 2', denomination: '1/2 Dollar (Half)' });
    expect(() => coinPageName(coin)).not.toThrow();
    expect(coinPageName(coin)).toBe('1984-D Type 2 1/2 Dollar (Half)');
  });
});

describe('coinPageTitle', () => {
  it('is name · country display · brand for the four fixture coins', () => {
    expect(coinPageTitle(MORGAN)).toBe('1878-CC Morgan Dollar · United States · Coin Companion');
    expect(coinPageTitle(WHEAT_VDB)).toBe('1909-S VDB Cent · United States · Coin Companion');
    expect(coinPageTitle(UKRAINE)).toBe('1992 25 Kopiyok · Ukraine · Coin Companion');
    expect(coinPageTitle(DELAWARE_QUARTER)).toBe('1999-P Delaware Quarter · United States · Coin Companion');
  });

  it.each([
    ['Morgan dollar', MORGAN, 'dollar'],
    ['Lincoln Wheat cent with a variety', WHEAT_VDB, 'cent'],
    ['Ukrainian coin', UKRAINE, 'kopiyok'],
    ['quarter with a design variety', DELAWARE_QUARTER, 'quarter'],
  ])('repeats no word and names the denomination exactly once for the %s', (_label, coin, denominationWord) => {
    const words = titleWords(coinPageTitle(coin));

    expect(new Set(words).size).toBe(words.length);
    expect(words.filter((word) => word === denominationWord)).toHaveLength(1);
  });

  it('spells the country out for display (USA becomes United States, others as stored)', () => {
    expect(coinPageTitle(MORGAN)).toContain(' · United States · ');
    expect(coinPageTitle(MORGAN)).not.toContain('USA');
    expect(coinPageTitle(UKRAINE)).toContain(' · Ukraine · ');
  });

  it('puts the denomination after a heading that lacks it, not as its own part (key date)', () => {
    expect(coinPageTitle(FULL)).toBe('1909-S VDB 1 Cent · United States · Coin Companion');
  });

  it('follows the coin (non-key date)', () => {
    expect(coinPageTitle(PLAIN)).toBe('1984-D Type 2 1 Cent · United States · Coin Companion');
    expect(coinPageTitle(PLAIN)).not.toBe(coinPageTitle(FULL));
  });

  it('drops an unknown country or denomination with its separator', () => {
    expect(coinPageTitle(makeCoin({ ...PLAIN, country: '' }))).toBe('1984-D Type 2 1 Cent · Coin Companion');
    expect(coinPageTitle(makeCoin({ ...PLAIN, denomination: '' }))).toBe(
      '1984-D Type 2 · United States · Coin Companion',
    );
    expect(coinPageTitle(makeCoin({ ...PLAIN, country: '  ', denomination: '' }))).toBe(
      '1984-D Type 2 · Coin Companion',
    );
  });

  it('trims the country and the denomination', () => {
    expect(coinPageTitle(makeCoin({ ...PLAIN, country: ' United States ', denomination: ' 1 Cent ' }))).toBe(
      '1984-D Type 2 1 Cent · United States · Coin Companion',
    );
    expect(coinPageTitle(makeCoin({ ...PLAIN, country: ' USA ' }))).toBe(
      '1984-D Type 2 1 Cent · United States · Coin Companion',
    );
  });

  it('keeps the country even when the collector name already contains it', () => {
    const coin = makeCoin({ ...PLAIN, country: 'Ukraine', variety: 'Ukraine Jubilee' });
    const title = coinPageTitle(coin);

    expect(title).toContain(' · Ukraine · ');
  });
});

describe('coinPageDescription', () => {
  it('lists mintage, composition and diameter when known', () => {
    expect(coinPageDescription(FULL)).toBe(
      '1909-S VDB, United States, 1 Cent. Mintage: 484,000. Composition: Bronze. Diameter: 19.05 mm.',
    );
  });

  it('has only the first sentence when nothing else is known, with no null or undefined text', () => {
    const text = coinPageDescription(PLAIN);
    expect(text).toBe('1984-D Type 2, United States, 1 Cent.');
    expect(text).not.toMatch(/null|undefined|Mintage|Composition|Diameter/);
  });

  it('keeps the stored country and the plain heading (unchanged by the title rules)', () => {
    expect(coinPageDescription(MORGAN)).toBe('1878-CC Morgan Dollar, USA, Dollar.');
  });

  it.each([
    ['mintage', { mintage: 1234567 }, '1984-D Type 2, United States, 1 Cent. Mintage: 1,234,567.'],
    ['composition', { material: 'Copper-nickel' }, '1984-D Type 2, United States, 1 Cent. Composition: Copper-nickel.'],
    ['diameter', { diameterMm: 24.26 }, '1984-D Type 2, United States, 1 Cent. Diameter: 24.26 mm.'],
  ])('adds only the %s sentence when only that is known', (_label, extra, expected) => {
    expect(coinPageDescription({ ...PLAIN, ...extra })).toBe(expected);
  });

  it('omits a blank composition and the weight and thickness', () => {
    const text = coinPageDescription({ ...PLAIN, material: '   ', weightG: 3.11, thicknessMm: 1.55 });
    expect(text).toBe('1984-D Type 2, United States, 1 Cent.');
  });

  it('drops an unknown country from the first sentence', () => {
    expect(coinPageDescription({ ...PLAIN, country: '' })).toBe('1984-D Type 2, 1 Cent.');
  });
});

describe('hasLicensedImage', () => {
  it('needs both a non-empty URL and a non-empty license on the photo', () => {
    expect(hasLicensedImage({ url: IMAGE, source: 'Commons', license: 'CC BY-SA 4.0' })).toBe(true);
    expect(hasLicensedImage({ url: IMAGE, source: 'Commons', license: null })).toBe(false);
    expect(hasLicensedImage({ url: IMAGE, source: 'Commons', license: '   ' })).toBe(false);
    expect(hasLicensedImage({ url: '  ', source: 'Commons', license: 'CC BY-SA 4.0' })).toBe(false);
    expect(hasLicensedImage({ url: '', source: null, license: 'CC BY-SA 4.0' })).toBe(false);
  });

  it('is false for no photo', () => {
    expect(hasLicensedImage(null)).toBe(false);
  });

  it('does not need a source', () => {
    expect(hasLicensedImage({ url: IMAGE, source: null, license: 'CC0' })).toBe(true);
  });
});

describe('getSeoImage (R8)', () => {
  const licensed = (url: string) => ({ source: 'Commons', license: 'CC BY-SA 4.0', url });

  it('is null for a coin with no photo', () => {
    expect(getSeoImage(makeCoin())).toBeNull();
  });

  it('uses the shown side own licensed photo with a summary card', () => {
    const coin = makeCoin({
      obverseImageUrl: IMAGE,
      obverseImageSource: licensed(IMAGE).source,
      obverseImageLicense: licensed(IMAGE).license,
    });
    expect(getSeoImage(coin)).toEqual({ url: IMAGE, card: 'summary' });
  });

  it('follows the shown side: a reverse default uses the reverse photo even when the obverse has one', () => {
    const both = {
      obverseImageUrl: IMAGE,
      obverseImageSource: 'Commons',
      obverseImageLicense: 'CC BY-SA 4.0',
      reverseImageUrl: REVERSE_IMAGE,
      reverseImageSource: 'Commons',
      reverseImageLicense: 'CC BY-SA 4.0',
    };
    expect(getSeoImage(makeCoin({ ...both, defaultSide: 'reverse' }))).toEqual({ url: REVERSE_IMAGE, card: 'summary' });
    expect(getSeoImage(makeCoin({ ...both, defaultSide: 'obverse' }))).toEqual({ url: IMAGE, card: 'summary' });
  });

  it('falls back to the other side licensed photo when the shown side photo is not licensed', () => {
    const coin = makeCoin({
      defaultSide: 'obverse',
      obverseImageUrl: IMAGE,
      obverseImageSource: 'Somewhere',
      obverseImageLicense: null,
      reverseImageUrl: REVERSE_IMAGE,
      reverseImageSource: 'Commons',
      reverseImageLicense: 'CC BY-SA 4.0',
    });
    expect(getSeoImage(coin)).toEqual({ url: REVERSE_IMAGE, card: 'summary' });
  });

  it('is null when no per-side photo is licensed', () => {
    const coin = makeCoin({
      obverseImageUrl: IMAGE,
      obverseImageLicense: null,
      reverseImageUrl: REVERSE_IMAGE,
      reverseImageLicense: '  ',
    });
    expect(getSeoImage(coin)).toBeNull();
  });

  it('uses a licensed combined photo whole, with the large card', () => {
    const coin = makeCoin({
      combinedImageUrl: COMBINED_IMAGE,
      combinedImageSource: 'Mint',
      combinedImageLicense: 'PD',
    });
    expect(getSeoImage(coin)).toEqual({ url: COMBINED_IMAGE, card: 'summary_large_image' });
  });

  it('is null for a combined photo without a license', () => {
    expect(getSeoImage(makeCoin({ combinedImageUrl: COMBINED_IMAGE, combinedImageLicense: null }))).toBeNull();
  });

  it('trims the URL', () => {
    const coin = makeCoin({ obverseImageUrl: `  ${IMAGE} `, obverseImageLicense: 'CC0' });
    expect(getSeoImage(coin)?.url).toBe(IMAGE);
  });

  it('does not depend on a load failure: it only reads the data', () => {
    const coin = makeCoin({ reverseImageUrl: REVERSE_IMAGE, reverseImageLicense: 'CC0', defaultSide: 'obverse' });
    expect(getSeoImage(coin)).toEqual({ url: REVERSE_IMAGE, card: 'summary' });
  });
});

describe('default social images', () => {
  it('are built from the origin', () => {
    expect(defaultOpenGraphImage(ORIGIN)).toEqual({
      url: `${ORIGIN}/opengraph-image.png`,
      width: 1200,
      height: 630,
      alt: SOCIAL_IMAGE_ALT,
    });
    expect(defaultTwitterImage(ORIGIN)).toEqual({ url: `${ORIGIN}/twitter-image.png`, alt: SOCIAL_IMAGE_ALT });
    expect(defaultOpenGraphImage('https://other.example').url).toBe('https://other.example/opengraph-image.png');
  });
});

describe('coinPageMetadata with a coin', () => {
  it('has the title, description and the absolute canonical URL', () => {
    const meta = coinPageMetadata(ID, FULL, ORIGIN);

    expect(meta.title).toBe(coinPageTitle(FULL));
    expect(meta.title).toBe('1909-S VDB 1 Cent · United States · Coin Companion');
    expect(meta.description).toBe(coinPageDescription(FULL));
    expect(meta.alternates?.canonical).toBe(`${ORIGIN}/catalog/${ID}`);
  });

  it('uses the same title in og:title and twitter:title as in the page title, for each fixture coin', () => {
    for (const coin of [MORGAN, WHEAT_VDB, UKRAINE, DELAWARE_QUARTER]) {
      const meta = coinPageMetadata(ID, coin, ORIGIN);

      expect(meta.title).toBe(coinPageTitle(coin));
      expect(meta.openGraph?.title).toBe(coinPageTitle(coin));
      expect(meta.twitter?.title).toBe(coinPageTitle(coin));
    }
    expect(coinPageMetadata(ID, MORGAN, ORIGIN).openGraph?.title).not.toBe(
      coinPageMetadata(ID, UKRAINE, ORIGIN).openGraph?.title,
    );
  });

  it('uses the coin image and a summary card when the image is licensed', () => {
    const meta = coinPageMetadata(ID, FULL, ORIGIN);

    expect(meta.openGraph).toEqual({
      title: coinPageTitle(FULL),
      description: coinPageDescription(FULL),
      url: `${ORIGIN}/catalog/${ID}`,
      type: 'website',
      images: [{ url: IMAGE, alt: '1909-S VDB' }],
    });
    expect(meta.twitter).toEqual({
      card: 'summary',
      title: coinPageTitle(FULL),
      description: coinPageDescription(FULL),
      images: [{ url: IMAGE, alt: '1909-S VDB' }],
    });
  });

  it('trims the image URL', () => {
    const meta = coinPageMetadata(ID, { ...FULL, obverseImageUrl: `  ${IMAGE} ` }, ORIGIN);

    expect(meta.openGraph).toMatchObject({ images: [{ url: IMAGE }] });
  });

  it('uses the shown side photo: the reverse for a reverse-default coin', () => {
    const coin = makeCoin({
      defaultSide: 'reverse',
      obverseImageUrl: IMAGE,
      obverseImageLicense: 'CC BY-SA 4.0',
      reverseImageUrl: REVERSE_IMAGE,
      reverseImageLicense: 'CC BY-SA 4.0',
    });
    const meta = coinPageMetadata(ID, coin, ORIGIN);

    expect(meta.openGraph).toMatchObject({ images: [{ url: REVERSE_IMAGE }] });
    expect(meta.twitter).toMatchObject({ card: 'summary', images: [{ url: REVERSE_IMAGE }] });
    expect(JSON.stringify(meta)).not.toContain(IMAGE);
  });

  it('uses the whole combined photo with the large card when it is the only licensed photo', () => {
    const coin = makeCoin({
      combinedImageUrl: COMBINED_IMAGE,
      combinedImageSource: 'Mint',
      combinedImageLicense: 'PD',
    });
    const meta = coinPageMetadata(ID, coin, ORIGIN);

    expect(meta.openGraph).toMatchObject({ images: [{ url: COMBINED_IMAGE, alt: '1909-S VDB' }] });
    expect(meta.twitter).toMatchObject({
      card: 'summary_large_image',
      images: [{ url: COMBINED_IMAGE, alt: '1909-S VDB' }],
    });
  });

  it.each([
    ['no image', makeCoin()],
    [
      'an image without a license',
      makeCoin({ obverseImageUrl: IMAGE, obverseImageSource: 'Somewhere', obverseImageLicense: null }),
    ],
  ])('uses the site default images and a large card with %s', (_label, coin) => {
    const meta = coinPageMetadata(ID, coin, ORIGIN);

    expect(meta.openGraph).toMatchObject({ images: [defaultOpenGraphImage(ORIGIN)] });
    expect(meta.twitter).toEqual({
      card: 'summary_large_image',
      title: coinPageTitle(coin),
      description: coinPageDescription(coin),
      images: [defaultTwitterImage(ORIGIN)],
    });
    expect(JSON.stringify(meta)).not.toContain(IMAGE);
  });

  it('has no robots key unless asked', () => {
    expect(coinPageMetadata(ID, FULL, ORIGIN)).not.toHaveProperty('robots');
    expect(coinPageMetadata(ID, FULL, ORIGIN, {})).not.toHaveProperty('robots');
    expect(coinPageMetadata(ID, FULL, ORIGIN, { noindex: false })).not.toHaveProperty('robots');
  });

  it('adds noindex,nofollow when asked', () => {
    expect(coinPageMetadata(ID, FULL, ORIGIN, { noindex: true }).robots).toEqual({ index: false, follow: false });
  });

  it('follows the id and the origin, and encodes the id', () => {
    expect(coinPageMetadata('a b', FULL, 'https://other.example').alternates?.canonical).toBe(
      'https://other.example/catalog/a%20b',
    );
  });
});

describe('coinPageMetadata without a coin (fallback)', () => {
  it('has the fixed title and description, the canonical URL and the default images', () => {
    const meta = coinPageMetadata(ID, null, ORIGIN);

    expect(meta.title).toBe(COIN_FALLBACK_TITLE);
    expect(meta.description).toBe(COIN_FALLBACK_DESCRIPTION);
    expect(meta.alternates?.canonical).toBe(`${ORIGIN}/catalog/${ID}`);
    expect(meta.openGraph).toEqual({
      title: COIN_FALLBACK_TITLE,
      description: COIN_FALLBACK_DESCRIPTION,
      url: `${ORIGIN}/catalog/${ID}`,
      type: 'website',
      images: [defaultOpenGraphImage(ORIGIN)],
    });
    expect(meta.twitter).toEqual({
      card: 'summary_large_image',
      title: COIN_FALLBACK_TITLE,
      description: COIN_FALLBACK_DESCRIPTION,
      images: [defaultTwitterImage(ORIGIN)],
    });
    expect(meta).not.toHaveProperty('robots');
  });

  it('adds noindex,nofollow when asked', () => {
    expect(coinPageMetadata(ID, null, ORIGIN, { noindex: true }).robots).toEqual({ index: false, follow: false });
  });
});

describe('catalogPageMetadata', () => {
  const plain = catalogPageMetadata(EMPTY_CATALOG_VIEW_STATE, ORIGIN);

  it('is indexable with a self canonical for the plain catalog', () => {
    expect(plain.title).toBe(CATALOG_TITLE);
    expect(plain.description).toBe(CATALOG_DESCRIPTION);
    expect(plain.alternates?.canonical).toBe(`${ORIGIN}/catalog`);
    expect(plain).not.toHaveProperty('robots');
  });

  it('repeats the title, description, URL and the default images in Open Graph and Twitter', () => {
    expect(plain.openGraph).toEqual({
      title: CATALOG_TITLE,
      description: CATALOG_DESCRIPTION,
      url: `${ORIGIN}/catalog`,
      type: 'website',
      images: [defaultOpenGraphImage(ORIGIN)],
    });
    expect(plain.twitter).toEqual({
      card: 'summary_large_image',
      title: CATALOG_TITLE,
      description: CATALOG_DESCRIPTION,
      images: [defaultTwitterImage(ORIGIN)],
    });
  });

  it.each([
    ['a country', { country: 'USA' }, '?country=USA'],
    ['a denomination', { denominations: ['1 Cent'] }, '?denomination=1+Cent'],
    ['two denominations', { denominations: ['1 Cent', '5 Cents'] }, '?denomination=1+Cent&denomination=5+Cents'],
    ['a search term', { name: 'wheat' }, '?name=wheat'],
    ['a year', { yearMin: 1900 }, '?yearMin=1900'],
    ['key dates only', { keyDateOnly: true }, '?keyDateOnly=true'],
    ['a non-default sort', { sort: 'year_desc' as const }, '?sort=year_desc'],
    ['page 2', { page: 2 }, '?page=2'],
    ['several filters', { country: 'USA', denominations: ['1 Cent'], page: 2 }, '?country=USA&denomination=1+Cent&page=2'],
  ])('is noindex,follow with its own URL as the canonical for %s', (_label, change, query) => {
    const meta = catalogPageMetadata({ ...EMPTY_CATALOG_VIEW_STATE, ...change }, ORIGIN);

    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.alternates?.canonical).toBe(`${ORIGIN}/catalog${query}`);
    expect(meta.alternates?.canonical).not.toBe(`${ORIGIN}/catalog`);
    expect(meta.openGraph).toMatchObject({ url: `${ORIGIN}/catalog${query}` });
    expect(meta.title).toBe(CATALOG_TITLE);
  });

  it('gives two different filtered views two different canonicals', () => {
    const usa = catalogPageMetadata({ ...EMPTY_CATALOG_VIEW_STATE, country: 'USA' }, ORIGIN);
    const ukraine = catalogPageMetadata({ ...EMPTY_CATALOG_VIEW_STATE, country: 'Ukraine' }, ORIGIN);

    expect(usa.alternates?.canonical).toBe(`${ORIGIN}/catalog?country=USA`);
    expect(ukraine.alternates?.canonical).toBe(`${ORIGIN}/catalog?country=Ukraine`);
  });

  it('drops unknown query keys from the self canonical', () => {
    const state = parseCatalogSearchParams(new URLSearchParams('country=USA&utm_source=x'));
    const meta = catalogPageMetadata(state, ORIGIN);

    expect(meta.alternates?.canonical).toBe(`${ORIGIN}/catalog?country=USA`);
    expect(meta.robots).toEqual({ index: false, follow: true });
  });

  it('puts the origin it is given into a filtered canonical and og:url', () => {
    const meta = catalogPageMetadata({ ...EMPTY_CATALOG_VIEW_STATE, country: 'USA' }, 'https://other.example');

    expect(meta.alternates?.canonical).toBe('https://other.example/catalog?country=USA');
    expect(meta.openGraph).toMatchObject({ url: 'https://other.example/catalog?country=USA' });
  });

  it.each([['utm_source=x'], ['sort=bogus'], ['page=1'], ['sort=year_asc'], ['country=']])(
    'stays indexable with the plain canonical for ?%s',
    (query) => {
      const meta = catalogPageMetadata(parseCatalogSearchParams(new URLSearchParams(query)), ORIGIN);

      expect(meta).not.toHaveProperty('robots');
      expect(meta.alternates?.canonical).toBe(`${ORIGIN}/catalog`);
      expect(meta.openGraph).toMatchObject({ url: `${ORIGIN}/catalog` });
    },
  );

  it('uses the origin it is given', () => {
    expect(catalogPageMetadata(EMPTY_CATALOG_VIEW_STATE, 'https://other.example').alternates?.canonical).toBe(
      'https://other.example/catalog',
    );
  });
});

describe('coinBreadcrumb', () => {
  it('is Catalog > country > denomination > coin with site-relative paths', () => {
    expect(coinBreadcrumb(FULL)).toEqual([
      { name: 'Catalog', path: '/catalog' },
      { name: 'United States', path: '/catalog?country=United+States' },
      { name: '1 Cent', path: '/catalog?country=United+States&denomination=1+Cent' },
      { name: '1909-S VDB 1 Cent', path: `/catalog/${ID}` },
    ]);
  });

  it('names the last crumb with coinPageName and keeps the stored country and the denomination crumb', () => {
    const crumbs = coinBreadcrumb(MORGAN);

    expect(crumbs.map((c) => c.name)).toEqual(['Catalog', 'USA', 'Dollar', '1878-CC Morgan Dollar']);
    expect(crumbs.at(-1)?.name).toBe(coinPageName(MORGAN));
    expect(coinBreadcrumb(UKRAINE).at(-1)?.name).toBe('1992 25 Kopiyok');
    expect(coinBreadcrumb(UKRAINE).at(-1)?.name).not.toBe(crumbs.at(-1)?.name);
  });

  it('omits the country and denomination crumbs without a country', () => {
    expect(coinBreadcrumb(makeCoin({ country: '' }))).toEqual([
      { name: 'Catalog', path: '/catalog' },
      { name: '1909-S VDB 1 Cent', path: `/catalog/${ID}` },
    ]);
    expect(coinBreadcrumb(makeCoin({ country: '   ' }))).toHaveLength(2);
  });

  it('omits only the denomination crumb without a denomination', () => {
    const coin = makeCoin({ denomination: '  ' });
    const crumbs = coinBreadcrumb(coin);

    expect(crumbs.map((c) => c.name)).toEqual(['Catalog', 'United States', coinPageName(coin)]);
    expect(crumbs.at(-1)?.name).toBe(coinPageHeading(coin));
  });

  it('trims the country and denomination values', () => {
    const crumbs = coinBreadcrumb(makeCoin({ country: ' United States ', denomination: ' 1 Cent ' }));

    expect(crumbs[1]).toEqual({ name: 'United States', path: '/catalog?country=United+States' });
    expect(crumbs[2]).toEqual({ name: '1 Cent', path: '/catalog?country=United+States&denomination=1+Cent' });
  });

  it('encodes the coin id in the last path', () => {
    expect(coinBreadcrumb(makeCoin({ id: 'a b' })).at(-1)?.path).toBe('/catalog/a%20b');
  });

  it('turns into absolute, gap-free positions through buildBreadcrumbJsonLd', () => {
    const json = buildBreadcrumbJsonLd(coinBreadcrumb(makeCoin({ country: '' })), ORIGIN) as {
      itemListElement: { position: number; name: string; item: string }[];
    };

    expect(json.itemListElement.map((e) => e.position)).toEqual([1, 2]);
    expect(json.itemListElement.map((e) => e.item)).toEqual([`${ORIGIN}/catalog`, `${ORIGIN}/catalog/${ID}`]);
  });
});

describe('buildCoinThingJsonLd', () => {
  it('is a Thing with name, url, image and every known property in order', () => {
    expect(buildCoinThingJsonLd(FULL, ORIGIN)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Thing',
      name: '1909-S VDB 1 Cent',
      url: `${ORIGIN}/catalog/${ID}`,
      image: IMAGE,
      additionalProperty: [
        { '@type': 'PropertyValue', name: 'Year', value: 1909 },
        { '@type': 'PropertyValue', name: 'Mint mark', value: 'S' },
        { '@type': 'PropertyValue', name: 'Variety', value: 'VDB' },
        { '@type': 'PropertyValue', name: 'Mintage', value: 484000 },
        { '@type': 'PropertyValue', name: 'Composition', value: 'Bronze' },
        { '@type': 'PropertyValue', name: 'Diameter', value: 19.05, unitCode: 'MMT', unitText: 'mm' },
        { '@type': 'PropertyValue', name: 'Weight', value: 3.11, unitCode: 'GRM', unitText: 'g' },
      ],
    });
  });

  it('names the coin with coinPageName, without repeating the denomination', () => {
    const name = (coin: CatalogCoin) => (buildCoinThingJsonLd(coin, ORIGIN) as { name: string }).name;

    expect(name(FULL)).toBe(coinPageName(FULL));
    expect(name(FULL)).toContain('VDB');
    expect(name(MORGAN)).toBe('1878-CC Morgan Dollar');
    expect(name(UKRAINE)).toBe('1992 25 Kopiyok');
    expect(name(DELAWARE_QUARTER)).toBe('1999-P Delaware Quarter');
    expect(name(MORGAN)).not.toBe(name(UKRAINE));
  });

  it('keeps only the year for a coin with nothing else known, and has no image key', () => {
    const json = buildCoinThingJsonLd(makeCoin({ year: 1984, mintMark: '', variety: '' }), ORIGIN) as {
      additionalProperty: unknown[];
    };

    expect(json.additionalProperty).toEqual([{ '@type': 'PropertyValue', name: 'Year', value: 1984 }]);
    expect(json).not.toHaveProperty('image');
  });

  it('has no image key when the image is not licensed', () => {
    expect(buildCoinThingJsonLd(makeCoin({ obverseImageUrl: IMAGE }), ORIGIN)).not.toHaveProperty('image');
  });

  it('uses the same image URL as the social image: the shown side, the other side, or the combined photo', () => {
    const reverseDefault = makeCoin({
      defaultSide: 'reverse',
      obverseImageUrl: IMAGE,
      obverseImageLicense: 'CC0',
      reverseImageUrl: REVERSE_IMAGE,
      reverseImageLicense: 'CC0',
    });
    expect(buildCoinThingJsonLd(reverseDefault, ORIGIN)).toMatchObject({ image: REVERSE_IMAGE });

    const otherSide = makeCoin({
      defaultSide: 'obverse',
      obverseImageUrl: IMAGE,
      obverseImageLicense: null,
      reverseImageUrl: REVERSE_IMAGE,
      reverseImageLicense: 'CC0',
    });
    expect(buildCoinThingJsonLd(otherSide, ORIGIN)).toMatchObject({ image: REVERSE_IMAGE });

    const combined = makeCoin({ combinedImageUrl: COMBINED_IMAGE, combinedImageLicense: 'PD' });
    expect(buildCoinThingJsonLd(combined, ORIGIN)).toMatchObject({ image: COMBINED_IMAGE });
  });

  it('leaves out blank text values and the thickness', () => {
    const json = buildCoinThingJsonLd(makeCoin({ mintMark: ' ', variety: '  ', material: ' ', thicknessMm: 1.55 }), ORIGIN) as {
      additionalProperty: { name: string }[];
    };

    expect(json.additionalProperty.map((p) => p.name)).toEqual(['Year']);
  });

  it('includes a property only when it is known (different coins, different lists)', () => {
    const names = (coin: CatalogCoin) =>
      (buildCoinThingJsonLd(coin, ORIGIN) as { additionalProperty: { name: string }[] }).additionalProperty.map(
        (p) => p.name,
      );

    expect(names(makeCoin({ mintage: 5 }))).toEqual(['Year', 'Mint mark', 'Variety', 'Mintage']);
    expect(names(makeCoin({ weightG: 2.5, material: 'Silver' }))).toEqual([
      'Year',
      'Mint mark',
      'Variety',
      'Composition',
      'Weight',
    ]);
  });

  it('builds the URL from the origin', () => {
    expect(buildCoinThingJsonLd(FULL, 'https://other.example')).toMatchObject({
      url: `https://other.example/catalog/${ID}`,
    });
  });

  it('carries no offers, ratings, reviews or Product type', () => {
    const text = JSON.stringify([buildCoinThingJsonLd(FULL, ORIGIN), buildBreadcrumbJsonLd(coinBreadcrumb(FULL), ORIGIN)]);

    expect(text).not.toMatch(/Product|offers|aggregateRating|review/i);
  });
});
