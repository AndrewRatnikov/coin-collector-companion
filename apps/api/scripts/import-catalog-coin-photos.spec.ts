/**
 * Tests for: catalog import of per-side and combined photos and defaultSide
 * Contract source: runs/run_20261203_215929/plan.md § Interface Contract → Catalog import
 * Covers criteria: #1 (import rejects per-side plus combined), #2 (legacy image classified like detectSide),
 *                  #4 (defaultSide from file with per-coin override), #5 (licence gate unchanged)
 *
 * CONTRACT_GAPS: none
 *
 * Pure functions only: no network, no database.
 */

import {
  FixtureImageError,
  commonsFileName,
  legacyImageSide,
  toCoinImageFields,
  toDefaultSide,
  toImageFields,
} from '../../../scripts/import-catalog/lib/image';
import { detectSide } from '../../../scripts/import-catalog/lib/image-match';
import type { RawCoinEntry, RawFixtureFile } from '../../../scripts/import-catalog/lib/types';

const THUMB = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1';

function cleared(url: string, source = 'Wikimedia Commons', license = 'Public domain') {
  return { url, source, license, copyrighted: false };
}

function entry(over: Partial<RawCoinEntry> = {}): RawCoinEntry {
  return { year: 1909, mintMark: 'S', variety: 'VDB', ...over };
}

function file(over: Partial<RawFixtureFile> = {}): RawFixtureFile {
  return { country: 'USA', denomination: 'Cent', name: 'Lincoln Wheat Cent', coins: [], ...over };
}

describe('toImageFields (licence gate, unchanged)', () => {
  it('passes an image that is not copyrighted', () => {
    expect(toImageFields(cleared('https://example.org/a.jpg'))).toEqual({
      imageUrl: 'https://example.org/a.jpg',
      imageSource: 'Wikimedia Commons',
      imageLicense: 'Public domain',
    });
  });

  it('passes an image that needs no attribution', () => {
    const fields = toImageFields({ url: 'https://example.org/b.jpg', attributionRequired: false });
    expect(fields.imageUrl).toBe('https://example.org/b.jpg');
    expect(fields.imageSource).toBeNull();
  });

  it('drops an image that is neither cleared route', () => {
    expect(toImageFields({ url: 'https://example.org/c.jpg', copyrighted: true })).toEqual({
      imageUrl: null,
      imageSource: null,
      imageLicense: null,
    });
    expect(toImageFields(null).imageUrl).toBeNull();
  });
});

describe('commonsFileName', () => {
  it('takes the last path segment of a Commons thumbnail URL', () => {
    expect(commonsFileName(`${THUMB}/US_Cent_1909_obverse.jpg/500px-US_Cent_1909_obverse.jpg`)).toBe(
      '500px-US_Cent_1909_obverse.jpg',
    );
  });

  it('strips the query and the fragment before taking the segment', () => {
    expect(commonsFileName(`${THUMB}/Coin.jpg/500px-Coin.jpg?download=1#top`)).toBe('500px-Coin.jpg');
  });

  it('percent-decodes the segment', () => {
    expect(commonsFileName(`${THUMB}/x/500px-Coin%20Two.jpg`)).toBe('500px-Coin Two.jpg');
    expect(commonsFileName(`${THUMB}/x/500px-%D0%90%D0%B2%D0%B5%D1%80%D1%81.jpg`)).toBe('500px-Аверс.jpg');
  });

  it('keeps the raw segment when it cannot be decoded', () => {
    expect(commonsFileName(`${THUMB}/x/500px-100%_pure.jpg`)).toBe('500px-100%_pure.jpg');
  });
});

