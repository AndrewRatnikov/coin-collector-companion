/**
 * Tests for: CoinDisc (one side of a coin as a disc) and CoinDiscImage (load-failure fallback)
 * Contract source: runs/run_20261203_215929/plan.md § Interface Contract → Component: CoinDisc, CoinDiscImage
 * Covers criteria: #14, #15, #16 (from prd.md)
 *
 * CONTRACT_GAPS: none
 * jsdom cannot load images: load failure is triggered with fireEvent.error.
 */

import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NO_COIN_PHOTOS, type CatalogCoin } from '@coin-collector/shared';
import { CoinDisc } from '@/components/ui/coin-disc';
import { CoinDiscImage } from '@/components/ui/coin-disc-image';

function makeCoin(over: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id: 'coin-1',
    country: 'Ukraine',
    denomination: '10 Hryvnias',
    year: 2022,
    mintMark: 'K',
    variety: 'Tiger',
    name: 'Ukraine Commemorative 10 Hryvnias',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: 'Brass-plated steel',
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...over,
  };
}

const OBV_URL = 'https://example.com/obverse.jpg';
const REV_URL = 'https://example.com/reverse.jpg';
const BOTH_URL = 'https://example.com/both.jpg';

describe('CoinDisc: placeholders', () => {
  it('draws the obverse placeholder with the year and mint mark', () => {
    render(<CoinDisc coin={makeCoin()} side="obverse" size={96} />);

    expect(screen.getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'obverse');
    expect(screen.getByTestId('placeholder-coin-year')).toHaveTextContent('2022');
    expect(screen.getByTestId('placeholder-coin-mint-mark')).toHaveTextContent('K');
    expect(screen.queryByTestId('placeholder-coin-numeral')).not.toBeInTheDocument();
  });

  it('draws the reverse placeholder with the numeral and unit', () => {
    render(<CoinDisc coin={makeCoin()} side="reverse" size={96} />);

    expect(screen.getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'reverse');
    expect(screen.getByTestId('placeholder-coin-numeral')).toHaveTextContent(/^10$/);
    expect(screen.getByTestId('placeholder-coin-unit')).toHaveTextContent('Hryvnias');
    expect(screen.queryByTestId('placeholder-coin-year')).not.toBeInTheDocument();
  });

  it('follows the coin: another year and no mint mark', () => {
    render(<CoinDisc coin={makeCoin({ year: 1909, mintMark: '' })} side="obverse" size={96} />);

    expect(screen.getByTestId('placeholder-coin-year')).toHaveTextContent('1909');
    expect(screen.queryByTestId('placeholder-coin-mint-mark')).not.toBeInTheDocument();
  });

  it('shows the country on the rim from 180 up and not at 96', () => {
    const { unmount } = render(<CoinDisc coin={makeCoin()} side="obverse" size={96} />);
    expect(screen.queryByTestId('placeholder-coin-rim')).not.toBeInTheDocument();
    unmount();

    render(<CoinDisc coin={makeCoin()} side="obverse" size={260} />);
    expect(screen.getByTestId('placeholder-coin-rim')).toBeInTheDocument();
  });

  it('shows the year only at 40 (no mint mark, no rim)', () => {
    render(<CoinDisc coin={makeCoin()} side="obverse" size={40} />);

    expect(screen.getByTestId('placeholder-coin-year')).toBeInTheDocument();
    expect(screen.queryByTestId('placeholder-coin-mint-mark')).not.toBeInTheDocument();
    expect(screen.queryByTestId('placeholder-coin-rim')).not.toBeInTheDocument();
  });

  it('tones the disc from the material', () => {
    const { unmount } = render(<CoinDisc coin={makeCoin({ material: 'Silver' })} side="reverse" />);
    expect(screen.getByTestId('placeholder-coin')).toHaveAttribute('data-tone', 'silver');
    unmount();

    render(<CoinDisc coin={makeCoin({ material: 'Copper' })} side="reverse" />);
    expect(screen.getByTestId('placeholder-coin')).toHaveAttribute('data-tone', 'copper');
  });

  it('is aria-hidden without an alt and an image with an alt', () => {
    const { unmount } = render(<CoinDisc coin={makeCoin()} side="obverse" />);
    expect(screen.getByTestId('placeholder-coin')).toHaveAttribute('aria-hidden', 'true');
    unmount();

    render(<CoinDisc coin={makeCoin()} side="obverse" alt="Obverse of the coin" />);
    const root = screen.getByTestId('placeholder-coin');
    expect(root).toHaveAttribute('role', 'img');
    expect(root).toHaveAttribute('aria-label', 'Obverse of the coin');
    expect(root).not.toHaveAttribute('aria-hidden', 'true');
  });

  it('passes missing to the disc', () => {
    const { unmount } = render(<CoinDisc coin={makeCoin()} side="reverse" missing />);
    expect(screen.getByTestId('placeholder-coin')).toHaveAttribute('data-missing', 'true');
    unmount();

    render(<CoinDisc coin={makeCoin()} side="reverse" />);
    expect(screen.getByTestId('placeholder-coin')).toHaveAttribute('data-missing', 'false');
  });
});

