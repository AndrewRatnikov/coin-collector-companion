/**
 * Tests for: CoinLightbox (modal dialog on the coin page)
 * Contract source: runs/run_20261203_215929/plan.md § Interface Contract → Component: CoinLightbox
 * Covers criteria: #12, #13, #15 (from prd.md)
 *
 * CONTRACT_GAPS:
 * - CONTRACT_GAP: swipe paging (more than 40px horizontally on the stage) has no testid for the stage
 *   and the contract does not say whether touch or pointer events are used, so it is not tested here.
 * - CONTRACT_GAP: body scroll lock while open has no observable selector in the contract, so it is not tested here.
 */

import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS, formatCoinLabel, getCoinName, type CatalogCoin, type CoinSide } from '@coin-collector/shared';
import { CoinLightbox } from '@/components/catalog/coin-lightbox';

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

function renderBox(coin: CatalogCoin, initialSide: CoinSide = 'obverse') {
  const onClose = vi.fn();
  const utils = render(<CoinLightbox coin={coin} initialSide={initialSide} onClose={onClose} />);
  return { onClose, ...utils };
}

/**
 * Renders the lightbox between two focusable page buttons, so the browser's own Tab order
 * has somewhere to go outside the dialog. Only a real focus trap keeps focus inside.
 * The outside buttons carry no testid (they are test scaffolding, not contract elements):
 * they are found by text, which still works if the dialog hides its siblings from the
 * accessibility tree. A native `focus` listener records any moment focus escapes.
 */
function renderBoxBetweenPageButtons(coin: CatalogCoin, initialSide: CoinSide = 'obverse') {
  const onClose = vi.fn();
  const utils = render(
    <>
      <button type="button">Page button before</button>
      <CoinLightbox coin={coin} initialSide={initialSide} onClose={onClose} />
      <button type="button">Page button after</button>
    </>,
  );
  const outsideBefore = screen.getByText('Page button before', { selector: 'button' });
  const outsideAfter = screen.getByText('Page button after', { selector: 'button' });
  const outsideFocus = vi.fn();
  outsideBefore.addEventListener('focus', outsideFocus);
  outsideAfter.addEventListener('focus', outsideFocus);
  return { onClose, outsideBefore, outsideAfter, outsideFocus, ...utils };
}

