/**
 * Tests for: CoinCard
 * Contract source: runs/run_20261017_142658/plan.md § Interface Contract → Component: CoinCard
 * Extended by: runs/run_20261019_073415/plan.md § Interface Contract → Component: CoinCard (MODIFY, additive)
 *              runs/run_20261103_192441/plan.md § Interface Contract → Component: CoinCard (MODIFY)
 *              runs/run_20261203_215929/plan.md § Interface Contract → Component: CoinCard (changed)
 *              runs/run_20261212_220243/plan.md § Interface Contract → Component: CoinCard
 * Covers criteria: #8, #16 (from prd.md): owned, missing, pending, failed, key date, selected, visitor
 *                  run_20261019_073415: #8, #10 (toggleLabel, missingStatusLabel)
 *                  run_20261103_192441: #5, #6, #10 (needsUpgrade state)
 *                  run_20261203_215929: #8, #9, #15 (pair in the well, swap, select mode)
 *                  run_20261212_220243: #17 (×N badge and note mark in the well)
 *
 * The pending status text waits 150ms (useDelayedPending), so that block uses fake timers.
 * run_20261212_220243: new props `copies` (default 1) and `hasNote` (default false); when owned and not a visitor the
 * card shows `coin-card-copies` then `coin-card-note` in the well, also in select mode. A new block at the end covers
 * them; all earlier tests are unchanged.
 *
 * run_20270102_091853: the key date badge wrapper (coin-card-key-date) and the `seriesLine` prop.
 *
 * CONTRACT_GAPS: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NO_COIN_PHOTOS, type CatalogCoin } from '@coin-collector/shared';
import { CoinCard, type CoinCardProps } from '@/components/ui/coin-card';
import en from '@/lib/i18n/locales/en';

const BASE: CatalogCoin = {
  id: 'coin-donetsk',
  country: 'Ukraine',
  denomination: '10 Hryvnias',
  year: 2025,
  mintMark: '',
  variety: 'We Are Strong. We Are Together: Donetsk Oblast',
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
};

const KEY_COIN: CatalogCoin = {
  ...BASE,
  id: 'coin-vdb',
  country: 'United States',
  denomination: '1 Cent',
  year: 1909,
  mintMark: 'S',
  variety: 'VDB',
  name: 'Lincoln Wheat Cent',
  material: 'Bronze',
  isKeyDate: true,
};

const PLAIN_COIN: CatalogCoin = {
  ...BASE,
  id: 'coin-25k',
  country: 'Ukraine',
  denomination: '25 Kopiyok',
  year: 1992,
  variety: '',
  name: 'Ukraine 25 Kopiyok',
  material: null,
};

function renderCard(over: Partial<CoinCardProps> = {}) {
  const onToggle = vi.fn();
  const onSelect = vi.fn();
  const utils = render(<CoinCard coin={BASE} owned={false} onToggle={onToggle} onSelect={onSelect} {...over} />);
  return { onToggle, onSelect, ...utils };
}

describe('CoinCard: content', () => {
  it('shows the getCoinName eyebrow, title and subtitle', () => {
    renderCard();

    expect(screen.getByTestId('coin-card-eyebrow')).toHaveTextContent(/^We Are Strong\. We Are Together$/);
    expect(screen.getByTestId('coin-card-title')).toHaveTextContent(/^Donetsk Oblast$/);
    expect(screen.getByTestId('coin-card-subtitle')).toHaveTextContent(/^Ukraine · 10 Hryvnias · 2025$/);
  });

  it('shows a different coin\'s own parts (not constants)', () => {
    renderCard({ coin: KEY_COIN });

    expect(screen.getByTestId('coin-card-title')).toHaveTextContent(/^1909-S VDB$/);
    expect(screen.getByTestId('coin-card-eyebrow')).toHaveTextContent(/^Lincoln Wheat Cent$/);
    expect(screen.getByTestId('coin-card-subtitle')).toHaveTextContent(/^United States · 1 Cent$/);
  });

  it('omits the eyebrow element when the coin has none', () => {
    renderCard({ coin: PLAIN_COIN });

    expect(screen.queryByTestId('coin-card-eyebrow')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card-title')).toHaveTextContent(/^25 Kopiyok$/);
    expect(screen.getByTestId('coin-card-subtitle')).toHaveTextContent(/^Ukraine · 1992$/);
  });

  it('hides the eyebrow when hideEyebrow is set', () => {
    renderCard({ hideEyebrow: true });

    expect(screen.queryByTestId('coin-card-eyebrow')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card-title')).toHaveTextContent('Donetsk Oblast');
  });

  it('puts the title inside a stretched link to the coin page', () => {
    renderCard();
    const link = screen.getByTestId('coin-card-link');

    expect(link.tagName).toBe('A');
    expect(link).toHaveAttribute('href', '/catalog/coin-donetsk');
    expect(within(link).getByTestId('coin-card-title')).toBeInTheDocument();
    expect(link.className).toContain('after:absolute');
    expect(link.className).toContain('after:inset-0');
  });

  it('links each coin to its own id', () => {
    renderCard({ coin: KEY_COIN });
    expect(screen.getByTestId('coin-card-link')).toHaveAttribute('href', '/catalog/coin-vdb');
  });

  it('exposes the coin id on the root', () => {
    renderCard();
    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-coin-id', 'coin-donetsk');
  });
});

describe('CoinCard: coin well', () => {
  it('renders the pair in the well, toned by the material, with the well as the container', () => {
    renderCard();
    const well = screen.getByTestId('coin-card-well');

    expect(within(well).getByTestId('coin-pair')).toHaveAttribute('data-size', 'card');
    expect(well.className).toContain('@container');
    for (const coin of within(well).getAllByTestId('placeholder-coin')) {
      expect(coin).toHaveAttribute('data-tone', 'gold');
    }
  });

  it('starts with the shown side in front: the obverse year face, then the reverse numeral behind', () => {
    renderCard();
    const well = screen.getByTestId('coin-card-well');

    expect(within(well).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
    expect(within(within(well).getByTestId('coin-pair-front')).getByTestId('placeholder-coin-year')).toHaveTextContent('2025');
    expect(within(within(well).getByTestId('coin-pair-back')).getByTestId('placeholder-coin-numeral')).toHaveTextContent('10');
  });

  it('starts with the reverse in front for a reverse-default coin', () => {
    renderCard({ coin: { ...BASE, defaultSide: 'reverse' } });

    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
  });

  it('shows the photos of both sides when the coin has them', () => {
    renderCard({
      coin: {
        ...BASE,
        obverseImageUrl: 'https://example.com/donetsk-o.jpg',
        reverseImageUrl: 'https://example.com/donetsk-r.jpg',
      },
    });
    const well = screen.getByTestId('coin-card-well');

    expect(within(within(well).getByTestId('coin-pair-front')).getByTestId('placeholder-coin-image')).toHaveAttribute(
      'src',
      'https://example.com/donetsk-o.jpg',
    );
    expect(within(within(well).getByTestId('coin-pair-back')).getByTestId('placeholder-coin-image')).toHaveAttribute(
      'src',
      'https://example.com/donetsk-r.jpg',
    );
  });

  it('puts the photo side in front when only the other default side lacks one', () => {
    renderCard({ coin: { ...BASE, defaultSide: 'obverse', reverseImageUrl: 'https://example.com/donetsk-r.jpg' } });

    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
  });

  it('fades the pair as one layer when it is missing and the viewer is the owner', () => {
    renderCard({ owned: false });
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-missing', 'true');
  });

  it('does not fade an owned coin', () => {
    renderCard({ owned: true });
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-missing', 'false');
  });

  it('does not fade the coin for a visitor, even though it is not owned', () => {
    renderCard({ owned: false, visitor: true });
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-missing', 'false');
  });

  it('gives the front disc the owned ring colour only for an owned coin', () => {
    const { unmount } = renderCard({ owned: true });
    expect(screen.getByTestId('coin-pair-front').outerHTML).toContain('ring-accent-200');
    unmount();

    renderCard({ owned: false });
    expect(screen.getByTestId('coin-pair-front').outerHTML).toContain('ring-neutral-200');
  });

  it('keeps the discs decorative (aria-hidden) on a card', () => {
    renderCard();

    expect(screen.getByTestId('coin-pair-front')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('coin-pair-back')).toHaveAttribute('aria-hidden', 'true');
  });

  it('puts a key-date badge in the well of a key-date coin only', () => {
    const { unmount } = renderCard({ coin: KEY_COIN });
    const badge = within(screen.getByTestId('coin-card-well')).getByTestId('badge');
    expect(badge).toHaveAttribute('data-variant', 'key-date');
    expect(badge).toHaveTextContent('★ Key date');
    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-key-date', 'true');
    unmount();

    renderCard({ coin: BASE });
    expect(screen.queryByTestId('badge')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card')).not.toHaveAttribute('data-key-date', 'true');
  });
});

describe('CoinCard: swap', () => {
  it('has one swap button named for the side it brings forward, with the coin label', () => {
    renderCard();
    const button = screen.getByTestId('coin-pair-swap');

    expect(button).toHaveAttribute('aria-label', 'Show reverse of Ukraine 10 Hryvnias (2025)');
    expect(button).toHaveAttribute('title', 'Show reverse of Ukraine 10 Hryvnias (2025)');
  });

  it('names the obverse when the reverse is in front', () => {
    renderCard({ coin: { ...BASE, defaultSide: 'reverse' } });

    expect(screen.getByTestId('coin-pair-swap').getAttribute('aria-label')).toMatch(/^Show obverse of /);
  });

  it('is named for the coin it belongs to', () => {
    renderCard({ coin: KEY_COIN });

    const label = screen.getByTestId('coin-pair-swap').getAttribute('aria-label') ?? '';
    expect(label).toBe('Show reverse of United States 1 Cent (1909 S)');
    expect(label).not.toContain('Ukraine');
  });

  it('swaps the pair on click when uncontrolled and swaps back on a second click', () => {
    renderCard();

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
    expect(screen.getByTestId('coin-pair-swap').getAttribute('aria-label')).toMatch(/^Show obverse of /);

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });

  it('does not toggle ownership or open the coin when swapping', () => {
    const { onToggle, onSelect } = renderCard();

    fireEvent.click(screen.getByTestId('coin-pair-swap'));

    expect(onToggle).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('is controlled by swapped and onSwap when onSwap is given', () => {
    const onSwap = vi.fn();
    const { rerender, onToggle } = renderCard({ swapped: false, onSwap });

    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(onSwap).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');

    rerender(<CoinCard coin={BASE} owned={false} onToggle={onToggle} swapped onSwap={onSwap} />);
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
  });

  it('shows the other side first when swapped is set from the start', () => {
    renderCard({ swapped: true, onSwap: vi.fn() });

    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
  });

  it('keeps the swap when ownership changes', () => {
    const onSwap = vi.fn();
    const { rerender, onToggle } = renderCard({ swapped: true, onSwap, owned: false });

    rerender(<CoinCard coin={BASE} owned onToggle={onToggle} swapped onSwap={onSwap} />);

    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
  });

  it('keeps an uncontrolled swap when ownership changes', () => {
    const { rerender, onToggle } = renderCard({ owned: false });
    fireEvent.click(screen.getByTestId('coin-pair-swap'));

    rerender(<CoinCard coin={BASE} owned onToggle={onToggle} />);

    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
  });

  it('swaps one card without changing another', () => {
    render(
      <div>
        <CoinCard coin={BASE} owned={false} onToggle={vi.fn()} />
        <CoinCard coin={KEY_COIN} owned={false} onToggle={vi.fn()} />
      </div>,
    );
    const [first, second] = screen.getAllByTestId('coin-card');

    fireEvent.click(within(first).getByTestId('coin-pair-swap'));

    expect(within(first).getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
    expect(within(second).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });

  it('has no swap button in select mode, and the select button still covers the card', () => {
    const { onSelect } = renderCard({ selectMode: true });

    expect(screen.queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-pair')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('coin-card-select'));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('keeps the side in front in select mode when it was swapped', () => {
    renderCard({ selectMode: true, swapped: true, onSwap: vi.fn() });

    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
    expect(screen.queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
  });

  it('keeps the swap button for a visitor', () => {
    renderCard({ visitor: true });

    expect(screen.getByTestId('coin-pair-swap')).toBeInTheDocument();
  });

  it('keeps the swap on a card whose photo failed to load', () => {
    renderCard({ coin: { ...BASE, obverseImageUrl: 'https://example.com/o.jpg' } });

    fireEvent.error(screen.getByTestId('placeholder-coin-image'));

    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
    fireEvent.click(screen.getByTestId('coin-pair-swap'));
    expect(screen.getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
  });
});

describe('CoinCard: states', () => {
  it('owned: tinted card, owned data-state, "In collection", check is pressed', () => {
    renderCard({ owned: true });
    const card = screen.getByTestId('coin-card');

    expect(card).toHaveAttribute('data-state', 'owned');
    expect(card).toHaveAttribute('data-status', 'idle');
    expect(card.className).toContain('bg-accent-100');
    expect(card.className).toContain('border-accent-400');
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^In collection$/);
    expect(screen.getByTestId('status-toggle')).toHaveAttribute('aria-pressed', 'true');
  });

  it('missing: neutral card, missing data-state, "Missing", check is not pressed', () => {
    renderCard({ owned: false });
    const card = screen.getByTestId('coin-card');

    expect(card).toHaveAttribute('data-state', 'missing');
    expect(card.className).toContain('bg-neutral-100');
    expect(card.className).not.toContain('bg-accent-100');
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^Missing$/);
    expect(screen.getByTestId('status-toggle')).toHaveAttribute('aria-pressed', 'false');
  });

  it('failed: danger border, alert "Couldn’t save" and a Retry button that calls onToggle', () => {
    const { onToggle } = renderCard({ owned: false, status: 'failed' });
    const card = screen.getByTestId('coin-card');

    expect(card).toHaveAttribute('data-status', 'failed');
    expect(card.className).toContain('border-danger');
    const status = screen.getByTestId('coin-card-status');
    expect(status).toHaveTextContent('Couldn’t save');
    expect(within(card).getByRole('alert')).toHaveTextContent('Couldn’t save');

    const retry = screen.getByTestId('coin-card-retry');
    expect(retry).toHaveTextContent('Retry');
    fireEvent.click(retry);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('failed wins over owned in the status text', () => {
    renderCard({ owned: true, status: 'failed' });
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent('Couldn’t save');
    expect(screen.getByTestId('coin-card-status')).not.toHaveTextContent('In collection');
  });

  it('shows no Retry button and no danger border unless the card failed', () => {
    renderCard({ owned: true, status: 'idle' });
    expect(screen.queryByTestId('coin-card-retry')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card').className).not.toContain('border-danger');
  });

  it('passes the pending and failed status down to the check', () => {
    const { rerender, onToggle } = renderCard({ status: 'pending' });
    expect(screen.getByTestId('status-toggle')).toHaveAttribute('data-state', 'pending');
    expect(screen.getByTestId('status-toggle')).toBeDisabled();
    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-status', 'pending');

    rerender(<CoinCard coin={BASE} owned={false} status="failed" onToggle={onToggle} />);
    expect(screen.getByTestId('status-toggle')).toHaveAttribute('data-state', 'failed');
  });

  it('selected: outlined card and data-selected', () => {
    const { unmount } = renderCard({ selectMode: true, selected: true });
    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-selected', 'true');
    expect(screen.getByTestId('coin-card').className).toContain('outline-accent-700');
    unmount();

    renderCard({ selectMode: true, selected: false });
    expect(screen.getByTestId('coin-card')).not.toHaveAttribute('data-selected', 'true');
    expect(screen.getByTestId('coin-card').className).not.toContain('outline-accent-700');
  });

  it('visitor: neutral card, visitor data-state, no status line, no check', () => {
    renderCard({ owned: true, visitor: true });
    const card = screen.getByTestId('coin-card');

    expect(card).toHaveAttribute('data-state', 'visitor');
    expect(card.className).toContain('bg-neutral-100');
    expect(card.className).not.toContain('bg-accent-100');
    expect(screen.queryByTestId('coin-card-status')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-toggle')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card-link')).toBeInTheDocument();
  });
});

describe('CoinCard: the check', () => {
  it('is named for the coin title and toggles ownership without being part of the link', () => {
    const { onToggle } = renderCard({ owned: false });
    const toggle = screen.getByTestId('status-toggle');

    expect(toggle).toHaveAttribute('aria-label', 'Mark Donetsk Oblast as owned');
    expect(screen.getByTestId('coin-card-link').contains(toggle)).toBe(false);
    expect(toggle.className).toContain('absolute');
    expect(toggle.className).toContain('z-[3]');

    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('flips its name with ownership and follows the coin title', () => {
    renderCard({ owned: true, coin: KEY_COIN });
    expect(screen.getByTestId('status-toggle')).toHaveAttribute('aria-label', 'Mark 1909-S VDB as missing');
  });

  it('renders the check as the check variant', () => {
    renderCard();
    expect(screen.getByTestId('status-toggle')).toHaveAttribute('data-variant', 'check');
  });
});

describe('CoinCard: select mode', () => {
  it('replaces the link and the check with a full-card select button', () => {
    renderCard({ selectMode: true });

    expect(screen.queryByTestId('coin-card-link')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-toggle')).not.toBeInTheDocument();
    const select = screen.getByTestId('coin-card-select');
    expect(select.tagName).toBe('BUTTON');
    expect(select.className).toContain('absolute');
    expect(select.className).toContain('inset-0');
    expect(screen.getByTestId('coin-card-title')).toHaveTextContent('Donetsk Oblast');
  });

  it('reflects the selection in aria-pressed and names the coin', () => {
    const { unmount } = renderCard({ selectMode: true, selected: false });
    expect(screen.getByTestId('coin-card-select')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('coin-card-select')).toHaveAttribute('aria-label', 'Select Donetsk Oblast');
    unmount();

    renderCard({ selectMode: true, selected: true, coin: KEY_COIN });
    expect(screen.getByTestId('coin-card-select')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('coin-card-select')).toHaveAttribute('aria-label', 'Select 1909-S VDB');
  });

  it('calls onSelect on click', () => {
    const { onSelect, onToggle } = renderCard({ selectMode: true });
    fireEvent.click(screen.getByTestId('coin-card-select'));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('has no select button outside select mode', () => {
    renderCard();
    expect(screen.queryByTestId('coin-card-select')).not.toBeInTheDocument();
  });
});

describe('CoinCard: toggleLabel (run_20261019_073415)', () => {
  it('replaces the check\'s accessible name when missing', () => {
    renderCard({ owned: false, toggleLabel: 'Add Donetsk Oblast (2025) back to your collection' });
    expect(screen.getByTestId('status-toggle')).toHaveAttribute(
      'aria-label',
      'Add Donetsk Oblast (2025) back to your collection',
    );
  });

  it('replaces the check\'s accessible name when owned', () => {
    renderCard({ owned: true, toggleLabel: 'Remove Donetsk Oblast (2025) from your collection' });
    expect(screen.getByTestId('status-toggle')).toHaveAttribute(
      'aria-label',
      'Remove Donetsk Oblast (2025) from your collection',
    );
  });

  it('follows the value it is given', () => {
    const { rerender, onToggle } = renderCard({ owned: true, toggleLabel: 'First label' });
    expect(screen.getByTestId('status-toggle')).toHaveAttribute('aria-label', 'First label');

    rerender(<CoinCard coin={BASE} owned toggleLabel="Second label" onToggle={onToggle} />);
    expect(screen.getByTestId('status-toggle')).toHaveAttribute('aria-label', 'Second label');
  });

  it('keeps the default name when the prop is absent', () => {
    renderCard({ owned: false });
    expect(screen.getByTestId('status-toggle')).toHaveAttribute('aria-label', 'Mark Donetsk Oblast as owned');
  });

  it('leaves the pending and failed names alone', () => {
    const { rerender, onToggle } = renderCard({ owned: true, status: 'pending', toggleLabel: 'Custom label' });
    expect(screen.getByTestId('status-toggle')).toHaveAttribute('aria-label', 'Saving Donetsk Oblast');

    rerender(<CoinCard coin={BASE} owned status="failed" toggleLabel="Custom label" onToggle={onToggle} />);
    expect(screen.getByTestId('status-toggle')).toHaveAttribute(
      'aria-label',
      'Couldn’t save Donetsk Oblast. Try again',
    );
  });

  it('still calls onToggle on click', () => {
    const { onToggle } = renderCard({ owned: true, toggleLabel: 'Custom label' });
    fireEvent.click(screen.getByTestId('status-toggle'));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});

describe('CoinCard: missingStatusLabel (run_20261019_073415)', () => {
  it('replaces the status text of an idle missing card', () => {
    renderCard({ owned: false, missingStatusLabel: 'Removed' });

    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^Removed$/);
    expect(screen.getByTestId('coin-card-status')).not.toHaveTextContent('Missing');
    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-state', 'missing');
  });

  it('follows the value it is given', () => {
    renderCard({ owned: false, missingStatusLabel: 'Not here' });
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^Not here$/);
  });

  it('does not touch the owned status text', () => {
    renderCard({ owned: true, missingStatusLabel: 'Removed' });
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^In collection$/);
  });

  it('does not touch the failed status text', () => {
    renderCard({ owned: false, status: 'failed', missingStatusLabel: 'Removed' });

    expect(screen.getByTestId('coin-card-status')).toHaveTextContent('Couldn’t save');
    expect(screen.getByTestId('coin-card-status')).not.toHaveTextContent('Removed');
  });

  it('keeps "Missing" when the prop is absent', () => {
    renderCard({ owned: false });
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^Missing$/);
  });
});

describe('CoinCard: needsUpgrade (run_20261103_192441 criteria 5, 6, 10)', () => {
  it('owned + needsUpgrade: the status line holds the Upgrade badge instead of "In collection"', () => {
    renderCard({ owned: true, needsUpgrade: true });
    const status = screen.getByTestId('coin-card-status');

    expect(within(status).getByTestId('coin-card-upgrade')).toBeInTheDocument();
    expect(within(status).getByTestId('coin-card-upgrade')).toHaveTextContent('Upgrade');
    expect(status).not.toHaveTextContent('In collection');
    expect(screen.queryByTestId('upgrade-badge')).not.toBeInTheDocument();
  });

  it('sets data-upgrade="true" on the root, and "false" without needsUpgrade', () => {
    const { unmount } = renderCard({ owned: true, needsUpgrade: true });
    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-upgrade', 'true');
    unmount();

    renderCard({ owned: true });
    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-upgrade', 'false');
    expect(screen.queryByTestId('coin-card-upgrade')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^In collection$/);
  });

  it('is still owned: data-state owned, check pressed, accent background', () => {
    renderCard({ owned: true, needsUpgrade: true });
    const card = screen.getByTestId('coin-card');

    expect(card).toHaveAttribute('data-state', 'owned');
    expect(card.className).toContain('bg-accent-100');
    expect(screen.getByTestId('status-toggle')).toHaveAttribute('aria-pressed', 'true');
  });

  it('gets a dashed accent border', () => {
    const { unmount } = renderCard({ owned: true, needsUpgrade: true });
    const cls = screen.getByTestId('coin-card').className;
    expect(cls).toContain('border-dashed');
    expect(cls).toContain('border-accent-700');
    unmount();

    renderCard({ owned: true });
    expect(screen.getByTestId('coin-card').className).not.toContain('border-dashed');
  });

  it('keeps the grade chip next to the Upgrade badge when graded', () => {
    renderCard({ owned: true, needsUpgrade: true, grade: 'F' });

    expect(screen.getByTestId('coin-card-upgrade')).toBeInTheDocument();
    expect(screen.getByTestId('coin-card-grade')).toHaveTextContent(/^F$/);
  });

  it('has no effect on a missing card', () => {
    renderCard({ owned: false, needsUpgrade: true });

    expect(screen.queryByTestId('coin-card-upgrade')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-upgrade', 'false');
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^Missing$/);
  });

  it('has no effect for a visitor, even when owned', () => {
    renderCard({ owned: true, needsUpgrade: true, visitor: true });

    expect(screen.queryByTestId('coin-card-upgrade')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-status')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-upgrade', 'false');
    expect(screen.getByTestId('coin-card')).toHaveAttribute('data-state', 'visitor');
  });

  it('failed status text wins over the Upgrade badge, and the danger border wins', () => {
    renderCard({ owned: true, needsUpgrade: true, status: 'failed' });
    const card = screen.getByTestId('coin-card');

    expect(screen.getByTestId('coin-card-status')).toHaveTextContent('Couldn’t save');
    expect(screen.queryByTestId('coin-card-upgrade')).not.toBeInTheDocument();
    expect(card.className).toContain('border-danger');
    expect(card.className).not.toContain('border-accent-700');
  });

  it('the pending "Saving…" text takes precedence over the Upgrade badge', () => {
    vi.useFakeTimers();
    try {
      renderCard({ owned: true, needsUpgrade: true, status: 'pending' });
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^Saving…$/);
      expect(screen.queryByTestId('coin-card-upgrade')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('still calls onToggle from the check in the Upgrade state', () => {
    const { onToggle } = renderCard({ owned: true, needsUpgrade: true });
    fireEvent.click(screen.getByTestId('status-toggle'));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});

describe('CoinCard: pending status text', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the normal status for the first 149ms and shows "Saving…" from 150ms', () => {
    renderCard({ owned: false, status: 'pending' });
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^Missing$/);

    act(() => {
      vi.advanceTimersByTime(149);
    });
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^Missing$/);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^Saving…$/);
  });

  it('never shows "Saving…" when the save finishes inside the delay', () => {
    const { rerender, onToggle } = renderCard({ owned: false, status: 'pending' });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    rerender(<CoinCard coin={BASE} owned status="idle" onToggle={onToggle} />);
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(screen.getByTestId('coin-card-status')).toHaveTextContent(/^In collection$/);
  });
});

describe('CoinCard: copies and note mark (run_20261212_220243, criterion 17)', () => {
  it('shows ×N in the well of an owned coin with more than one copy', () => {
    renderCard({ owned: true, copies: 3 });
    const badge = within(screen.getByTestId('coin-card-well')).getByTestId('coin-card-copies');

    expect(badge).toHaveTextContent('×3');
    expect(badge).toHaveAttribute('aria-label', '3 copies');
  });

  it('shows the full number', () => {
    renderCard({ owned: true, copies: 9999 });
    expect(screen.getByTestId('coin-card-copies')).toHaveTextContent('×9,999');
  });

  it.each([undefined, 1])('shows no ×N for %s copies', (copies) => {
    renderCard({ owned: true, copies });
    expect(screen.queryByTestId('coin-card-copies')).not.toBeInTheDocument();
  });

  it('shows the note mark in the well only with hasNote', () => {
    const { unmount } = renderCard({ owned: true, hasNote: true });
    const mark = within(screen.getByTestId('coin-card-well')).getByTestId('coin-card-note');
    expect(mark).toHaveAttribute('aria-label', 'Has a note');
    unmount();

    renderCard({ owned: true });
    expect(screen.queryByTestId('coin-card-note')).not.toBeInTheDocument();
  });

  it('puts the ×N badge before the note mark', () => {
    renderCard({ owned: true, copies: 2, hasNote: true });
    const copies = screen.getByTestId('coin-card-copies');
    const note = screen.getByTestId('coin-card-note');

    expect(copies.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows neither for a missing coin, even when given values', () => {
    renderCard({ owned: false, copies: 5, hasNote: true });
    expect(screen.queryByTestId('coin-card-copies')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-note')).not.toBeInTheDocument();
  });

  it('shows neither for a visitor', () => {
    renderCard({ owned: true, visitor: true, copies: 5, hasNote: true });
    expect(screen.queryByTestId('coin-card-copies')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-note')).not.toBeInTheDocument();
  });

  it('keeps them in select mode', () => {
    renderCard({ owned: true, selectMode: true, copies: 4, hasNote: true });
    expect(screen.getByTestId('coin-card-copies')).toHaveTextContent('×4');
    expect(screen.getByTestId('coin-card-note')).toBeInTheDocument();
  });

  it('never blocks the card link or the select button', () => {
    const { onSelect, unmount } = renderCard({ owned: true, selectMode: true, copies: 4, hasNote: true });
    fireEvent.click(screen.getByTestId('coin-card-copies'));
    fireEvent.click(screen.getByTestId('coin-card-select'));
    expect(onSelect).toHaveBeenCalled();
    unmount();

    renderCard({ owned: true, copies: 4, hasNote: true });
    expect(screen.getByTestId('coin-card-copies').className).toContain('pointer-events-none');
    expect(screen.getByTestId('coin-card-note').className).toContain('pointer-events-none');
    expect(screen.getByTestId('coin-card-link')).toBeInTheDocument();
  });
});

describe('CoinCard: the key date badge sits above the coin (run_20270102_091853)', () => {
  it('wraps the badge in a layer above the discs that takes no clicks', () => {
    renderCard({ coin: KEY_COIN });

    const wrapper = within(screen.getByTestId('coin-card-well')).getByTestId('coin-card-key-date');
    expect(wrapper).toHaveClass('pointer-events-none', 'z-[3]');
    const badge = within(wrapper).getByTestId('badge');
    expect(badge).toHaveAttribute('data-variant', 'key-date');
    expect(badge).toHaveClass('whitespace-normal');
    expect(badge).not.toHaveClass('whitespace-nowrap');
  });

  it.each([
    ['a coin that is not a key date', { coin: PLAIN_COIN }],
    ['a compact card', { coin: KEY_COIN, density: 'compact' as const }],
  ])('has no badge layer on %s', (_label, props) => {
    renderCard(props);

    expect(screen.queryByTestId('coin-card-key-date')).not.toBeInTheDocument();
  });

  it('keeps the full-card select button over it in select mode', () => {
    const { onSelect } = renderCard({ coin: KEY_COIN, selectMode: true });

    expect(screen.getByTestId('coin-card-key-date')).toBeInTheDocument();
    expect(screen.getByTestId('coin-card-select')).toHaveClass('z-[4]');
    fireEvent.click(screen.getByTestId('coin-card-select'));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

describe('CoinCard: seriesLine (run_20270102_091853)', () => {
  const album = { coin: KEY_COIN, titleOverride: '1909-S VDB', seriesLine: 'Lincoln Wheat Cent' };

  it('shows the title with the series under it, in place of the eyebrow and subtitle', () => {
    renderCard(album);

    expect(screen.getByTestId('coin-card-title')).toHaveTextContent(/^1909-S VDB$/);
    expect(screen.getByTestId('coin-card-series')).toHaveTextContent(/^Lincoln Wheat Cent$/);
    expect(screen.queryByTestId('coin-card-eyebrow')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-subtitle')).not.toBeInTheDocument();
  });

  it('names the link with the title and the series', () => {
    const { unmount } = renderCard(album);
    expect(screen.getByTestId('coin-card-link')).toHaveAccessibleName('1909-S VDB Lincoln Wheat Cent');
    unmount();

    renderCard({ coin: KEY_COIN, titleOverride: '1914-D', seriesLine: 'Lincoln Cent' });
    expect(screen.getByTestId('coin-card-link')).toHaveAccessibleName('1914-D Lincoln Cent');
  });

  it('adds "Collector only" to the link name of a coin left out of the numbers', () => {
    renderCard({ ...album, notCounted: true });

    expect(screen.getByTestId('coin-card-link')).toHaveAccessibleName(
      `1909-S VDB Lincoln Wheat Cent, ${en['ui.coin.collectorOnly']}`,
    );
  });

  it('changes nothing without seriesLine', () => {
    renderCard({ coin: KEY_COIN });

    expect(screen.queryByTestId('coin-card-series')).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-card-eyebrow')).toBeInTheDocument();
    expect(screen.getByTestId('coin-card-subtitle')).toBeInTheDocument();
    expect(screen.getByTestId('coin-card-link')).not.toHaveAttribute('aria-label');
  });
});