describe('CoinDisc: photos', () => {
  it('shows the side own photo', () => {
    render(<CoinDisc coin={makeCoin({ obverseImageUrl: OBV_URL, reverseImageUrl: REV_URL })} side="reverse" />);

    const image = screen.getByTestId('placeholder-coin-image');
    expect(image).toHaveAttribute('src', REV_URL);
    expect(image).not.toHaveAttribute('data-half');
    expect(screen.queryByTestId('placeholder-coin-numeral')).not.toBeInTheDocument();
  });

  it('shows the other side as a photo too, each with its own URL', () => {
    render(<CoinDisc coin={makeCoin({ obverseImageUrl: OBV_URL, reverseImageUrl: REV_URL })} side="obverse" />);
    expect(screen.getByTestId('placeholder-coin-image')).toHaveAttribute('src', OBV_URL);
  });

  it('shows a placeholder for the side that has no photo', () => {
    render(<CoinDisc coin={makeCoin({ obverseImageUrl: OBV_URL })} side="reverse" />);

    expect(screen.queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();
    expect(screen.getByTestId('placeholder-coin-numeral')).toBeInTheDocument();
  });

  it('lazy-loads the photo and keeps the circle crop', () => {
    render(<CoinDisc coin={makeCoin({ obverseImageUrl: OBV_URL })} side="obverse" />);

    const image = screen.getByTestId('placeholder-coin-image');
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('decoding', 'async');
    expect(image).toHaveAttribute('alt', '');
    expect(image.className).toContain('rounded-full');
    expect(image.className).toContain('object-cover');
  });

  it('crops a combined photo to the left half for the obverse and the right half for the reverse', () => {
    const coin = makeCoin({ combinedImageUrl: BOTH_URL, combinedObverseHalf: 'left' });
    const { unmount } = render(<CoinDisc coin={coin} side="obverse" />);
    const obverse = screen.getByTestId('placeholder-coin-image');
    expect(obverse).toHaveAttribute('src', BOTH_URL);
    expect(obverse).toHaveAttribute('data-half', 'left');
    expect(obverse.className).toContain('object-left');
    unmount();

    render(<CoinDisc coin={coin} side="reverse" />);
    const reverse = screen.getByTestId('placeholder-coin-image');
    expect(reverse).toHaveAttribute('data-half', 'right');
    expect(reverse.className).toContain('object-right');
  });

  it('swaps the halves when the obverse is the right half', () => {
    const coin = makeCoin({ combinedImageUrl: BOTH_URL, combinedObverseHalf: 'right' });
    render(<CoinDisc coin={coin} side="obverse" />);

    expect(screen.getByTestId('placeholder-coin-image')).toHaveAttribute('data-half', 'right');
  });
});

describe('CoinDisc: photo load failure (criterion 15)', () => {
  it('falls back to that side placeholder, keeping the side', () => {
    render(<CoinDisc coin={makeCoin({ obverseImageUrl: OBV_URL })} side="obverse" />);

    fireEvent.error(screen.getByTestId('placeholder-coin-image'));

    expect(screen.queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();
    expect(screen.getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'obverse');
    expect(screen.getByTestId('placeholder-coin-year')).toHaveTextContent('2022');
  });

  it('falls back to the reverse numeral on a reverse photo failure', () => {
    render(<CoinDisc coin={makeCoin({ reverseImageUrl: REV_URL })} side="reverse" />);

    fireEvent.error(screen.getByTestId('placeholder-coin-image'));

    expect(screen.getByTestId('placeholder-coin-numeral')).toHaveTextContent('10');
  });

  it('falls back for a combined photo half as well', () => {
    render(<CoinDisc coin={makeCoin({ combinedImageUrl: BOTH_URL })} side="reverse" />);

    fireEvent.error(screen.getByTestId('placeholder-coin-image'));

    expect(screen.queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();
    expect(screen.getByTestId('placeholder-coin-numeral')).toBeInTheDocument();
  });

  it('one failing disc does not affect another', () => {
    const coin = makeCoin({ obverseImageUrl: OBV_URL, reverseImageUrl: REV_URL });
    render(
      <div>
        <div data-testid="a">
          <CoinDisc coin={coin} side="obverse" />
        </div>
        <div data-testid="b">
          <CoinDisc coin={coin} side="reverse" />
        </div>
      </div>,
    );

    fireEvent.error(within(screen.getByTestId('a')).getByTestId('placeholder-coin-image'));

    expect(within(screen.getByTestId('a')).queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('b')).getByTestId('placeholder-coin-image')).toHaveAttribute('src', REV_URL);
  });

  it('tries a new photo URL again after an earlier one failed', () => {
    const { rerender } = render(<CoinDisc coin={makeCoin({ obverseImageUrl: OBV_URL })} side="obverse" />);
    fireEvent.error(screen.getByTestId('placeholder-coin-image'));
    expect(screen.queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();

    rerender(<CoinDisc coin={makeCoin({ obverseImageUrl: 'https://example.com/other.jpg' })} side="obverse" />);

    expect(screen.getByTestId('placeholder-coin-image')).toHaveAttribute('src', 'https://example.com/other.jpg');
  });
});

describe('CoinDiscImage', () => {
  it('renders the image with a half and swaps to the fallback on error', () => {
    render(
      <CoinDiscImage
        image={{ url: BOTH_URL, half: 'right' }}
        fallback={<span data-testid="placeholder-coin-numeral">fallback</span>}
      />,
    );

    const image = screen.getByTestId('placeholder-coin-image');
    expect(image).toHaveAttribute('data-half', 'right');
    expect(image.className).toContain('object-right');

    fireEvent.error(image);

    expect(screen.queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();
    expect(screen.getByTestId('placeholder-coin-numeral')).toHaveTextContent('fallback');
  });

  it('has no data-half for a whole photo', () => {
    render(<CoinDiscImage image={{ url: OBV_URL, half: null }} fallback={null} />);
    expect(screen.getByTestId('placeholder-coin-image')).not.toHaveAttribute('data-half');
  });
});