describe('CoinLightbox: dialog', () => {
  it('is a modal dialog labelled by the side and the coin', () => {
    const coin = makeCoin(OBV);
    renderBox(coin, 'obverse');
    const dialog = screen.getByTestId('coin-lightbox');

    expect(dialog).toHaveAttribute('role', 'dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-label', `Obverse, ${formatCoinLabel(coin)}`);
  });

  it('is labelled for the reverse when it opens on the reverse', () => {
    const coin = makeCoin(REV);
    renderBox(coin, 'reverse');

    expect(screen.getByTestId('coin-lightbox')).toHaveAttribute('aria-label', `Reverse, ${formatCoinLabel(coin)}`);
  });

  it('shows the coin name without a side word', () => {
    const coin = makeCoin();
    renderBox(coin);

    expect(screen.getByTestId('coin-lightbox-title')).toHaveTextContent(getCoinName(coin).title);
    expect(screen.getByTestId('coin-lightbox-title')).not.toHaveTextContent(/obverse|reverse/i);
  });

  it('moves focus to Close on open', () => {
    renderBox(makeCoin());

    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();
  });

  it('names the Close, Previous and Next buttons', () => {
    renderBox(makeCoin());

    expect(screen.getByTestId('coin-lightbox-close')).toHaveAccessibleName(/Close/);
    expect(screen.getByTestId('coin-lightbox-previous')).toHaveAttribute('aria-label', 'Previous side');
    expect(screen.getByTestId('coin-lightbox-next')).toHaveAttribute('aria-label', 'Next side');
  });

  it('calls onClose from the Close button', async () => {
    const user = userEvent.setup();
    const { onClose } = renderBox(makeCoin());

    await user.click(screen.getByTestId('coin-lightbox-close'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose on Escape', async () => {
    const user = userEvent.setup();
    const { onClose } = renderBox(makeCoin());

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not call onClose on other keys', async () => {
    const user = userEvent.setup();
    const { onClose } = renderBox(makeCoin());

    await user.keyboard('a');
    await user.keyboard('{ArrowRight}');

    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('CoinLightbox: focus trap', () => {
  it('moves focus to Close on open even with focusable page content around it', () => {
    const { outsideBefore, outsideAfter } = renderBoxBetweenPageButtons(makeCoin());

    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();
    expect(outsideBefore).not.toHaveFocus();
    expect(outsideAfter).not.toHaveFocus();
  });

  it('cycles Close, Previous, Next and back to Close with Tab, never reaching the page behind', async () => {
    const user = userEvent.setup();
    const { outsideBefore, outsideAfter, outsideFocus } = renderBoxBetweenPageButtons(makeCoin());
    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();

    await user.tab();
    expect(screen.getByTestId('coin-lightbox-previous')).toHaveFocus();
    await user.tab();
    expect(screen.getByTestId('coin-lightbox-next')).toHaveFocus();

    // Without a trap the browser's next stop after Next is the page button after the dialog.
    await user.tab();
    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();
    expect(outsideAfter).not.toHaveFocus();

    // The cycle keeps going round.
    await user.tab();
    expect(screen.getByTestId('coin-lightbox-previous')).toHaveFocus();

    expect(outsideBefore).not.toHaveFocus();
    expect(outsideAfter).not.toHaveFocus();
    expect(outsideFocus).not.toHaveBeenCalled();
  });

  it('cycles backwards with Shift+Tab, never reaching the page behind', async () => {
    const user = userEvent.setup();
    const { outsideBefore, outsideAfter, outsideFocus } = renderBoxBetweenPageButtons(makeCoin());
    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();

    // Without a trap the browser's previous stop before Close is the page button before the dialog.
    await user.tab({ shift: true });
    expect(screen.getByTestId('coin-lightbox-next')).toHaveFocus();
    expect(outsideBefore).not.toHaveFocus();

    await user.tab({ shift: true });
    expect(screen.getByTestId('coin-lightbox-previous')).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByTestId('coin-lightbox-next')).toHaveFocus();

    expect(outsideBefore).not.toHaveFocus();
    expect(outsideAfter).not.toHaveFocus();
    expect(outsideFocus).not.toHaveBeenCalled();
  });

  it('keeps the trap after paging with Next', async () => {
    const user = userEvent.setup();
    const { outsideFocus } = renderBoxBetweenPageButtons(makeCoin(), 'obverse');

    await user.click(screen.getByTestId('coin-lightbox-next'));
    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'reverse');
    act(() => {
      screen.getByTestId('coin-lightbox-next').focus();
    });

    await user.tab();
    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByTestId('coin-lightbox-next')).toHaveFocus();
    expect(outsideFocus).not.toHaveBeenCalled();
  });
});

describe('CoinLightbox: paging', () => {
  it('opens on the initial side with a "1 of 2" counter for the obverse', () => {
    renderBox(makeCoin(), 'obverse');

    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'obverse');
    expect(screen.getByTestId('coin-lightbox-counter')).toHaveTextContent(/^1 of 2$/);
  });

  it('opens on the reverse as page 2', () => {
    renderBox(makeCoin(), 'reverse');

    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'reverse');
    expect(screen.getByTestId('coin-lightbox-counter')).toHaveTextContent(/^2 of 2$/);
  });

  it('shows one item at a time', () => {
    renderBox(makeCoin());
    expect(screen.getAllByTestId('coin-lightbox-item')).toHaveLength(1);
  });

  it('announces the counter politely', () => {
    renderBox(makeCoin());
    expect(screen.getByTestId('coin-lightbox-counter')).toHaveAttribute('aria-live', 'polite');
  });

  it('pages with Next and Previous, wrapping round in both directions', async () => {
    const user = userEvent.setup();
    renderBox(makeCoin(), 'obverse');

    await user.click(screen.getByTestId('coin-lightbox-next'));
    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'reverse');
    expect(screen.getByTestId('coin-lightbox-counter')).toHaveTextContent(/^2 of 2$/);

    await user.click(screen.getByTestId('coin-lightbox-next'));
    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'obverse');
    expect(screen.getByTestId('coin-lightbox-counter')).toHaveTextContent(/^1 of 2$/);

    await user.click(screen.getByTestId('coin-lightbox-previous'));
    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'reverse');
  });

  it('pages with the arrow keys and wraps', async () => {
    const user = userEvent.setup();
    renderBox(makeCoin(), 'obverse');

    await user.keyboard('{ArrowRight}');
    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'reverse');
    await user.keyboard('{ArrowRight}');
    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'obverse');
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'reverse');
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-side', 'obverse');
  });

  it('updates the dialog label with the page', async () => {
    const user = userEvent.setup();
    const coin = makeCoin();
    renderBox(coin, 'obverse');

    await user.click(screen.getByTestId('coin-lightbox-next'));

    expect(screen.getByTestId('coin-lightbox')).toHaveAttribute('aria-label', `Reverse, ${formatCoinLabel(coin)}`);
  });
});

