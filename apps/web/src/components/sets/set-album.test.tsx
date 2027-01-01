/**
 * Tests for: SetAlbum (one year group's grid of CoinCards) and SetViewSwitch
 * Contract source: runs/run_20261017_210503/plan.md § Interface Contract → Component: SetAlbum (rewritten),
 *                  Component: SetViewSwitch (MODIFY)
 *                  runs/run_20261102_220909/plan.md § Interface Contract → Component: SetAlbum, CoinCard
 *                  runs/run_20261103_192441/plan.md § Interface Contract → Component: SetAlbum (MODIFY)
 *                  runs/run_20261203_215929/plan.md § Interface Contract → Swap plumbing (props)
 * Covers criteria: #1, #7, #8, #9, #14, #17 (earlier run); #6, #7 (run_20261102_220909);
 *                  #5, #6, #10, #11 (run_20261103_192441); swap props (run_20261203_215929)
 *
 * The previous SetAlbum (country/denomination pages with mint-mark tables, legend, decade/year
 * summaries) is gone in this run, so its tests are replaced. The SetViewSwitch tests are kept and
 * updated for Album-first order.
 *
 * Expected card text is computed with getCoinName so the tests do not hard-code the formatter.
 * Fixture-only change (run_20261102_194108): the GapSlot factory gains `grade: null`.
 * run_20261102_220909: the factory gains an optional `grade`; a new block covers the album card
 * grade chip (`coin-card-grade`): present for owned + graded, absent for ungraded, unowned, visitor.
 * run_20261103_192441: the factory gains an optional `needsUpgrade` (key absent when not given); a
 * new block covers the Upgrade state on cards (`coin-card-upgrade`).
 * run_20261203_215929: the coin spreads NO_COIN_PHOTOS, SetAlbum gets the required isSwapped and onSwap
 * props (renderAlbum supplies defaults), and a new block covers the swap.
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS, getCoinName, type CoinGrade, type GapSlot } from '@coin-collector/shared';
import { SetAlbum } from '@/components/sets/set-album';
import { SetViewSwitch } from '@/components/sets/set-view-switch';

function slot(
  position: number,
  id: string,
  over: {
    year: number;
    mintMark?: string;
    variety?: string;
    owned?: boolean;
    isKeyDate?: boolean;
    grade?: CoinGrade | null;
    needsUpgrade?: boolean;
  },
): GapSlot {
  return {
    id: `usc-${id}`,
    position,
    owned: over.owned ?? false,
    grade: over.grade ?? null,
    ...(over.needsUpgrade === undefined ? {} : { needsUpgrade: over.needsUpgrade }),
    coin: {
      id: `coin-${id}`,
      country: 'Ukraine',
      denomination: '10 Hryvnias',
      year: over.year,
      mintMark: over.mintMark ?? '',
      variety: over.variety ?? '',
      name: 'Ukraine Commemorative 10 Hryvnias',
      ...NO_COIN_PHOTOS,
      diameterMm: null,
      weightG: null,
      thicknessMm: null,
      material: null,
      mintage: null,
      isKeyDate: over.isKeyDate ?? false,
      status: 'approved',
      submittedAt: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    },
  };
}

const DONETSK = slot(0, 'donetsk', {
  year: 2025,
  variety: 'We Are Strong. We Are Together: Donetsk Oblast',
  owned: true,
});
const LUHANSK = slot(1, 'luhansk', {
  year: 2025,
  variety: 'We Are Strong. We Are Together: Luhansk Oblast',
  owned: false,
});
const ODESA = slot(2, 'odesa', {
  year: 2025,
  variety: 'We Are Strong. We Are Together: Odesa Oblast',
  owned: false,
  isKeyDate: true,
});

function renderAlbum(over: Partial<React.ComponentProps<typeof SetAlbum>> = {}) {
  const props = {
    slots: [DONETSK, LUHANSK, ODESA],
    visitor: false,
    selectMode: false,
    selectedCoinIds: new Set<string>(),
    statusFor: () => 'idle' as const,
    onToggle: vi.fn(),
    onSelect: vi.fn(),
    isSwapped: () => false,
    onSwap: vi.fn(),
    ...over,
  };
  const utils = render(<SetAlbum {...props} />);
  return { ...utils, onToggle: props.onToggle, onSelect: props.onSelect, onSwap: props.onSwap };
}

function itemFor(coinId: string) {
  const item = screen
    .getAllByTestId('set-album-item')
    .find((el) => el.getAttribute('data-coin-id') === coinId);
  if (!item) throw new Error(`no album item for ${coinId}`);
  return item;
}

describe('SetAlbum: grid structure (criteria 1, 7)', () => {
  it('renders one ul grid with one li item per slot, in the given order', () => {
    renderAlbum();

    const grid = screen.getByTestId('set-album-grid');
    expect(grid.tagName).toBe('UL');
    const items = screen.getAllByTestId('set-album-item');
    expect(items).toHaveLength(3);
    items.forEach((item) => expect(item.tagName).toBe('LI'));
    expect(items.map((i) => i.getAttribute('data-coin-id'))).toEqual([
      'coin-donetsk',
      'coin-luhansk',
      'coin-odesa',
    ]);
    expect(within(grid).getAllByTestId('coin-card')).toHaveLength(3);
  });

  it('keeps the order it is given (order depends on input, not on a hard-coded list)', () => {
    renderAlbum({ slots: [ODESA, DONETSK] });
    expect(screen.getAllByTestId('set-album-item').map((i) => i.getAttribute('data-coin-id'))).toEqual([
      'coin-odesa',
      'coin-donetsk',
    ]);
  });

  it('renders an empty grid for no slots', () => {
    renderAlbum({ slots: [] });
    expect(screen.queryAllByTestId('set-album-item')).toHaveLength(0);
  });

  it('uses a 2-column grid under 900px and auto-fill columns above', () => {
    renderAlbum();
    const cls = screen.getByTestId('set-album-grid').className;
    expect(cls).toContain('grid-cols-2');
    expect(cls).toContain('auto-fill');
  });
});

describe('SetAlbum: card text comes from getCoinName (criterion 7)', () => {
  it('shows eyebrow, title and subtitle for each coin as getCoinName gives them', () => {
    renderAlbum();

    for (const s of [DONETSK, LUHANSK, ODESA]) {
      const name = getCoinName(s.coin);
      const card = within(itemFor(s.coin.id));
      expect(card.getByTestId('coin-card-title')).toHaveTextContent(name.title);
      expect(card.getByTestId('coin-card-subtitle')).toHaveTextContent(name.subtitle);
      if (name.eyebrow !== '') {
        expect(card.getByTestId('coin-card-eyebrow')).toHaveTextContent(name.eyebrow);
      }
    }
    // the titles differ between coins, so a hard-coded title cannot satisfy this
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card-title')).not.toHaveTextContent(
      getCoinName(LUHANSK.coin).title,
    );
  });

  it('links each card to its coin page', () => {
    renderAlbum();
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card-link')).toHaveAttribute(
      'href',
      '/catalog/coin-donetsk',
    );
    expect(within(itemFor('coin-luhansk')).getByTestId('coin-card-link')).toHaveAttribute(
      'href',
      '/catalog/coin-luhansk',
    );
  });
});

describe('SetAlbum: owner states (criteria 7, 8, 17)', () => {
  it('marks owned and missing cards via data-state', () => {
    renderAlbum();
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card')).toHaveAttribute('data-state', 'owned');
    expect(within(itemFor('coin-luhansk')).getByTestId('coin-card')).toHaveAttribute('data-state', 'missing');
  });

  it('flags key-date cards', () => {
    renderAlbum();
    expect(within(itemFor('coin-odesa')).getByTestId('coin-card')).toHaveAttribute('data-key-date', 'true');
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card')).toHaveAttribute('data-key-date', 'false');
  });

  it('gives each card a check toggle that names the action and reflects ownership', () => {
    renderAlbum();
    const owned = within(itemFor('coin-donetsk')).getByTestId('status-toggle');
    const missing = within(itemFor('coin-luhansk')).getByTestId('status-toggle');

    expect(owned).toHaveAttribute('aria-pressed', 'true');
    expect(owned).toHaveAttribute('aria-label', `Mark ${getCoinName(DONETSK.coin).title} as missing`);
    expect(missing).toHaveAttribute('aria-pressed', 'false');
    expect(missing).toHaveAttribute('aria-label', `Mark ${getCoinName(LUHANSK.coin).title} as owned`);
  });

  it('calls onToggle with the slot when the check is clicked', async () => {
    const user = userEvent.setup();
    const { onToggle } = renderAlbum();

    await user.click(within(itemFor('coin-luhansk')).getByTestId('status-toggle'));

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(LUHANSK);

    await user.click(within(itemFor('coin-donetsk')).getByTestId('status-toggle'));
    expect(onToggle).toHaveBeenLastCalledWith(DONETSK);
  });

  it('reflects statusFor per coin: pending, failed and idle', () => {
    renderAlbum({
      statusFor: (id) => (id === 'coin-luhansk' ? 'pending' : id === 'coin-odesa' ? 'failed' : 'idle'),
    });

    expect(within(itemFor('coin-luhansk')).getByTestId('coin-card')).toHaveAttribute('data-status', 'pending');
    expect(within(itemFor('coin-odesa')).getByTestId('coin-card')).toHaveAttribute('data-status', 'failed');
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card')).toHaveAttribute('data-status', 'idle');
    expect(within(itemFor('coin-luhansk')).getByTestId('status-toggle')).toBeDisabled();
    expect(within(itemFor('coin-odesa')).getByTestId('coin-card-retry')).toBeInTheDocument();
    expect(within(itemFor('coin-donetsk')).queryByTestId('coin-card-retry')).not.toBeInTheDocument();
  });

  it('calls onToggle with the slot when the failed card Retry is clicked', async () => {
    const user = userEvent.setup();
    const { onToggle } = renderAlbum({ statusFor: (id) => (id === 'coin-odesa' ? 'failed' : 'idle') });

    await user.click(within(itemFor('coin-odesa')).getByTestId('coin-card-retry'));

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(ODESA);
  });
});

describe('SetAlbum: swap (run_20261203_215929)', () => {
  it('gives every card a coin pair with a swap button', () => {
    renderAlbum();

    expect(screen.getAllByTestId('coin-pair')).toHaveLength(3);
    expect(screen.getAllByTestId('coin-pair-swap')).toHaveLength(3);
  });

  it('calls onSwap with the coin id of the clicked card, and with another id for another card', async () => {
    const user = userEvent.setup();
    const { onSwap } = renderAlbum();

    await user.click(within(itemFor('coin-luhansk')).getByTestId('coin-pair-swap'));
    expect(onSwap).toHaveBeenCalledTimes(1);
    expect(onSwap).toHaveBeenLastCalledWith('coin-luhansk');

    await user.click(within(itemFor('coin-odesa')).getByTestId('coin-pair-swap'));
    expect(onSwap).toHaveBeenLastCalledWith('coin-odesa');
  });

  it('puts the swapped side in front only for the coins isSwapped names', () => {
    renderAlbum({ isSwapped: (id) => id === 'coin-luhansk' });

    expect(within(itemFor('coin-luhansk')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
    expect(within(itemFor('coin-odesa')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });

  it('does not change anything on the card when isSwapped changes from outside: it is controlled by the page', () => {
    const { rerender, onSwap } = renderAlbum({ isSwapped: () => false });
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');

    rerender(
      <SetAlbum
        slots={[DONETSK, LUHANSK, ODESA]}
        visitor={false}
        selectMode={false}
        selectedCoinIds={new Set<string>()}
        statusFor={() => 'idle'}
        onToggle={vi.fn()}
        onSelect={vi.fn()}
        isSwapped={() => true}
        onSwap={onSwap}
      />,
    );

    expect(within(itemFor('coin-donetsk')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
  });

  it('shows no swap button in select mode', () => {
    renderAlbum({ selectMode: true });

    expect(screen.queryAllByTestId('coin-pair-swap')).toHaveLength(0);
    expect(screen.getAllByTestId('coin-pair')).toHaveLength(3);
  });

  it('keeps the swap button for a visitor', () => {
    renderAlbum({ visitor: true });

    expect(screen.getAllByTestId('coin-pair-swap')).toHaveLength(3);
  });
});

describe('SetAlbum: visitor', () => {
  it('shows no check toggle and no status line for a visitor', () => {
    renderAlbum({ visitor: true });

    expect(screen.queryAllByTestId('status-toggle')).toHaveLength(0);
    expect(screen.queryAllByTestId('coin-card-status')).toHaveLength(0);
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card')).toHaveAttribute('data-state', 'visitor');
  });

  it('still links cards to the coin page for a visitor', () => {
    renderAlbum({ visitor: true });
    expect(within(itemFor('coin-luhansk')).getByTestId('coin-card-link')).toHaveAttribute(
      'href',
      '/catalog/coin-luhansk',
    );
  });
});

describe('SetAlbum: select mode (criterion 9)', () => {
  it('replaces the check and the link with a whole-card select button', () => {
    renderAlbum({ selectMode: true });

    expect(screen.queryAllByTestId('status-toggle')).toHaveLength(0);
    expect(screen.queryAllByTestId('coin-card-link')).toHaveLength(0);
    expect(screen.getAllByTestId('coin-card-select')).toHaveLength(3);
  });

  it('calls onSelect with the coin id of the clicked card', async () => {
    const user = userEvent.setup();
    const { onSelect, onToggle } = renderAlbum({ selectMode: true });

    await user.click(within(itemFor('coin-luhansk')).getByTestId('coin-card-select'));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('coin-luhansk');
    expect(onToggle).not.toHaveBeenCalled();

    await user.click(within(itemFor('coin-odesa')).getByTestId('coin-card-select'));
    expect(onSelect).toHaveBeenLastCalledWith('coin-odesa');
  });

  it('marks only the selected cards via data-selected and aria-pressed', () => {
    renderAlbum({ selectMode: true, selectedCoinIds: new Set(['coin-luhansk']) });

    expect(within(itemFor('coin-luhansk')).getByTestId('coin-card')).toHaveAttribute('data-selected', 'true');
    expect(within(itemFor('coin-luhansk')).getByTestId('coin-card-select')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card')).toHaveAttribute('data-selected', 'false');
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card-select')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('gives selected cards the accent outline', () => {
    renderAlbum({ selectMode: true, selectedCoinIds: new Set(['coin-odesa']) });
    expect(within(itemFor('coin-odesa')).getByTestId('coin-card').className).toContain('outline-accent-700');
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card').className).not.toContain(
      'outline-accent-700',
    );
  });
});

describe('SetAlbum: grade chip (run_20261102_220909 criteria 6, 7)', () => {
  const GRADED_OWNED = slot(0, 'donetsk', { year: 2025, variety: DONETSK.coin.variety, owned: true, grade: 'VF' });
  const GRADED_OWNED_UNC = slot(1, 'luhansk', { year: 2025, variety: LUHANSK.coin.variety, owned: true, grade: 'UNC' });
  const UNGRADED_OWNED = slot(2, 'odesa', { year: 2025, variety: ODESA.coin.variety, owned: true });
  const GRADED_UNOWNED = slot(3, 'ghost', { year: 2025, owned: false, grade: 'XF' });

  it('shows the short grade code with the full name as title on an owned, graded card', () => {
    renderAlbum({ slots: [GRADED_OWNED] });

    const chip = within(itemFor('coin-donetsk')).getByTestId('coin-card-grade');
    expect(chip).toHaveTextContent(/^VF$/);
    expect(chip).toHaveAttribute('title', 'Very Fine');
  });

  it('shows each card its own grade (different grades give different text)', () => {
    renderAlbum({ slots: [GRADED_OWNED, GRADED_OWNED_UNC] });

    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card-grade')).toHaveTextContent(/^VF$/);
    expect(within(itemFor('coin-luhansk')).getByTestId('coin-card-grade')).toHaveTextContent(/^UNC$/);
    expect(within(itemFor('coin-luhansk')).getByTestId('coin-card-grade')).toHaveAttribute('title', 'Uncirculated');
  });

  it('is absent on an owned card with no grade', () => {
    renderAlbum({ slots: [GRADED_OWNED, UNGRADED_OWNED] });

    expect(within(itemFor('coin-odesa')).queryByTestId('coin-card-grade')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('coin-card-grade')).toHaveLength(1);
  });

  it('is absent on an unowned card even if the slot carries a grade', () => {
    renderAlbum({ slots: [GRADED_OWNED, GRADED_UNOWNED] });

    expect(within(itemFor('coin-ghost')).queryByTestId('coin-card-grade')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('coin-card-grade')).toHaveLength(1);
  });

  it('is absent for a visitor', () => {
    renderAlbum({ slots: [GRADED_OWNED, GRADED_OWNED_UNC], visitor: true });

    expect(screen.queryAllByTestId('coin-card-grade')).toHaveLength(0);
  });

  it('is still shown in select mode for an owned, graded card', () => {
    renderAlbum({ slots: [GRADED_OWNED, UNGRADED_OWNED], selectMode: true });

    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card-grade')).toHaveTextContent(/^VF$/);
    expect(within(itemFor('coin-odesa')).queryByTestId('coin-card-grade')).not.toBeInTheDocument();
  });
});

describe('SetAlbum: Upgrade state (run_20261103_192441 criteria 5, 6, 10, 11)', () => {
  const BELOW = slot(0, 'donetsk', { year: 2025, variety: DONETSK.coin.variety, owned: true, grade: 'F', needsUpgrade: true });
  const MEETS = slot(1, 'luhansk', { year: 2025, variety: LUHANSK.coin.variety, owned: true, grade: 'XF', needsUpgrade: false });
  const NO_FLAG = slot(2, 'odesa', { year: 2025, variety: ODESA.coin.variety, owned: true, grade: 'VF' });
  const MISSING_FLAGGED = slot(3, 'ghost', { year: 2025, owned: false, needsUpgrade: true });

  it('shows the Upgrade badge only on owned cards whose slot has needsUpgrade true', () => {
    renderAlbum({ slots: [BELOW, MEETS, NO_FLAG] });

    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card-upgrade')).toHaveTextContent('Upgrade');
    expect(within(itemFor('coin-luhansk')).queryByTestId('coin-card-upgrade')).not.toBeInTheDocument();
    expect(within(itemFor('coin-odesa')).queryByTestId('coin-card-upgrade')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('coin-card-upgrade')).toHaveLength(1);
  });

  it('sets data-upgrade per card from the slot flag', () => {
    renderAlbum({ slots: [BELOW, MEETS, NO_FLAG] });

    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card')).toHaveAttribute('data-upgrade', 'true');
    expect(within(itemFor('coin-luhansk')).getByTestId('coin-card')).toHaveAttribute('data-upgrade', 'false');
    expect(within(itemFor('coin-odesa')).getByTestId('coin-card')).toHaveAttribute('data-upgrade', 'false');
  });

  it('keeps the card owned and the grade chip alongside the badge', () => {
    renderAlbum({ slots: [BELOW] });
    const item = within(itemFor('coin-donetsk'));

    expect(item.getByTestId('coin-card')).toHaveAttribute('data-state', 'owned');
    expect(item.getByTestId('status-toggle')).toHaveAttribute('aria-pressed', 'true');
    expect(item.getByTestId('coin-card-grade')).toHaveTextContent(/^F$/);
  });

  it('shows no badge on a missing card even when the slot says needsUpgrade', () => {
    renderAlbum({ slots: [BELOW, MISSING_FLAGGED] });

    expect(within(itemFor('coin-ghost')).queryByTestId('coin-card-upgrade')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('coin-card-upgrade')).toHaveLength(1);
  });

  it('shows no badge for a visitor', () => {
    renderAlbum({ slots: [BELOW, MEETS], visitor: true });

    expect(screen.queryAllByTestId('coin-card-upgrade')).toHaveLength(0);
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card')).toHaveAttribute('data-upgrade', 'false');
  });

  it('shows no badge anywhere when no slot carries the flag (set without a minimum grade)', () => {
    renderAlbum({ slots: [NO_FLAG, DONETSK] });

    expect(screen.queryAllByTestId('coin-card-upgrade')).toHaveLength(0);
  });

  it('still shows the badge in select mode on an owned, flagged card', () => {
    renderAlbum({ slots: [BELOW, MEETS], selectMode: true });

    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card-upgrade')).toBeInTheDocument();
    expect(within(itemFor('coin-luhansk')).queryByTestId('coin-card-upgrade')).not.toBeInTheDocument();
  });
});

describe('SetAlbum: readOnly (run_20270101_192626 criterion 3)', () => {
  it('shows a check disc in place of the toggle for each card, keeping the owned and missing states', () => {
    renderAlbum({ readOnly: true });

    expect(screen.queryAllByTestId('status-toggle')).toHaveLength(0);
    expect(screen.getAllByTestId('coin-card-check')).toHaveLength(3);
    expect(within(itemFor('coin-donetsk')).getByTestId('coin-card')).toHaveAttribute('data-state', 'owned');
    expect(within(itemFor('coin-luhansk')).getByTestId('coin-card')).toHaveAttribute('data-state', 'missing');
  });

  it('defaults to false: the toggle is there and no check disc', () => {
    renderAlbum();

    expect(screen.getAllByTestId('status-toggle')).toHaveLength(3);
    expect(screen.queryAllByTestId('coin-card-check')).toHaveLength(0);
  });

  it('shows neither check nor toggle for a visitor', () => {
    renderAlbum({ readOnly: true, visitor: true });

    expect(screen.queryAllByTestId('status-toggle')).toHaveLength(0);
    expect(screen.queryAllByTestId('coin-card-check')).toHaveLength(0);
  });
});

describe('SetViewSwitch', () => {
  it('renders a labelled group with Album first, then List', () => {
    render(<SetViewSwitch view="album" onChange={vi.fn()} />);

    const group = screen.getByTestId('set-editor-view-switch');
    expect(group).toHaveAttribute('role', 'group');
    expect(group).toHaveAttribute('aria-label', 'View');
    expect(screen.getByTestId('set-editor-view-list-toggle')).toHaveTextContent('List');
    expect(screen.getByTestId('set-editor-view-album-toggle')).toHaveTextContent('Album');

    const buttons = within(group).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('data-testid'))).toEqual([
      'set-editor-view-album-toggle',
      'set-editor-view-list-toggle',
    ]);
  });

  it('keeps the accessible names Album and List', () => {
    render(<SetViewSwitch view="album" onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Album' })).toBe(screen.getByTestId('set-editor-view-album-toggle'));
    expect(screen.getByRole('button', { name: 'List' })).toBe(screen.getByTestId('set-editor-view-list-toggle'));
  });

  it('hides the text label visually under 900px (sr-only) so each button is icon-only on mobile', () => {
    render(<SetViewSwitch view="album" onChange={vi.fn()} />);
    expect(screen.getByText('Album').className).toContain('max-[899px]:sr-only');
    expect(screen.getByText('List').className).toContain('max-[899px]:sr-only');
  });

  it('reflects the current view in aria-pressed', () => {
    const { rerender } = render(<SetViewSwitch view="list" onChange={vi.fn()} />);
    expect(screen.getByTestId('set-editor-view-list-toggle')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('set-editor-view-album-toggle')).toHaveAttribute('aria-pressed', 'false');

    rerender(<SetViewSwitch view="album" onChange={vi.fn()} />);
    expect(screen.getByTestId('set-editor-view-list-toggle')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('set-editor-view-album-toggle')).toHaveAttribute('aria-pressed', 'true');
  });

  it('calls onChange with the clicked view', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SetViewSwitch view="list" onChange={onChange} />);

    await user.click(screen.getByTestId('set-editor-view-album-toggle'));
    expect(onChange).toHaveBeenLastCalledWith('album');

    await user.click(screen.getByTestId('set-editor-view-list-toggle'));
    expect(onChange).toHaveBeenLastCalledWith('list');
  });
});
