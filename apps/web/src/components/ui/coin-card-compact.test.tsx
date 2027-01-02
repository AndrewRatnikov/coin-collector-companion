/**
 * Tests for: CoinCard (density, titleOverride, ownedStatusLabel, linkToCoin, readOnly) and Badge size
 * Contract source: runs/run_20261117_063301/plan.md § Interface Contract → CoinCard (additions), Badge (addition)
 *                   runs/run_20261203_215929/plan.md § Interface Contract → CoinCard (changed)
 * Covers criteria: #10 (from prd.md); the pair in the compact well and the uncontrolled swap (run_20261203_215929)
 *
 * coin-card.test.tsx and badge.test.tsx are unchanged: every new prop is optional and the defaults keep
 * today's output, which the "defaults" tests below also pin.
 *
 * run_20261203_215929: BASE spreads NO_COIN_PHOTOS. A card now holds a coin pair with one swap button, so
 * the "no button" checks of the read-only card ignore coin-pair-swap, and a new block covers the pair at
 * both densities.
 *
 * CONTRACT_GAPs: none
 */

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin } from '@coin-collector/shared';
import { Badge } from '@/components/ui/badge';
import { CoinCard, type CoinCardProps } from '@/components/ui/coin-card';
import en from '@/lib/i18n/locales/en';

const BASE: CatalogCoin = {
  id: 'sample-1909-S-VDB',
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
  material: 'Bronze',
  mintage: null,
  isKeyDate: true,
  status: 'approved',
  submittedAt: null,
  createdAt: new Date('2026-11-16T00:00:00Z'),
  updatedAt: new Date('2026-11-16T00:00:00Z'),
};

const PLAIN: CatalogCoin = { ...BASE, id: 'sample-1910', year: 1910, mintMark: '', variety: '', isKeyDate: false };

function renderCard(over: Partial<CoinCardProps> = {}) {
  return render(<CoinCard coin={BASE} owned={false} {...over} />);
}

function buttonsWithoutSwap(root: HTMLElement): HTMLElement[] {
  return within(root)
    .queryAllByRole('button')
    .filter((b) => b.getAttribute('data-testid') !== 'coin-pair-swap');
}

describe('CoinCard: defaults are unchanged', () => {
  it('is data-density="default" with eyebrow, subtitle, link and toggle', () => {
    renderCard();

    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-density', 'default');
    expect(screen.getByTestId('coin-card-eyebrow')).toBeInTheDocument();
    expect(screen.getByTestId('coin-card-subtitle')).toBeInTheDocument();
    expect(screen.getByTestId('coin-card-link')).toHaveAttribute('href', '/catalog/sample-1909-S-VDB');
    expect(screen.getByTestId('status-toggle')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-check')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card-title')).toHaveTextContent(/^1909-S VDB$/);
  });

  it('keeps the key-date badge inside the well at default density', () => {
    renderCard();

    const badge = screen.getByTestId('badge');
    expect(within(screen.getByTestId('coin-card-well')).getByTestId('badge')).toBe(badge);
    expect(badge).toHaveAttribute('data-size', 'default');
  });

  it('shows the translated owned label by default', () => {
    renderCard({ owned: true });

    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(en['ui.coin.statusOwned']);
  });
});

