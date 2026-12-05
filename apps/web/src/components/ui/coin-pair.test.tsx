/**
 * Tests for: CoinPair (the swappable pair of discs)
 * Contract source: runs/run_20261203_215929/plan.md § Interface Contract → Component: CoinPair
 * Covers criteria: #7, #8, #13, #15 (from prd.md)
 *
 * CONTRACT_GAPS: none
 * Motion is asserted only through the presence of `motion-safe:` classes.
 */

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NO_COIN_PHOTOS, type CatalogCoin } from '@coin-collector/shared';
import { CoinPair, type CoinPairProps } from '@/components/ui/coin-pair';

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

function renderPair(over: Partial<CoinPairProps> = {}) {
  return render(<CoinPair coin={makeCoin()} front="obverse" size="card" owned={false} {...over} />);
}

describe('CoinPair: structure', () => {
  it('has a root with data-front, data-size and data-missing', () => {
    renderPair({ front: 'reverse', size: 'plate', missing: true });
    const root = screen.getByTestId('coin-pair');

    expect(root).toHaveAttribute('data-front', 'reverse');
    expect(root).toHaveAttribute('data-size', 'plate');
    expect(root).toHaveAttribute('data-missing', 'true');
  });

  it('defaults data-missing to false and follows the card size', () => {
    renderPair();
    const root = screen.getByTestId('coin-pair');

    expect(root).toHaveAttribute('data-missing', 'false');
    expect(root).toHaveAttribute('data-size', 'card');
    expect(root).toHaveAttribute('data-front', 'obverse');
  });

  it('puts the front side in the front disc and the other in the back disc', () => {
    const { unmount } = renderPair({ front: 'obverse' });
    expect(screen.getByTestId('coin-pair-front')).toHaveAttribute('data-side', 'obverse');
    expect(screen.getByTestId('coin-pair-back')).toHaveAttribute('data-side', 'reverse');
    unmount();

    renderPair({ front: 'reverse' });
    expect(screen.getByTestId('coin-pair-front')).toHaveAttribute('data-side', 'reverse');
    expect(screen.getByTestId('coin-pair-back')).toHaveAttribute('data-side', 'obverse');
  });

  it('draws the front disc with the front side placeholder and the back disc with the other', () => {
    renderPair({ front: 'obverse' });

    expect(within(screen.getByTestId('coin-pair-front')).getByTestId('placeholder-coin-year')).toHaveTextContent('1909');
    expect(within(screen.getByTestId('coin-pair-back')).getByTestId('placeholder-coin-numeral')).toHaveTextContent('1');
  });

  it('gives the front disc a ring in the container colour: neutral, or accent when owned', () => {
    const { unmount } = renderPair({ owned: false });
    expect(screen.getByTestId('coin-pair-front').outerHTML).toContain('ring-neutral-200');
    expect(screen.getByTestId('coin-pair-front').outerHTML).not.toContain('ring-accent-200');
    unmount();

    renderPair({ owned: true });
    expect(screen.getByTestId('coin-pair-front').outerHTML).toContain('ring-accent-200');
    expect(screen.getByTestId('coin-pair-front').outerHTML).not.toContain('ring-neutral-200');
  });

  it('renders no visible side words', () => {
    renderPair({ onSwap: vi.fn(), swapLabel: 'Show reverse of 1909-S' });
    const root = screen.getByTestId('coin-pair');

    expect(root).not.toHaveTextContent(/obverse|reverse/i);
  });

  it('slides with a motion-safe transition only', () => {
    renderPair({ onSwap: vi.fn(), swapLabel: 'Swap' });
    const html = screen.getByTestId('coin-pair').outerHTML;

    expect(html).toContain('motion-safe:transition-[left,transform]');
    expect(html).toContain('motion-safe:duration-200');
  });
});

