/**
 * Tests for: CoinPlate (coin page plate: pair, swap, magnifier, caption, lightbox)
 * Contract source: runs/run_20261203_215929/plan.md § Interface Contract → Component: CoinPlate
 * Covers criteria: #8, #10, #11, #15 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS, formatCoinLabel, type CatalogCoin } from '@coin-collector/shared';
import { CoinPlate } from '@/components/catalog/coin-plate';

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

const OBV = {
  obverseImageUrl: 'https://example.com/o.jpg',
  obverseImageSource: 'Source O',
  obverseImageLicense: 'CC0',
};
const REV = {
  reverseImageUrl: 'https://example.com/r.jpg',
  reverseImageSource: 'Source R',
  reverseImageLicense: 'PD',
};
const COMB = {
  combinedImageUrl: 'https://example.com/both.jpg',
  combinedImageSource: 'Source C',
  combinedImageLicense: 'CC BY 4.0',
};

function renderPlate(coin: CatalogCoin, owned = false) {
  return render(<CoinPlate coin={coin} owned={owned} />);
}

describe('CoinPlate: structure', () => {
  it('renders the figure with data-owned and the pair at the plate size', () => {
    renderPlate(makeCoin());

    expect(screen.getByTestId('coin-detail-plate').tagName).toBe('FIGURE');
    expect(screen.getByTestId('coin-detail-plate')).toHaveAttribute('data-owned', 'false');
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-size', 'plate');
  });

  it('follows owned in data-owned and in the pair ring', () => {
    renderPlate(makeCoin(), true);

    expect(screen.getByTestId('coin-detail-plate')).toHaveAttribute('data-owned', 'true');
    expect(screen.getByTestId('coin-pair-front').outerHTML).toContain('ring-accent-200');
  });

  it('shows the key-date badge only for a key-date coin', () => {
    const { unmount } = renderPlate(makeCoin({ isKeyDate: true }));
    expect(screen.getByTestId('coin-detail-key-date-badge')).toBeInTheDocument();
    unmount();

    renderPlate(makeCoin({ isKeyDate: false }));
    expect(screen.queryByTestId('coin-detail-key-date-badge')).not.toBeInTheDocument();
  });

  it('puts the caption in a figcaption inside the figure', () => {
    renderPlate(makeCoin());
    const caption = screen.getByTestId('coin-detail-caption');

    expect(caption.tagName).toBe('FIGCAPTION');
    expect(screen.getByTestId('coin-detail-plate')).toContainElement(caption);
  });

  it('has no old single-image wrapper or placeholder caption', () => {
    renderPlate(makeCoin(OBV));

    expect(screen.queryByTestId('coin-detail-image')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-plate-caption')).not.toBeInTheDocument();
  });

  it('shows no visible Obverse or Reverse text on the plate itself', () => {
    renderPlate(makeCoin(OBV));
    const plate = screen.getByTestId('coin-detail-plate');

    expect(within(plate).queryByText(/obverse|reverse/i)).not.toBeInTheDocument();
  });
});

describe('CoinPlate: discs and alts', () => {
  it('names each disc by its side and the coin, using the photo wording when it has a photo', () => {
    const coin = makeCoin(OBV);
    renderPlate(coin);

    expect(screen.getByTestId('coin-pair-front')).toHaveAttribute('role', 'img');
    expect(screen.getByTestId('coin-pair-front')).toHaveAttribute('aria-label', `Obverse of ${formatCoinLabel(coin)}`);
    expect(screen.getByTestId('coin-pair-back')).toHaveAttribute(
      'aria-label',
      `Reverse of ${formatCoinLabel(coin)}, no photo yet`,
    );
  });

  it('uses the placeholder wording for both discs when there are no photos', () => {
    const coin = makeCoin();
    renderPlate(coin);

    expect(screen.getByTestId('coin-pair-front')).toHaveAttribute(
      'aria-label',
      `Obverse of ${formatCoinLabel(coin)}, no photo yet`,
    );
    expect(screen.getByTestId('coin-pair-back')).toHaveAttribute(
      'aria-label',
      `Reverse of ${formatCoinLabel(coin)}, no photo yet`,
    );
  });

  it('uses the photo wording for both discs of a combined photo', () => {
    const coin = makeCoin(COMB);
    renderPlate(coin);

    expect(screen.getByTestId('coin-pair-front')).toHaveAttribute('aria-label', `Obverse of ${formatCoinLabel(coin)}`);
    expect(screen.getByTestId('coin-pair-back')).toHaveAttribute('aria-label', `Reverse of ${formatCoinLabel(coin)}`);
  });
});

describe('CoinPlate: swap', () => {
  it('starts on the shown side and the swap button names the side it brings forward', () => {
    renderPlate(makeCoin({ defaultSide: 'obverse' }));

    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
    expect(screen.getByTestId('coin-pair-swap')).toHaveAttribute('aria-label', 'Show reverse');
    expect(screen.getByTestId('coin-pair-swap')).toHaveAttribute('title', 'Show reverse');
  });

  it('starts on the reverse for a reverse-default coin and offers the obverse', () => {
    renderPlate(makeCoin({ defaultSide: 'reverse' }));

    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
    expect(screen.getByTestId('coin-pair-swap')).toHaveAttribute('aria-label', 'Show obverse');
  });

  it('starts on the side that has a photo (R2)', () => {
    renderPlate(makeCoin({ ...REV, defaultSide: 'obverse' }));

    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
  });

  it('swaps front and back on click, flips the label and swaps back on a second click', () => {
    renderPlate(makeCoin({ defaultSide: 'obverse' }));

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
    expect(screen.getByTestId('coin-pair-swap')).toHaveAttribute('aria-label', 'Show obverse');

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
    expect(screen.getByTestId('coin-pair-swap')).toHaveAttribute('aria-label', 'Show reverse');
  });
});

describe('CoinPlate: caption follows the front side', () => {
  it('shows the front side own attribution and changes on swap', () => {
    renderPlate(makeCoin({ ...OBV, ...REV, defaultSide: 'obverse' }));

    expect(screen.getByTestId('coin-detail-attribution')).toHaveTextContent('Image: Source O, CC0');

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.getByTestId('coin-detail-attribution')).toHaveTextContent('Image: Source R, PD');
    expect(screen.getByTestId('coin-detail-attribution')).not.toHaveTextContent('Source O');
  });

  it('shows "Images:" once, whichever side is in front, when both photos share source and license', () => {
    const shared = {
      ...OBV,
      ...REV,
      reverseImageSource: 'Source O',
      reverseImageLicense: 'CC0',
    };
    renderPlate(makeCoin(shared));

    expect(screen.getByTestId('coin-detail-attribution')).toHaveTextContent('Images: Source O, CC0');
    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.getByTestId('coin-detail-attribution')).toHaveTextContent('Images: Source O, CC0');
  });

  it('shows the combined photo attribution on either side', () => {
    renderPlate(makeCoin(COMB));

    expect(screen.getByTestId('coin-detail-attribution')).toHaveTextContent('Image: Source C, CC BY 4.0');
    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.getByTestId('coin-detail-attribution')).toHaveTextContent('Image: Source C, CC BY 4.0');
  });

  it('says there is no photo of a side that has none, and shows the photo caption after a swap', () => {
    renderPlate(makeCoin({ ...OBV, defaultSide: 'obverse' }));
    expect(screen.getByTestId('coin-detail-attribution')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-no-photo')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('coin-pair-swap'));

    expect(screen.getByTestId('coin-detail-no-photo')).toHaveTextContent('No photo of this side yet.');
    expect(screen.queryByTestId('coin-detail-attribution')).not.toBeInTheDocument();
  });

  it('says there is no photo on a coin with no photos at all', () => {
    renderPlate(makeCoin());

    expect(screen.getByTestId('coin-detail-no-photo')).toHaveTextContent('No photo of this side yet.');
    expect(screen.queryByTestId('coin-detail-attribution')).not.toBeInTheDocument();
  });

  it('names an unknown source and leaves out an unrecorded license', () => {
    renderPlate(makeCoin({ obverseImageUrl: 'https://example.com/o.jpg' }));

    const text = screen.getByTestId('coin-detail-attribution');
    expect(text).toHaveTextContent('Image: Unknown source');
    expect(text.textContent).not.toContain(',');
  });

  it('keeps the attribution when the photo fails to load', () => {
    renderPlate(makeCoin(OBV));

    fireEvent.error(screen.getByTestId('placeholder-coin-image'));

    expect(screen.queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-detail-attribution')).toHaveTextContent('Image: Source O, CC0');
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });
});

describe('CoinPlate: magnifier and lightbox', () => {
  it('is present for every coin, including one with no photos', () => {
    renderPlate(makeCoin());

    const button = screen.getByTestId('coin-detail-magnifier');
    expect(button.tagName).toBe('BUTTON');
    expect(button).toHaveAttribute('title', 'View larger');
  });

  it('is named for the side in front and follows a swap', () => {
    renderPlate(makeCoin({ defaultSide: 'obverse' }));
    expect(screen.getByTestId('coin-detail-magnifier')).toHaveAttribute('aria-label', 'View obverse larger');

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.getByTestId('coin-detail-magnifier')).toHaveAttribute('aria-label', 'View reverse larger');
  });

  it('is named for both sides for a combined photo', () => {
    renderPlate(makeCoin(COMB));
    expect(screen.getByTestId('coin-detail-magnifier')).toHaveAttribute('aria-label', 'View both sides larger');
  });

  it('opens no lightbox until the magnifier is clicked, and the discs only swap', () => {
    renderPlate(makeCoin());
    expect(screen.queryByTestId('coin-lightbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.queryByTestId('coin-lightbox')).not.toBeInTheDocument();
  });

  it('opens the lightbox on the side in front', () => {
    renderPlate(makeCoin({ defaultSide: 'obverse' }));
    fireEvent.click(screen.getByTestId('coin-detail-magnifier'));
    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'obverse');
    fireEvent.click(screen.getByTestId('coin-lightbox-close'));

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    fireEvent.click(screen.getByTestId('coin-detail-magnifier'));
    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'reverse');
  });

  it('closes on the Close button and returns focus to the magnifier', async () => {
    const user = userEvent.setup();
    renderPlate(makeCoin());
    const magnifier = screen.getByTestId('coin-detail-magnifier');

    await user.click(magnifier);
    expect(screen.getByTestId('coin-lightbox')).toBeInTheDocument();

    await user.click(screen.getByTestId('coin-lightbox-close'));

    expect(screen.queryByTestId('coin-lightbox')).not.toBeInTheDocument();
    expect(magnifier).toHaveFocus();
  });

  it('closes on Escape and returns focus to the magnifier', async () => {
    const user = userEvent.setup();
    renderPlate(makeCoin());

    await user.click(screen.getByTestId('coin-detail-magnifier'));
    await user.keyboard('{Escape}');

    expect(screen.queryByTestId('coin-lightbox')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-detail-magnifier')).toHaveFocus();
  });

  it('does not change the side in front when the lightbox pages', async () => {
    const user = userEvent.setup();
    renderPlate(makeCoin({ defaultSide: 'obverse' }));

    await user.click(screen.getByTestId('coin-detail-magnifier'));
    await user.click(screen.getByTestId('coin-lightbox-next'));
    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'reverse');
    await user.click(screen.getByTestId('coin-lightbox-close'));

    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
    expect(screen.getByTestId('coin-pair-swap')).toHaveAttribute('aria-label', 'Show reverse');
  });
});