describe('CoinCard: the coin pair at both densities (run_20261203_215929)', () => {
  it('draws one pair in the well at default density, sized for a card', () => {
    renderCard();

    const pair = within(screen.getByTestId('coin-card-well')).getByTestId('coin-pair');
    expect(pair).toHaveAttribute('data-size', 'card');
    expect(pair).toHaveAttribute('data-front', 'obverse');
    expect(screen.getAllByTestId('coin-pair')).toHaveLength(1);
  });

  it('draws the same pair in the compact well, at the same size (the compact override is gone)', () => {
    renderCard({ density: 'compact' });

    const pair = within(screen.getByTestId('coin-card-well')).getByTestId('coin-pair');
    expect(pair).toHaveAttribute('data-size', 'card');
    expect(screen.getAllByTestId('coin-pair')).toHaveLength(1);
  });

  it('swaps the pair on its own when the card is used standalone (no onSwap), and swaps back', () => {
    renderCard({ density: 'compact' });
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });

  it('is controlled by swapped and onSwap when onSwap is given: a click only calls onSwap', () => {
    const onSwap = vi.fn();
    renderCard({ density: 'compact', swapped: false, onSwap });

    fireEvent.click(screen.getByTestId('coin-pair-swap'));

    expect(onSwap).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });

  it('puts the reverse in front when swapped is true, and the default side decides what swapped means', () => {
    const { unmount } = renderCard({ swapped: true, onSwap: vi.fn() });
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
    unmount();

    renderCard({ coin: { ...BASE, defaultSide: 'reverse' }, swapped: true, onSwap: vi.fn() });
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });

  it('labels the swap button with the side it brings forward', () => {
    renderCard();

    const swap = screen.getByTestId('coin-pair-swap');
    expect(swap).toHaveAttribute('aria-label', expect.stringContaining('United States 1 Cent (1909 S)'));
    expect(swap).toHaveAttribute('title', swap.getAttribute('aria-label') as string);
  });

  it('has no swap button in select mode', () => {
    renderCard({ selectMode: true, onSelect: vi.fn() });

    expect(screen.queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-pair')).toBeInTheDocument();
  });
});

describe('CoinCard: density="compact"', () => {
  it('reports data-density="compact"', () => {
    renderCard({ density: 'compact' });

    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-density', 'compact');
  });

  it('drops the eyebrow and the subtitle that the default density shows for the same coin', () => {
    const { unmount } = renderCard();
    expect(screen.getByTestId('coin-card-eyebrow')).toBeInTheDocument();
    expect(screen.getByTestId('coin-card-subtitle')).toBeInTheDocument();
    unmount();

    renderCard({ density: 'compact' });

    expect(screen.queryByTestId('coin-card-eyebrow')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-subtitle')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card-title')).toBeInTheDocument();
  });

  it('moves the key-date badge out of the well into the body as a small badge', () => {
    renderCard({ density: 'compact' });

    const badge = screen.getByTestId('badge');
    expect(badge).toHaveAttribute('data-variant', 'key-date');
    expect(badge).toHaveAttribute('data-size', 'small');
    expect(within(screen.getByTestId('coin-card-well')).queryByTestId('badge')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card')).toContainElement(badge);
  });

  it('shows no badge for a coin that is not a key date', () => {
    renderCard({ coin: PLAIN, density: 'compact' });

    expect(screen.queryByTestId('badge')).not.toBeInTheDocument();
  });

  it('has no hover or focus lift classes, which the default density has', () => {
    const { unmount } = renderCard();
    expect(screen.getByTestId('coin-card').className).toMatch(/translate-y/);
    unmount();

    renderCard({ density: 'compact' });

    expect(screen.getByTestId('coin-card').className).not.toMatch(/translate-y/);
  });
});

describe('CoinCard: titleOverride', () => {
  it('replaces the getCoinName title', () => {
    renderCard({ titleOverride: '1909-S VDB (sample)' });

    expect(screen.getByTestId('coin-card-title')).toHaveTextContent(/^1909-S VDB \(sample\)$/);
  });

  it('follows the value it is given', () => {
    const { unmount } = renderCard({ titleOverride: 'First' });
    expect(screen.getByTestId('coin-card-title')).toHaveTextContent(/^First$/);
    unmount();

    renderCard({ titleOverride: 'Second' });

    expect(screen.getByTestId('coin-card-title')).toHaveTextContent(/^Second$/);
  });

  it('works together with compact density', () => {
    renderCard({ coin: PLAIN, density: 'compact', titleOverride: '1910' });

    expect(screen.getByTestId('coin-card-title')).toHaveTextContent(/^1910$/);
  });
});

describe('CoinCard: ownedStatusLabel', () => {
  it('replaces the owned status text', () => {
    renderCard({ owned: true, ownedStatusLabel: 'Have it' });

    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^Have it$/);
  });

  it('is ignored while the coin is missing, where missingStatusLabel applies', () => {
    renderCard({ owned: false, ownedStatusLabel: 'Have it', missingStatusLabel: 'Need it' });

    const status = screen.getByTestId('coin-card-status');
    expect(status).toHaveTextContent(/^Need it$/);
    expect(status).not.toHaveTextContent('Have it');
  });
});