describe('CoinPair: missing (one-layer fade)', () => {
  it('fades the root and greys each disc, without fading the discs themselves', () => {
    renderPair({ missing: true });

    expect(screen.getByTestId('coin-pair').className).toContain('opacity-50');
    expect(screen.getByTestId('coin-pair-front').outerHTML).toContain('grayscale');
    expect(screen.getByTestId('coin-pair-back').outerHTML).toContain('grayscale');
    for (const coin of screen.getAllByTestId('placeholder-coin')) {
      expect(coin).toHaveAttribute('data-missing', 'false');
      expect(coin.outerHTML).not.toContain('opacity-50');
    }
  });

  it('does not fade or grey a pair that is not missing', () => {
    renderPair({ missing: false });

    expect(screen.getByTestId('coin-pair').className).not.toContain('opacity-50');
    expect(screen.getByTestId('coin-pair').outerHTML).not.toContain('grayscale');
  });
});

describe('CoinPair: swap button', () => {
  it('renders no button without onSwap', () => {
    renderPair();

    expect(screen.queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('renders exactly one button with the label as aria-label and title', () => {
    renderPair({ onSwap: vi.fn(), swapLabel: 'Show reverse of 1909-S VDB' });

    expect(screen.getAllByRole('button')).toHaveLength(1);
    const button = screen.getByTestId('coin-pair-swap');
    expect(button.tagName).toBe('BUTTON');
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveAttribute('aria-label', 'Show reverse of 1909-S VDB');
    expect(button).toHaveAttribute('title', 'Show reverse of 1909-S VDB');
  });

  it('follows the label it is given', () => {
    const { rerender } = renderPair({ onSwap: vi.fn(), swapLabel: 'First' });
    expect(screen.getByTestId('coin-pair-swap')).toHaveAttribute('aria-label', 'First');

    rerender(<CoinPair coin={makeCoin()} front="obverse" size="card" owned={false} onSwap={vi.fn()} swapLabel="Second" />);
    expect(screen.getByTestId('coin-pair-swap')).toHaveAttribute('aria-label', 'Second');
    expect(screen.getByTestId('coin-pair-swap')).toHaveAttribute('title', 'Second');
  });

  it('calls onSwap once per click', () => {
    const onSwap = vi.fn();
    renderPair({ onSwap, swapLabel: 'Swap' });

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(onSwap).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(onSwap).toHaveBeenCalledTimes(2);
  });

  it('sits beside the discs, not around them, and is above the card link (z-3)', () => {
    renderPair({ onSwap: vi.fn(), swapLabel: 'Swap' });
    const button = screen.getByTestId('coin-pair-swap');

    expect(screen.getByTestId('coin-pair-front').contains(button)).toBe(false);
    expect(screen.getByTestId('coin-pair-back').contains(button)).toBe(false);
    expect(button.className).toContain('z-[3]');
    expect(button.className).toContain('pointer-events-none');
  });

  it('has two circular hit areas that take pointer events', () => {
    renderPair({ onSwap: vi.fn(), swapLabel: 'Swap' });
    const areas = Array.from(screen.getByTestId('coin-pair-swap').querySelectorAll('span'));
    const hits = areas.filter((el) => el.className.includes('pointer-events-auto'));

    expect(hits).toHaveLength(2);
    for (const hit of hits) expect(hit.className).toContain('rounded-full');
  });

  it('keeps the same button element focused across a swap', () => {
    const onSwap = vi.fn();
    const { rerender } = renderPair({ front: 'obverse', onSwap, swapLabel: 'Show reverse' });
    const button = screen.getByTestId('coin-pair-swap');
    button.focus();
    expect(document.activeElement).toBe(button);

    rerender(<CoinPair coin={makeCoin()} front="reverse" size="card" owned={false} onSwap={onSwap} swapLabel="Show obverse" />);

    expect(screen.getByTestId('coin-pair-swap')).toBe(button);
    expect(document.activeElement).toBe(button);
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
  });
});

describe('CoinPair: disc alts (coin page)', () => {
  it('gives each disc role img and its alt', () => {
    renderPair({
      size: 'plate',
      discAlts: { obverse: 'Obverse of 1909-S VDB', reverse: 'Reverse of 1909-S VDB, no photo yet' },
    });

    const front = screen.getByTestId('coin-pair-front');
    const back = screen.getByTestId('coin-pair-back');
    expect(front).toHaveAttribute('role', 'img');
    expect(front).toHaveAttribute('aria-label', 'Obverse of 1909-S VDB');
    expect(back).toHaveAttribute('role', 'img');
    expect(back).toHaveAttribute('aria-label', 'Reverse of 1909-S VDB, no photo yet');
  });

  it('keeps the alts attached to their side after a swap', () => {
    renderPair({
      size: 'plate',
      front: 'reverse',
      discAlts: { obverse: 'Obverse alt', reverse: 'Reverse alt' },
    });

    expect(screen.getByTestId('coin-pair-front')).toHaveAttribute('aria-label', 'Reverse alt');
    expect(screen.getByTestId('coin-pair-back')).toHaveAttribute('aria-label', 'Obverse alt');
  });

  it('hides the discs from assistive technology without alts', () => {
    renderPair();

    expect(screen.getByTestId('coin-pair-front')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('coin-pair-back')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('coin-pair-front')).not.toHaveAttribute('role', 'img');
  });
});

describe('CoinPair: photos', () => {
  it('shows each side own photo in its disc', () => {
    const coin = makeCoin({ obverseImageUrl: 'https://example.com/o.jpg', reverseImageUrl: 'https://example.com/r.jpg' });
    renderPair({ coin, front: 'obverse' });

    expect(within(screen.getByTestId('coin-pair-front')).getByTestId('placeholder-coin-image')).toHaveAttribute(
      'src',
      'https://example.com/o.jpg',
    );
    expect(within(screen.getByTestId('coin-pair-back')).getByTestId('placeholder-coin-image')).toHaveAttribute(
      'src',
      'https://example.com/r.jpg',
    );
  });

  it('shows the two halves of a combined photo', () => {
    const coin = makeCoin({ combinedImageUrl: 'https://example.com/both.jpg', combinedObverseHalf: 'left' });
    renderPair({ coin, front: 'obverse' });

    expect(within(screen.getByTestId('coin-pair-front')).getByTestId('placeholder-coin-image')).toHaveAttribute('data-half', 'left');
    expect(within(screen.getByTestId('coin-pair-back')).getByTestId('placeholder-coin-image')).toHaveAttribute('data-half', 'right');
  });

  it('keeps each half with its side after a swap', () => {
    const coin = makeCoin({ combinedImageUrl: 'https://example.com/both.jpg', combinedObverseHalf: 'left' });
    renderPair({ coin, front: 'reverse' });

    expect(within(screen.getByTestId('coin-pair-front')).getByTestId('placeholder-coin-image')).toHaveAttribute('data-half', 'right');
    expect(within(screen.getByTestId('coin-pair-back')).getByTestId('placeholder-coin-image')).toHaveAttribute('data-half', 'left');
  });

  it('shows both own placeholders when a combined photo fails, without changing the front side', () => {
    const coin = makeCoin({ combinedImageUrl: 'https://example.com/both.jpg' });
    renderPair({ coin, front: 'obverse' });

    for (const image of screen.getAllByTestId('placeholder-coin-image')) fireEvent.error(image);

    expect(screen.queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('coin-pair-front')).getByTestId('placeholder-coin-year')).toBeInTheDocument();
    expect(within(screen.getByTestId('coin-pair-back')).getByTestId('placeholder-coin-numeral')).toBeInTheDocument();
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });

  it('shows the side placeholder when one side photo fails and leaves the other disc alone', () => {
    const coin = makeCoin({ obverseImageUrl: 'https://example.com/o.jpg', reverseImageUrl: 'https://example.com/r.jpg' });
    renderPair({ coin, front: 'obverse' });

    fireEvent.error(within(screen.getByTestId('coin-pair-front')).getByTestId('placeholder-coin-image'));

    expect(within(screen.getByTestId('coin-pair-front')).getByTestId('placeholder-coin-year')).toBeInTheDocument();
    expect(within(screen.getByTestId('coin-pair-back')).getByTestId('placeholder-coin-image')).toBeInTheDocument();
  });
});