describe('legacyImageSide (R6)', () => {
  it.each([
    ['an obverse word', `${THUMB}/x/500px-US_Cent_1909_obverse.jpg`, 'obverse'],
    ['the short obverse word', `${THUMB}/x/500px-Coin_obv.jpg`, 'obverse'],
    ['a Cyrillic obverse word, percent-encoded', `${THUMB}/x/500px-%D0%90%D0%B2%D0%B5%D1%80%D1%81_%D0%BC%D0%BE%D0%BD%D0%B5%D1%82%D0%B8_2022.jpg`, 'obverse'],
    ['a reverse word', `${THUMB}/x/500px-US_Cent_1909_reverse.jpg`, 'reverse'],
    ['both words', `${THUMB}/x/500px-Coin_obverse_and_reverse.jpg`, 'reverse'],
    ['neither word', `${THUMB}/x/500px-Lincoln_cent.jpg`, 'reverse'],
  ] as const)('classes a file with %s as %s', (_label, url, side) => {
    expect(legacyImageSide(url)).toBe(side);
  });

  it('agrees with detectSide: obverse only when detectSide says obverse', () => {
    const urls = [
      `${THUMB}/x/500px-A_obverse.jpg`,
      `${THUMB}/x/500px-A_reverse.jpg`,
      `${THUMB}/x/500px-A_obverse_reverse.jpg`,
      `${THUMB}/x/500px-A.jpg`,
    ];
    for (const url of urls) {
      const expected = detectSide(commonsFileName(url)) === 'obverse' ? 'obverse' : 'reverse';
      expect(legacyImageSide(url)).toBe(expected);
    }
  });
});

describe('toCoinImageFields', () => {
  it('returns all fourteen photo fields empty, half left, for an entry without photos', () => {
    expect(toCoinImageFields(entry())).toEqual({
      obverseImageUrl: null,
      obverseImageSource: null,
      obverseImageLicense: null,
      reverseImageUrl: null,
      reverseImageSource: null,
      reverseImageLicense: null,
      obverseImageYear: null,
      obverseImageMintMark: null,
      reverseImageYear: null,
      reverseImageMintMark: null,
      combinedImageUrl: null,
      combinedImageSource: null,
      combinedImageLicense: null,
      combinedObverseHalf: 'left',
    });
  });

  it('writes an obverse and a reverse image to their own columns', () => {
    const fields = toCoinImageFields(
      entry({
        obverseImage: cleared('https://example.org/o.jpg', 'Src O', 'PD O'),
        reverseImage: cleared('https://example.org/r.jpg', 'Src R', 'PD R'),
      }),
    );
    expect(fields.obverseImageUrl).toBe('https://example.org/o.jpg');
    expect(fields.obverseImageSource).toBe('Src O');
    expect(fields.obverseImageLicense).toBe('PD O');
    expect(fields.reverseImageUrl).toBe('https://example.org/r.jpg');
    expect(fields.reverseImageSource).toBe('Src R');
    expect(fields.reverseImageLicense).toBe('PD R');
    expect(fields.combinedImageUrl).toBeNull();
  });

  it('writes only the side that is given', () => {
    const fields = toCoinImageFields(entry({ reverseImage: cleared('https://example.org/r.jpg') }));
    expect(fields.reverseImageUrl).toBe('https://example.org/r.jpg');
    expect(fields.obverseImageUrl).toBeNull();
  });

  it('writes a combined image with the obverse half it names, and left by default', () => {
    const right = toCoinImageFields(
      entry({ combinedImage: { ...cleared('https://example.org/both.jpg', 'Src C', 'PD C'), obverseHalf: 'right' } }),
    );
    expect(right.combinedImageUrl).toBe('https://example.org/both.jpg');
    expect(right.combinedImageSource).toBe('Src C');
    expect(right.combinedImageLicense).toBe('PD C');
    expect(right.combinedObverseHalf).toBe('right');
    expect(right.obverseImageUrl).toBeNull();
    expect(right.reverseImageUrl).toBeNull();

    const left = toCoinImageFields(entry({ combinedImage: cleared('https://example.org/both.jpg') }));
    expect(left.combinedObverseHalf).toBe('left');
  });

  it('passes every photo through the licence gate (R7)', () => {
    const fields = toCoinImageFields(
      entry({
        obverseImage: { url: 'https://example.org/o.jpg', copyrighted: true },
        reverseImage: cleared('https://example.org/r.jpg'),
      }),
    );
    expect(fields.obverseImageUrl).toBeNull();
    expect(fields.obverseImageSource).toBeNull();
    expect(fields.reverseImageUrl).toBe('https://example.org/r.jpg');

    const combined = toCoinImageFields(
      entry({ combinedImage: { url: 'https://example.org/both.jpg', copyrighted: true, obverseHalf: 'right' } }),
    );
    expect(combined.combinedImageUrl).toBeNull();
    expect(combined.combinedObverseHalf).toBe('left');
  });

  it('files a legacy image under the side its file name says (R6)', () => {
    const obverse = toCoinImageFields(entry({ image: cleared(`${THUMB}/x/500px-Coin_obverse.jpg`, 'Src', 'PD') }));
    expect(obverse.obverseImageUrl).toBe(`${THUMB}/x/500px-Coin_obverse.jpg`);
    expect(obverse.obverseImageSource).toBe('Src');
    expect(obverse.obverseImageLicense).toBe('PD');
    expect(obverse.reverseImageUrl).toBeNull();
    expect(obverse.combinedImageUrl).toBeNull();

    const reverse = toCoinImageFields(entry({ image: cleared(`${THUMB}/x/500px-Coin_reverse.jpg`) }));
    expect(reverse.reverseImageUrl).toBe(`${THUMB}/x/500px-Coin_reverse.jpg`);
    expect(reverse.obverseImageUrl).toBeNull();

    const unknown = toCoinImageFields(entry({ image: cleared(`${THUMB}/x/500px-Coin.jpg`) }));
    expect(unknown.reverseImageUrl).toBe(`${THUMB}/x/500px-Coin.jpg`);
    expect(unknown.obverseImageUrl).toBeNull();
  });

  it('never makes a legacy image a combined photo', () => {
    const both = toCoinImageFields(entry({ image: cleared(`${THUMB}/x/500px-Coin_obverse_and_reverse.jpg`) }));
    expect(both.combinedImageUrl).toBeNull();
    expect(both.reverseImageUrl).not.toBeNull();
  });

  it('rejects a combined image together with an obverse image (R1), naming the coin', () => {
    const bad = entry({
      year: 1943,
      mintMark: 'D',
      variety: 'Steel',
      combinedImage: cleared('https://example.org/both.jpg'),
      obverseImage: cleared('https://example.org/o.jpg'),
    });
    expect(() => toCoinImageFields(bad)).toThrow(FixtureImageError);
    expect(() => toCoinImageFields(bad)).toThrow(/1943/);
    expect(() => toCoinImageFields(bad)).toThrow(/D/);
    expect(() => toCoinImageFields(bad)).toThrow(/Steel/);
  });

  it('rejects a combined image together with a reverse image', () => {
    expect(() =>
      toCoinImageFields(
        entry({ combinedImage: cleared('https://example.org/both.jpg'), reverseImage: cleared('https://example.org/r.jpg') }),
      ),
    ).toThrow(FixtureImageError);
  });

  it('rejects a legacy image together with any of the three new keys', () => {
    const legacy = cleared(`${THUMB}/x/500px-Coin.jpg`);
    expect(() => toCoinImageFields(entry({ image: legacy, obverseImage: cleared('https://example.org/o.jpg') }))).toThrow(
      FixtureImageError,
    );
    expect(() => toCoinImageFields(entry({ image: legacy, reverseImage: cleared('https://example.org/r.jpg') }))).toThrow(
      FixtureImageError,
    );
    expect(() => toCoinImageFields(entry({ image: legacy, combinedImage: cleared('https://example.org/c.jpg') }))).toThrow(
      FixtureImageError,
    );
  });

  it('FixtureImageError is an Error', () => {
    expect(new FixtureImageError('x')).toBeInstanceOf(Error);
  });
});

