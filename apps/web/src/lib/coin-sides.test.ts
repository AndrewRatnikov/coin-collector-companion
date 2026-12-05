/**
 * Tests for: coin-sides (shown side R2, disc image R3, same source R5, captions)
 * Contract source: runs/run_20261203_215929/plan.md § Interface Contract → Function module: coin-sides.ts
 * Covers criteria: #3, #11, #13 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import { NO_COIN_PHOTOS, type CatalogCoin, type CoinSide } from '@coin-collector/shared';
import {
  getCombinedPhoto,
  getDiscImage,
  getFrontSide,
  getOtherSide,
  getShownSide,
  getSideCaption,
  getSidePhoto,
  hasSameSource,
  hasSidePhoto,
} from '@/lib/coin-sides';

function makeCoin(over: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id: 'coin-1',
    country: 'USA',
    denomination: '1 Cent',
    year: 1909,
    mintMark: 'S',
    variety: 'VDB',
    name: 'Lincoln Wheat Cent',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: 'Bronze',
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...over,
  };
}

const OBV = { obverseImageUrl: 'https://example.com/o.jpg', obverseImageSource: 'Commons', obverseImageLicense: 'CC0' };
const REV = { reverseImageUrl: 'https://example.com/r.jpg', reverseImageSource: 'Commons', reverseImageLicense: 'CC0' };
const COMB = {
  combinedImageUrl: 'https://example.com/both.jpg',
  combinedImageSource: 'Mint',
  combinedImageLicense: 'PD',
};

describe('getSidePhoto', () => {
  it('returns the side own photo with source and license', () => {
    expect(getSidePhoto(makeCoin(OBV), 'obverse')).toEqual({
      url: 'https://example.com/o.jpg',
      source: 'Commons',
      license: 'CC0',
    });
    expect(getSidePhoto(makeCoin(REV), 'reverse')?.url).toBe('https://example.com/r.jpg');
  });

  it('is null for the other side and for a coin with no photo', () => {
    expect(getSidePhoto(makeCoin(OBV), 'reverse')).toBeNull();
    expect(getSidePhoto(makeCoin(), 'obverse')).toBeNull();
  });

  it('does not count a combined photo as a side own photo', () => {
    expect(getSidePhoto(makeCoin(COMB), 'obverse')).toBeNull();
    expect(getSidePhoto(makeCoin(COMB), 'reverse')).toBeNull();
  });

  it('trims the URL and treats a blank URL as no photo', () => {
    expect(getSidePhoto(makeCoin({ ...OBV, obverseImageUrl: '  https://example.com/o.jpg ' }), 'obverse')?.url).toBe(
      'https://example.com/o.jpg',
    );
    expect(getSidePhoto(makeCoin({ ...OBV, obverseImageUrl: '   ' }), 'obverse')).toBeNull();
  });

  it('keeps a missing source and license as null', () => {
    const photo = getSidePhoto(makeCoin({ obverseImageUrl: 'https://example.com/o.jpg' }), 'obverse');
    expect(photo).toEqual({ url: 'https://example.com/o.jpg', source: null, license: null });
  });
});

describe('getCombinedPhoto', () => {
  it('returns the combined photo when the coin has no per-side photo', () => {
    expect(getCombinedPhoto(makeCoin(COMB))).toEqual({
      url: 'https://example.com/both.jpg',
      source: 'Mint',
      license: 'PD',
    });
  });

  it('is null when there is none, or only a blank URL', () => {
    expect(getCombinedPhoto(makeCoin())).toBeNull();
    expect(getCombinedPhoto(makeCoin({ ...COMB, combinedImageUrl: ' ' }))).toBeNull();
  });

  it('is ignored when the coin has a per-side photo (per-side wins)', () => {
    expect(getCombinedPhoto(makeCoin({ ...COMB, ...OBV }))).toBeNull();
    expect(getCombinedPhoto(makeCoin({ ...COMB, ...REV }))).toBeNull();
  });
});

describe('hasSidePhoto', () => {
  it('is true for the side own photo only', () => {
    expect(hasSidePhoto(makeCoin(OBV), 'obverse')).toBe(true);
    expect(hasSidePhoto(makeCoin(OBV), 'reverse')).toBe(false);
  });

  it('is true for both sides of a combined photo', () => {
    expect(hasSidePhoto(makeCoin(COMB), 'obverse')).toBe(true);
    expect(hasSidePhoto(makeCoin(COMB), 'reverse')).toBe(true);
  });

  it('is false with no photo', () => {
    expect(hasSidePhoto(makeCoin(), 'obverse')).toBe(false);
    expect(hasSidePhoto(makeCoin(), 'reverse')).toBe(false);
  });
});

describe('getShownSide (R2)', () => {
  it('is the defaultSide when no side has a photo', () => {
    expect(getShownSide(makeCoin({ defaultSide: 'obverse' }))).toBe('obverse');
    expect(getShownSide(makeCoin({ defaultSide: 'reverse' }))).toBe('reverse');
  });

  it('is the defaultSide when both sides have a photo', () => {
    expect(getShownSide(makeCoin({ ...OBV, ...REV, defaultSide: 'obverse' }))).toBe('obverse');
    expect(getShownSide(makeCoin({ ...OBV, ...REV, defaultSide: 'reverse' }))).toBe('reverse');
  });

  it('is the defaultSide when the default side has a photo and the other does not', () => {
    expect(getShownSide(makeCoin({ ...OBV, defaultSide: 'obverse' }))).toBe('obverse');
    expect(getShownSide(makeCoin({ ...REV, defaultSide: 'reverse' }))).toBe('reverse');
  });

  it('flips to the other side when the default side has no photo and the other has one', () => {
    expect(getShownSide(makeCoin({ ...REV, defaultSide: 'obverse' }))).toBe('reverse');
    expect(getShownSide(makeCoin({ ...OBV, defaultSide: 'reverse' }))).toBe('obverse');
  });

  it('counts a combined photo as a photo of both sides, so it never flips', () => {
    expect(getShownSide(makeCoin({ ...COMB, defaultSide: 'obverse' }))).toBe('obverse');
    expect(getShownSide(makeCoin({ ...COMB, defaultSide: 'reverse' }))).toBe('reverse');
  });

  it('reads any value other than reverse as obverse', () => {
    expect(getShownSide(makeCoin({ defaultSide: 'sideways' as unknown as CoinSide }))).toBe('obverse');
  });
});

describe('getOtherSide and getFrontSide', () => {
  it('swaps obverse and reverse', () => {
    expect(getOtherSide('obverse')).toBe('reverse');
    expect(getOtherSide('reverse')).toBe('obverse');
  });

  it('is the shown side when not swapped', () => {
    expect(getFrontSide(makeCoin({ defaultSide: 'reverse' }), false)).toBe('reverse');
    expect(getFrontSide(makeCoin({ defaultSide: 'obverse' }), false)).toBe('obverse');
  });

  it('is the other side when swapped', () => {
    expect(getFrontSide(makeCoin({ defaultSide: 'reverse' }), true)).toBe('obverse');
    expect(getFrontSide(makeCoin({ defaultSide: 'obverse' }), true)).toBe('reverse');
  });

  it('swaps relative to the shown side, not the default side', () => {
    const coin = makeCoin({ ...REV, defaultSide: 'obverse' });
    expect(getFrontSide(coin, false)).toBe('reverse');
    expect(getFrontSide(coin, true)).toBe('obverse');
  });
});

describe('getDiscImage (R3)', () => {
  it('uses the side own photo, with no half', () => {
    expect(getDiscImage(makeCoin({ ...OBV, ...REV }), 'obverse')).toEqual({ url: 'https://example.com/o.jpg', half: null });
    expect(getDiscImage(makeCoin({ ...OBV, ...REV }), 'reverse')).toEqual({ url: 'https://example.com/r.jpg', half: null });
  });

  it('is null for a side with no photo of its own when the other side has one', () => {
    expect(getDiscImage(makeCoin(OBV), 'reverse')).toBeNull();
    expect(getDiscImage(makeCoin(REV), 'obverse')).toBeNull();
  });

  it('is null with no photo at all', () => {
    expect(getDiscImage(makeCoin(), 'obverse')).toBeNull();
    expect(getDiscImage(makeCoin(), 'reverse')).toBeNull();
  });

  it('gives each side its half of a combined photo, obverse left by default', () => {
    const coin = makeCoin({ ...COMB, combinedObverseHalf: 'left' });
    expect(getDiscImage(coin, 'obverse')).toEqual({ url: 'https://example.com/both.jpg', half: 'left' });
    expect(getDiscImage(coin, 'reverse')).toEqual({ url: 'https://example.com/both.jpg', half: 'right' });
  });

  it('swaps the halves when the obverse is on the right', () => {
    const coin = makeCoin({ ...COMB, combinedObverseHalf: 'right' });
    expect(getDiscImage(coin, 'obverse')?.half).toBe('right');
    expect(getDiscImage(coin, 'reverse')?.half).toBe('left');
  });

  it('trims the URL', () => {
    expect(getDiscImage(makeCoin({ ...OBV, obverseImageUrl: ' https://example.com/o.jpg ' }), 'obverse')?.url).toBe(
      'https://example.com/o.jpg',
    );
  });
});

describe('hasSameSource (R5)', () => {
  const same = { ...OBV, ...REV };

  it('is true when both sides have a photo with equal non-empty source and license', () => {
    expect(hasSameSource(makeCoin(same))).toBe(true);
  });

  it('compares after trimming', () => {
    expect(hasSameSource(makeCoin({ ...same, reverseImageSource: '  Commons ', reverseImageLicense: 'CC0  ' }))).toBe(true);
  });

  it('is false when the sources differ', () => {
    expect(hasSameSource(makeCoin({ ...same, reverseImageSource: 'Other' }))).toBe(false);
  });

  it('is false when the licenses differ', () => {
    expect(hasSameSource(makeCoin({ ...same, reverseImageLicense: 'CC BY 4.0' }))).toBe(false);
  });

  it('is false when a source or license is missing or blank on either side', () => {
    expect(hasSameSource(makeCoin({ ...same, obverseImageSource: null, reverseImageSource: null }))).toBe(false);
    expect(hasSameSource(makeCoin({ ...same, obverseImageLicense: '  ', reverseImageLicense: '  ' }))).toBe(false);
    expect(hasSameSource(makeCoin({ ...same, reverseImageSource: '' }))).toBe(false);
  });

  it('is false when only one side has a photo, or a combined photo is used', () => {
    expect(hasSameSource(makeCoin(OBV))).toBe(false);
    expect(hasSameSource(makeCoin(COMB))).toBe(false);
    expect(hasSameSource(makeCoin())).toBe(false);
  });
});

describe('getSideCaption', () => {
  it('is a photo caption for a side with its own photo and no shared source', () => {
    const coin = makeCoin({ ...OBV, ...REV, reverseImageSource: 'Other' });
    expect(getSideCaption(coin, 'obverse')).toEqual({
      kind: 'photo',
      photo: { url: 'https://example.com/o.jpg', source: 'Commons', license: 'CC0' },
    });
    expect(getSideCaption(coin, 'reverse')).toMatchObject({ kind: 'photo', photo: { source: 'Other' } });
  });

  it('is a both caption on either side when the sources are the same', () => {
    const coin = makeCoin({ ...OBV, ...REV });
    expect(getSideCaption(coin, 'obverse').kind).toBe('both');
    expect(getSideCaption(coin, 'reverse').kind).toBe('both');
  });

  it('is a combined caption on either side for a combined photo', () => {
    const coin = makeCoin(COMB);
    expect(getSideCaption(coin, 'obverse')).toEqual({
      kind: 'combined',
      photo: { url: 'https://example.com/both.jpg', source: 'Mint', license: 'PD' },
    });
    expect(getSideCaption(coin, 'reverse').kind).toBe('combined');
  });

  it('is none for a side with no photo', () => {
    expect(getSideCaption(makeCoin(), 'obverse')).toEqual({ kind: 'none' });
    expect(getSideCaption(makeCoin(OBV), 'reverse')).toEqual({ kind: 'none' });
    expect(getSideCaption(makeCoin(REV), 'obverse')).toEqual({ kind: 'none' });
  });

  it('keeps the photo caption for the side that has one when the other has none', () => {
    expect(getSideCaption(makeCoin(OBV), 'obverse').kind).toBe('photo');
  });
});