describe('CoinLightbox: items and captions', () => {
  it('shows a photo uncropped with its alt and attribution', () => {
    const coin = makeCoin({ ...OBV, ...REV });
    renderBox(coin, 'obverse');

    const item = screen.getByTestId('coin-lightbox-item');
    expect(item).toHaveAttribute('data-kind', 'photo');
    const image = within(item).getByTestId('coin-lightbox-image');
    expect(image).toHaveAttribute('src', 'https://example.com/o.jpg');
    expect(image).toHaveAttribute('alt', `Obverse of ${formatCoinLabel(coin)}`);
    expect(image.className).toContain('object-contain');
    expect(screen.getByTestId('coin-lightbox-caption')).toHaveTextContent('Image: Source O, CC0');
  });

  it('shows the other side photo and caption after paging', async () => {
    const user = userEvent.setup();
    const coin = makeCoin({ ...OBV, ...REV });
    renderBox(coin, 'obverse');

    await user.click(screen.getByTestId('coin-lightbox-next'));

    expect(screen.getByTestId('coin-lightbox-image')).toHaveAttribute('src', 'https://example.com/r.jpg');
    expect(screen.getByTestId('coin-lightbox-image')).toHaveAttribute('alt', `Reverse of ${formatCoinLabel(coin)}`);
    expect(screen.getByTestId('coin-lightbox-caption')).toHaveTextContent('Image: Source R, PD');
  });

  it('shows "Images:" once when both photos share source and license', () => {
    const coin = makeCoin({ ...OBV, ...REV, reverseImageSource: 'Source O', reverseImageLicense: 'CC0' });
    renderBox(coin, 'reverse');

    expect(screen.getByTestId('coin-lightbox-caption')).toHaveTextContent('Images: Source O, CC0');
  });

  it('shows a side without a photo as a placeholder disc with its alt and the no-photo caption', () => {
    const coin = makeCoin(OBV);
    renderBox(coin, 'reverse');

    const item = screen.getByTestId('coin-lightbox-item');
    expect(item).toHaveAttribute('data-kind', 'placeholder');
    expect(within(item).queryByTestId('coin-lightbox-image')).not.toBeInTheDocument();
    const disc = within(item).getByTestId('placeholder-coin');
    expect(disc).toHaveAttribute('data-side', 'reverse');
    expect(disc).toHaveAttribute('data-size', 'lightbox');
    expect(disc).toHaveAttribute('aria-label', `Reverse of ${formatCoinLabel(coin)}, no photo yet`);
    expect(screen.getByTestId('coin-lightbox-caption')).toHaveTextContent('No photo of this side yet.');
  });

  it('pages through two placeholders for a coin with no photos', async () => {
    const user = userEvent.setup();
    const coin = makeCoin();
    renderBox(coin, 'obverse');

    expect(within(screen.getByTestId('coin-lightbox-item')).getByTestId('placeholder-coin')).toHaveAttribute(
      'data-side',
      'obverse',
    );
    await user.click(screen.getByTestId('coin-lightbox-next'));
    expect(within(screen.getByTestId('coin-lightbox-item')).getByTestId('placeholder-coin')).toHaveAttribute(
      'data-side',
      'reverse',
    );
  });

  it('turns a photo that fails to load into that side placeholder, with paging unchanged', async () => {
    const user = userEvent.setup();
    const coin = makeCoin({ ...OBV, ...REV });
    renderBox(coin, 'obverse');

    fireEvent.error(screen.getByTestId('coin-lightbox-image'));

    const item = screen.getByTestId('coin-lightbox-item');
    expect(within(item).queryByTestId('coin-lightbox-image')).not.toBeInTheDocument();
    expect(within(item).getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'obverse');
    expect(screen.getByTestId('coin-lightbox-counter')).toHaveTextContent(/^1 of 2$/);
    expect(screen.getByTestId('coin-lightbox-caption')).toHaveTextContent('Image: Source O, CC0');

    await user.click(screen.getByTestId('coin-lightbox-next'));
    expect(screen.getByTestId('coin-lightbox-image')).toHaveAttribute('src', 'https://example.com/r.jpg');
  });
});