describe('toDefaultSide (R4)', () => {
  it('is obverse when neither the file nor the entry says', () => {
    expect(toDefaultSide(file(), entry())).toBe('obverse');
  });

  it('takes the file-level value', () => {
    expect(toDefaultSide(file({ defaultSide: 'reverse' }), entry())).toBe('reverse');
    expect(toDefaultSide(file({ defaultSide: 'obverse' }), entry())).toBe('obverse');
  });

  it('lets the entry override the file in both directions', () => {
    expect(toDefaultSide(file({ defaultSide: 'reverse' }), entry({ defaultSide: 'obverse' }))).toBe('obverse');
    expect(toDefaultSide(file({ defaultSide: 'obverse' }), entry({ defaultSide: 'reverse' }))).toBe('reverse');
    expect(toDefaultSide(file(), entry({ defaultSide: 'reverse' }))).toBe('reverse');
  });

  it('throws FixtureImageError on any other value', () => {
    const badFile = { ...file(), defaultSide: 'sideways' } as unknown as RawFixtureFile;
    expect(() => toDefaultSide(badFile, entry())).toThrow(FixtureImageError);
    const badEntry = { ...entry(), defaultSide: 'both' } as unknown as RawCoinEntry;
    expect(() => toDefaultSide(file(), badEntry)).toThrow(FixtureImageError);
  });
});