describe('CoinCard: linkToCoin', () => {
  it('renders no link and keeps the title as plain text when false', () => {
    renderCard({ linkToCoin: false });

    expect(screen.queryByTestId('coin-card-link')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card-title')).toBeInTheDocument();
    expect(within(screen.getByTestId('coin-card')).queryByRole('link')).not.toBeInTheDocument();
  });

  it('renders the link to the coin page when true', () => {
    renderCard({ linkToCoin: true });

    expect(screen.getByTestId('coin-card-link')).toHaveAttribute('href', '/catalog/sample-1909-S-VDB');
  });
});

describe('CoinCard: readOnly', () => {
  it('replaces the StatusToggle with an aria-hidden check and leaves no button but the swap', () => {
    renderCard({ readOnly: true, owned: true });

    const check = screen.getByTestId('coin-card-check');
    expect(check).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByTestId('status-toggle')).not.toBeInTheDocument();
    expect(buttonsWithoutSwap(screen.getByTestId('coin-card'))).toHaveLength(0);
  });

  it('does not call onToggle when the check is clicked', () => {
    const onToggle = vi.fn();
    renderCard({ readOnly: true, onToggle });

    fireEvent.click(screen.getByTestId('coin-card-check'));

    expect(onToggle).not.toHaveBeenCalled();
  });

  it('draws the owned check solid and the missing check dashed', () => {
    const owned = renderCard({ readOnly: true, owned: true });
    const ownedHtml = screen.getByTestId('coin-card-check').outerHTML;
    owned.unmount();

    renderCard({ readOnly: true, owned: false });
    const missingHtml = screen.getByTestId('coin-card-check').outerHTML;

    expect(ownedHtml).not.toContain('border-dashed');
    expect(missingHtml).toContain('border-dashed');
    expect(ownedHtml).not.toBe(missingHtml);
  });

  it('keeps the data-state on the card so owned and missing stay distinguishable', () => {
    const owned = renderCard({ readOnly: true, owned: true });
    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-state', 'owned');
    owned.unmount();

    renderCard({ readOnly: true, owned: false });

    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-state', 'missing');
  });

  it('shows the StatusToggle and no check by default', () => {
    renderCard({ owned: true });

    expect(screen.getByTestId('status-toggle')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-check')).not.toBeInTheDocument();
  });

  it('combines with compact density as the landing demo does', () => {
    renderCard({
      readOnly: true,
      density: 'compact',
      linkToCoin: false,
      titleOverride: '1909-S VDB',
      ownedStatusLabel: 'Owned',
      missingStatusLabel: 'Missing',
    });

    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-density', 'compact');
    expect(screen.getByTestId('coin-card-check')).toBeInTheDocument();
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^Missing$/);
    expect(screen.queryByTestId('coin-card-link')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-toggle')).not.toBeInTheDocument();
  });
});

describe('CoinCard: toggleOnCardClick (run_20270102_091853)', () => {
  const sample: Partial<CoinCardProps> = {
    density: 'compact',
    linkToCoin: false,
    swappable: false,
    toggleOnCardClick: true,
    titleOverride: '1909-S VDB',
  };

  it('has one button, the whole card, holding the well, pair, title, status and tick', () => {
    renderCard({ ...sample, toggleLabel: 'Toggle this coin' });

    const toggle = screen.getByTestId('coin-card-toggle');
    expect(toggle.tagName).toBe('BUTTON');
    expect(toggle).toHaveAttribute('type', 'button');
    expect(toggle).toHaveAccessibleName('Toggle this coin');
    expect(within(screen.getByTestId('coin-card')).getAllByRole('button')).toEqual([toggle]);
    for (const id of ['coin-card-well', 'coin-pair', 'coin-card-title', 'coin-card-status', 'coin-card-check']) {
      expect(toggle).toContainElement(screen.getByTestId(id));
    }
    expect(screen.getByTestId('coin-card-check')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByTestId('status-toggle')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
    expect(toggle).toHaveClass('focus-visible:outline-2');
  });

  it('is pressed when owned and not when missing, with the default name following', () => {
    const { unmount } = renderCard({ ...sample, owned: false });
    expect(screen.getByTestId('coin-card-toggle')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('coin-card-toggle')).toHaveAccessibleName(
      en['ui.toggle.markOwned'].replace('{coin}', '1909-S VDB'),
    );
    unmount();

    renderCard({ ...sample, owned: true });
    expect(screen.getByTestId('coin-card-toggle')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('coin-card-toggle')).toHaveAccessibleName(
      en['ui.toggle.markMissing'].replace('{coin}', '1909-S VDB'),
    );
  });

  it.each(['coin-pair', 'coin-card-title', 'coin-card-status', 'coin-card-check', 'badge'])(
    'calls onToggle exactly once for a click on %s',
    (testId) => {
      const onToggle = vi.fn();
      renderCard({ ...sample, onToggle });

      fireEvent.click(screen.getByTestId(testId));

      expect(onToggle).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ['a visitor', { visitor: true }],
    ['select mode', { selectMode: true }],
    ['a read-only card', { readOnly: true }],
  ])('is ignored for %s', (_label, props) => {
    renderCard({ ...sample, ...props });

    expect(screen.getByTestId('coin-card')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-toggle')).not.toBeInTheDocument();
  });

  it('is off by default: the card keeps its StatusToggle', () => {
    renderCard({ density: 'compact' });

    expect(screen.getByTestId('status-toggle')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-toggle')).not.toBeInTheDocument();
  });
});

describe('CoinCard: swappable={false} (run_20270102_091853)', () => {
  it.each(['obverse', 'reverse'] as const)('has no swap button and shows the default side (%s)', (defaultSide) => {
    renderCard({ coin: { ...BASE, defaultSide }, swappable: false });

    expect(screen.queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', defaultSide);
  });

  it('ignores swapped and onSwap', () => {
    renderCard({ swappable: false, swapped: true, onSwap: vi.fn() });

    expect(screen.queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });
});

describe('Badge: size', () => {
  it('defaults to data-size="default" with the 22px height', () => {
    render(<Badge variant="key-date" />);

    const badge = screen.getByTestId('badge');
    expect(badge).toHaveAttribute('data-size', 'default');
    expect(badge.className).toContain('h-[22px]');
    expect(badge.className).not.toContain('h-[18px]');
  });

  it('size="small" sets data-size and the 18px height with 10px text', () => {
    render(<Badge variant="key-date" size="small" />);

    const badge = screen.getByTestId('badge');
    expect(badge).toHaveAttribute('data-size', 'small');
    expect(badge.className).toContain('h-[18px]');
    expect(badge.className).toContain('text-[10px]');
    expect(badge.className).not.toContain('h-[22px]');
  });

  it('keeps the label and variant at the small size', () => {
    render(
      <Badge variant="in-set" size="small">
        Sample
      </Badge>,
    );

    const badge = screen.getByTestId('badge');
    expect(badge).toHaveTextContent('Sample');
    expect(badge).toHaveAttribute('data-variant', 'in-set');
  });
});