describe('CoinLightbox: combined photo', () => {
  it('shows one item with the whole photo, its alt and one attribution line', () => {
    const coin = makeCoin(COMB);
    renderBox(coin, 'obverse');

    const item = screen.getByTestId('coin-lightbox-item');
    expect(screen.getAllByTestId('coin-lightbox-item')).toHaveLength(1);
    expect(item).toHaveAttribute('data-kind', 'combined');
    expect(item).toHaveAttribute('data-side', 'both');
    const image = within(item).getByTestId('coin-lightbox-image');
    expect(image).toHaveAttribute('src', 'https://example.com/both.jpg');
    expect(image).toHaveAttribute('alt', `Obverse and reverse of ${formatCoinLabel(coin)}`);
    expect(screen.getByTestId('coin-lightbox-caption')).toHaveTextContent('Image: Source C, CC BY 4.0');
  });

  it('is labelled for both sides and has no counter, Previous or Next', () => {
    const coin = makeCoin(COMB);
    renderBox(coin, 'reverse');

    expect(screen.getByTestId('coin-lightbox')).toHaveAttribute('aria-label', `Obverse and reverse, ${formatCoinLabel(coin)}`);
    expect(screen.queryByTestId('coin-lightbox-counter')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-lightbox-previous')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-lightbox-next')).not.toBeInTheDocument();
  });

  it('keeps Tab and Shift+Tab on Close, never reaching the page behind', async () => {
    const user = userEvent.setup();
    const { outsideBefore, outsideAfter, outsideFocus } = renderBoxBetweenPageButtons(makeCoin(COMB));
    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();

    // Without a trap Tab would land on the page button after the dialog.
    await user.tab();
    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();
    expect(outsideAfter).not.toHaveFocus();

    await user.tab();
    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();

    // Without a trap Shift+Tab would land on the page button before the dialog.
    await user.tab({ shift: true });
    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();
    expect(outsideBefore).not.toHaveFocus();

    expect(outsideFocus).not.toHaveBeenCalled();
  });

  it('does not page with the arrow keys', async () => {
    const user = userEvent.setup();
    renderBox(makeCoin(COMB));

    await user.keyboard('{ArrowRight}');

    expect(screen.getByTestId('coin-lightbox-item')).toHaveAttribute('data-kind', 'combined');
  });

  it('switches to the two-page placeholder mode when the combined photo fails to load', () => {
    const coin = makeCoin(COMB);
    renderBox(coin, 'obverse');

    fireEvent.error(screen.getByTestId('coin-lightbox-image'));

    expect(screen.getByTestId('coin-lightbox-counter')).toHaveTextContent(/^1 of 2$/);
    expect(screen.getByTestId('coin-lightbox-previous')).toBeInTheDocument();
    expect(screen.getByTestId('coin-lightbox-next')).toBeInTheDocument();
    const item = screen.getByTestId('coin-lightbox-item');
    expect(item).toHaveAttribute('data-kind', 'placeholder');
    expect(within(item).getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'obverse');
    expect(screen.getByTestId('coin-lightbox')).toHaveAttribute('aria-label', `Obverse, ${formatCoinLabel(coin)}`);
  });

  it('pages to the reverse placeholder after the combined photo failed', async () => {
    const user = userEvent.setup();
    renderBox(makeCoin(COMB), 'obverse');
    fireEvent.error(screen.getByTestId('coin-lightbox-image'));

    await user.click(screen.getByTestId('coin-lightbox-next'));

    expect(within(screen.getByTestId('coin-lightbox-item')).getByTestId('placeholder-coin')).toHaveAttribute(
      'data-side',
      'reverse',
    );
  });

  it('cycles Close, Previous, Next inside the dialog once the combined photo failed', async () => {
    const user = userEvent.setup();
    const { outsideFocus } = renderBoxBetweenPageButtons(makeCoin(COMB), 'obverse');
    fireEvent.error(screen.getByTestId('coin-lightbox-image'));
    act(() => {
      screen.getByTestId('coin-lightbox-close').focus();
    });

    await user.tab();
    expect(screen.getByTestId('coin-lightbox-previous')).toHaveFocus();
    await user.tab();
    expect(screen.getByTestId('coin-lightbox-next')).toHaveFocus();
    await user.tab();
    expect(screen.getByTestId('coin-lightbox-close')).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByTestId('coin-lightbox-next')).toHaveFocus();
    expect(outsideFocus).not.toHaveBeenCalled();
  });
});
