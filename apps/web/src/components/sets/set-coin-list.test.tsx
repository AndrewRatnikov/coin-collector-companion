/**
 * Tests for: SetCoinList (list rows for one year group)
 * Contract source: runs/run_20261017_210503/plan.md § Interface Contract → Component: SetCoinList
 *                  runs/run_20261102_220909/plan.md § Interface Contract → Component: SetCoinList
 *                  runs/run_20261103_192441/plan.md § Interface Contract → Component: SetCoinList (MODIFY)
 *                  runs/run_20261203_215929/plan.md § Interface Contract → List rows
 *                  runs/run_20261212_220243/plan.md § Interface Contract → Page: /sets/[id]
 * Covers criteria: #11, #12, #14 (earlier run); #6, #7 (run_20261102_220909);
 *                  #5, #6, #10, #11 (run_20261103_192441); one disc on the shown side (run_20261203_215929);
 *                  #17 (×N on owned rows only, run_20261212_220243)
 *
 * Expected text is computed with getCoinName and formatCollectorNotation, so the formatter is not
 * hard-coded here.
 * Fixture-only change (run_20261102_194108): the GapSlot factory gains `grade: null`.
 * run_20261102_220909: the factory gains an optional `grade`; a new block covers the row grade chip
 * (`set-coin-row-grade`): present for owned + graded, absent for ungraded, unowned and visitor.
 * run_20261103_192441: the factory gains an optional `needsUpgrade` (key absent when not given); a
 * new block covers the Upgrade badge on rows (`set-coin-row-upgrade`).
 * run_20261203_215929: the coin spreads NO_COIN_PHOTOS (and takes optional photo overrides); a new block
 * covers the shown-side disc.
 * run_20261212_220243: the factory gains optional `quantity` and `hasDetails` (keys absent when not given); a new
 * block covers `set-coin-row-copies` (after the grade chip, owned rows only, never for visitors, no note mark).
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS, getCoinName, type CatalogCoin, type CoinGrade, type GapSlot } from '@coin-collector/shared';
import { formatCollectorNotation } from '@/lib/album-layout';
import { SetCoinList } from '@/components/sets/set-coin-list';

function slot(
  position: number,
  id: string,
  over: {
    year?: number;
    mintMark?: string;
    variety?: string;
    owned?: boolean;
    name?: string;
    grade?: CoinGrade | null;
    needsUpgrade?: boolean;
    quantity?: number;
    hasDetails?: boolean;
    photos?: Partial<CatalogCoin>;
  },
): GapSlot {
  return {
    id: `usc-${id}`,
    position,
    owned: over.owned ?? false,
    grade: over.grade ?? null,
    ...(over.needsUpgrade === undefined ? {} : { needsUpgrade: over.needsUpgrade }),
    ...(over.quantity === undefined ? {} : { quantity: over.quantity }),
    ...(over.hasDetails === undefined ? {} : { hasDetails: over.hasDetails }),
    coin: {
      id: `coin-${id}`,
      country: 'Ukraine',
      denomination: '10 Hryvnias',
      year: over.year ?? 2025,
      mintMark: over.mintMark ?? '',
      variety: over.variety ?? '',
      name: over.name ?? 'Ukraine Commemorative 10 Hryvnias',
      ...NO_COIN_PHOTOS,
      diameterMm: null,
      weightG: null,
      thicknessMm: null,
      material: null,
      mintage: null,
      isKeyDate: false,
      status: 'approved',
      submittedAt: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      ...over.photos,
    },
  };
}

const DONETSK = slot(0, 'donetsk', {
  variety: 'We Are Strong. We Are Together: Donetsk Oblast',
  owned: true,
});
const LUHANSK = slot(1, 'luhansk', {
  variety: 'We Are Strong. We Are Together: Luhansk Oblast',
  owned: false,
});
// plain coin: no variety, so title is the type name or denomination and the eyebrow is empty
const PLAIN = slot(2, 'plain', {
  year: 1992,
  mintMark: 'S',
  variety: '',
  name: 'Ukraine 25 Kopiyok',
  owned: false,
});

const OTHER_SETS = [
  { id: 'set-2', name: 'Lincoln Cents' },
  { id: 'set-3', name: 'Ukraine Circulation' },
];

function renderList(over: Partial<React.ComponentProps<typeof SetCoinList>> = {}) {
  const props = {
    slots: [DONETSK, LUHANSK, PLAIN],
    visitor: false,
    statusFor: () => 'idle' as const,
    onToggle: vi.fn(),
    otherSets: OTHER_SETS,
    onRemove: vi.fn(),
    onAddToSet: vi.fn(),
    ...over,
  };
  const utils = render(<SetCoinList {...props} />);
  return { ...utils, onToggle: props.onToggle, onRemove: props.onRemove, onAddToSet: props.onAddToSet };
}

function rowFor(coinId: string) {
  const row = screen.getAllByTestId('set-coin-row').find((el) => el.getAttribute('data-coin-id') === coinId);
  if (!row) throw new Error(`no row for ${coinId}`);
  return row;
}

describe('SetCoinList: structure (criterion 11)', () => {
  it('renders a table root, an aria-hidden head row and one row per slot in the given order', () => {
    renderList();

    expect(screen.getByTestId('set-coin-list')).toBeInTheDocument();
    expect(screen.getByTestId('set-coin-list-head')).toHaveAttribute('aria-hidden', 'true');
    const rows = screen.getAllByTestId('set-coin-row');
    expect(rows.map((r) => r.getAttribute('data-coin-id'))).toEqual(['coin-donetsk', 'coin-luhansk', 'coin-plain']);
  });

  it('keeps the order it is given', () => {
    renderList({ slots: [PLAIN, DONETSK] });
    expect(screen.getAllByTestId('set-coin-row').map((r) => r.getAttribute('data-coin-id'))).toEqual([
      'coin-plain',
      'coin-donetsk',
    ]);
  });

  it('labels the head row columns Coin, Year and Status', () => {
    renderList();
    const head = screen.getByTestId('set-coin-list-head');
    expect(head).toHaveTextContent('Coin');
    expect(head).toHaveTextContent('Year');
    expect(head).toHaveTextContent('Status');
  });

  it('renders no rows for no slots', () => {
    renderList({ slots: [] });
    expect(screen.queryAllByTestId('set-coin-row')).toHaveLength(0);
  });
});

describe('SetCoinList: the disc on the shown side (run_20261203_215929)', () => {
  const REVERSE_DEFAULT = slot(5, 'rev', { photos: { defaultSide: 'reverse' } });
  const ONLY_REVERSE_PHOTO = slot(6, 'onlyrev', {
    photos: {
      reverseImageUrl: 'https://example.org/r.jpg',
      reverseImageSource: 'Commons',
      reverseImageLicense: 'PD',
    },
  });

  it('puts exactly one placeholder disc in every row and no coin pair', () => {
    renderList();

    for (const id of ['coin-donetsk', 'coin-luhansk', 'coin-plain']) {
      expect(within(rowFor(id)).getAllByTestId('placeholder-coin')).toHaveLength(1);
      expect(within(rowFor(id)).queryByTestId('coin-pair')).not.toBeInTheDocument();
    }
    expect(screen.queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
  });

  it('shows the obverse for a coin whose default side is the obverse', () => {
    renderList();

    expect(within(rowFor('coin-donetsk')).getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'obverse');
  });

  it('shows the reverse for a coin whose default side is the reverse', () => {
    renderList({ slots: [DONETSK, REVERSE_DEFAULT] });

    expect(within(rowFor('coin-rev')).getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'reverse');
    expect(within(rowFor('coin-donetsk')).getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'obverse');
  });

  it('shows the side that has a photo when the default side has none', () => {
    renderList({ slots: [ONLY_REVERSE_PHOTO] });

    expect(within(rowFor('coin-onlyrev')).getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'reverse');
  });

  it('hides the disc from assistive tech (no alt, no role)', () => {
    renderList();

    const disc = within(rowFor('coin-donetsk')).getByTestId('placeholder-coin');
    expect(disc).not.toHaveAttribute('role', 'img');
    expect(disc).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('SetCoinList: name block and year (criteria 7, 11)', () => {
  it('shows the getCoinName title and subtitle of each coin', () => {
    renderList();

    for (const s of [DONETSK, LUHANSK, PLAIN]) {
      const name = getCoinName(s.coin);
      const row = within(rowFor(s.coin.id));
      expect(row.getByTestId('set-coin-row-title')).toHaveTextContent(name.title);
      expect(row.getByTestId('set-coin-row-subtitle')).toHaveTextContent(name.subtitle);
    }
    expect(within(rowFor('coin-donetsk')).getByTestId('set-coin-row-title')).not.toHaveTextContent(
      getCoinName(LUHANSK.coin).title,
    );
  });

  it('shows the eyebrow only when getCoinName gives a non-empty one', () => {
    renderList();

    const donetskName = getCoinName(DONETSK.coin);
    expect(donetskName.eyebrow).not.toBe('');
    expect(within(rowFor('coin-donetsk')).getByTestId('set-coin-row-eyebrow')).toHaveTextContent(donetskName.eyebrow);

    const plainName = getCoinName(PLAIN.coin);
    if (plainName.eyebrow === '') {
      expect(within(rowFor('coin-plain')).queryByTestId('set-coin-row-eyebrow')).not.toBeInTheDocument();
    } else {
      expect(within(rowFor('coin-plain')).getByTestId('set-coin-row-eyebrow')).toHaveTextContent(plainName.eyebrow);
    }
  });

  it('links each row to its coin page, with the title inside the link', () => {
    renderList();

    const link = within(rowFor('coin-luhansk')).getByTestId('set-coin-row-link');
    expect(link).toHaveAttribute('href', '/catalog/coin-luhansk');
    expect(within(link).getByTestId('set-coin-row-title')).toHaveTextContent(getCoinName(LUHANSK.coin).title);
    expect(within(rowFor('coin-donetsk')).getByTestId('set-coin-row-link')).toHaveAttribute(
      'href',
      '/catalog/coin-donetsk',
    );
  });

  it('shows the collector notation in the year cell, with the mint mark when there is one', () => {
    renderList();

    expect(within(rowFor('coin-donetsk')).getByTestId('set-coin-row-year')).toHaveTextContent(
      formatCollectorNotation(DONETSK.coin),
    );
    expect(within(rowFor('coin-donetsk')).getByTestId('set-coin-row-year').textContent).toBe('2025');
    expect(within(rowFor('coin-plain')).getByTestId('set-coin-row-year').textContent).toBe('1992-S');
  });
});

describe('SetCoinList: owner status toggle (criterion 11, 14)', () => {
  it('gives every owner row a pill toggle reflecting ownership', () => {
    renderList();

    const owned = within(rowFor('coin-donetsk')).getByTestId('status-toggle');
    const missing = within(rowFor('coin-luhansk')).getByTestId('status-toggle');
    expect(owned).toHaveAttribute('data-variant', 'pill');
    expect(owned).toHaveAttribute('aria-pressed', 'true');
    expect(owned).toHaveTextContent('Owned');
    expect(missing).toHaveAttribute('data-variant', 'pill');
    expect(missing).toHaveAttribute('aria-pressed', 'false');
    expect(missing).toHaveTextContent('Missing');
  });

  it('collapses the pill label to the disc under 900px', () => {
    renderList();
    expect(within(rowFor('coin-luhansk')).getByText('Missing').className).toContain('max-[899px]:sr-only');
  });

  it('calls onToggle with the slot when the pill is clicked', async () => {
    const user = userEvent.setup();
    const { onToggle } = renderList();

    await user.click(within(rowFor('coin-luhansk')).getByTestId('status-toggle'));

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(LUHANSK);

    await user.click(within(rowFor('coin-donetsk')).getByTestId('status-toggle'));
    expect(onToggle).toHaveBeenLastCalledWith(DONETSK);
  });

  it('shows data-status per row from statusFor', () => {
    renderList({
      statusFor: (id) => (id === 'coin-luhansk' ? 'pending' : id === 'coin-plain' ? 'failed' : 'idle'),
    });

    expect(rowFor('coin-donetsk')).toHaveAttribute('data-status', 'idle');
    expect(rowFor('coin-luhansk')).toHaveAttribute('data-status', 'pending');
    expect(rowFor('coin-plain')).toHaveAttribute('data-status', 'failed');
  });

  it('disables and marks busy the pill of a pending row only', () => {
    renderList({ statusFor: (id) => (id === 'coin-luhansk' ? 'pending' : 'idle') });

    const pending = within(rowFor('coin-luhansk')).getByTestId('status-toggle');
    expect(pending).toBeDisabled();
    expect(pending).toHaveAttribute('aria-busy', 'true');
    expect(within(rowFor('coin-donetsk')).getByTestId('status-toggle')).toBeEnabled();
  });
});

describe('SetCoinList: failed row (criterion 11)', () => {
  it('tints the row and replaces the subtitle with the save-failed message', () => {
    renderList({ statusFor: (id) => (id === 'coin-luhansk' ? 'failed' : 'idle') });

    const failedRow = rowFor('coin-luhansk');
    expect(failedRow.className).toContain('bg-danger-bg');
    const subtitle = within(failedRow).getByTestId('set-coin-row-subtitle');
    expect(subtitle.textContent).toMatch(/^Couldn.t save\. Check your connection\.$/);
    expect(subtitle.className).toContain('text-danger');
    expect(subtitle.textContent).not.toBe(getCoinName(LUHANSK.coin).subtitle);
  });

  it('leaves idle rows untinted with their normal subtitle', () => {
    renderList({ statusFor: (id) => (id === 'coin-luhansk' ? 'failed' : 'idle') });

    const okRow = rowFor('coin-donetsk');
    expect(okRow.className).not.toContain('bg-danger-bg');
    expect(within(okRow).getByTestId('set-coin-row-subtitle')).toHaveTextContent(getCoinName(DONETSK.coin).subtitle);
  });

  it('retries from the failed pill through onToggle', async () => {
    const user = userEvent.setup();
    const { onToggle } = renderList({ statusFor: (id) => (id === 'coin-luhansk' ? 'failed' : 'idle') });

    const pill = within(rowFor('coin-luhansk')).getByTestId('status-toggle');
    expect(pill).toHaveTextContent('Retry');
    await user.click(pill);

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(LUHANSK);
  });
});

describe('SetCoinList: row menu (criterion 12)', () => {
  it('gives every owner row its own ⋯ trigger naming the coin', () => {
    renderList();

    const triggers = screen.getAllByTestId('coin-row-menu-trigger');
    expect(triggers).toHaveLength(3);
    expect(within(rowFor('coin-luhansk')).getByTestId('coin-row-menu-trigger')).toHaveAttribute(
      'aria-label',
      `More actions for ${getCoinName(LUHANSK.coin).title}`,
    );
  });

  it('Open coin page in a row menu links to that coin', async () => {
    const user = userEvent.setup();
    renderList();

    await user.click(within(rowFor('coin-plain')).getByTestId('coin-row-menu-trigger'));

    expect(screen.getByTestId('coin-row-menu-open')).toHaveAttribute('href', '/catalog/coin-plain');
  });

  it('Remove calls onRemove with that row slot', async () => {
    const user = userEvent.setup();
    const { onRemove } = renderList();

    await user.click(within(rowFor('coin-luhansk')).getByTestId('coin-row-menu-trigger'));
    await user.click(screen.getByTestId('coin-row-menu-remove'));

    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith(LUHANSK);
  });

  it('adding to another set calls onAddToSet with the slot and the chosen set id', async () => {
    const user = userEvent.setup();
    const { onAddToSet } = renderList();

    await user.click(within(rowFor('coin-donetsk')).getByTestId('coin-row-menu-trigger'));
    await user.click(screen.getByTestId('coin-row-menu-add-to-set'));
    await user.click(screen.getAllByTestId('coin-row-menu-set-item')[1]);

    expect(onAddToSet).toHaveBeenCalledTimes(1);
    expect(onAddToSet).toHaveBeenCalledWith(DONETSK, 'set-3');
  });

  it('passes the other sets through to the menu', async () => {
    const user = userEvent.setup();
    renderList({ otherSets: [{ id: 'only', name: 'Only One' }] });

    await user.click(within(rowFor('coin-donetsk')).getByTestId('coin-row-menu-trigger'));
    await user.click(screen.getByTestId('coin-row-menu-add-to-set'));

    expect(screen.getAllByTestId('coin-row-menu-set-item').map((i) => i.textContent)).toEqual(['Only One']);
  });
});

describe('SetCoinList: visitor', () => {
  it('shows no toggle and no menu, but keeps rows, names and links', () => {
    renderList({ visitor: true });

    expect(screen.queryAllByTestId('status-toggle')).toHaveLength(0);
    expect(screen.queryAllByTestId('coin-row-menu-trigger')).toHaveLength(0);
    expect(screen.getAllByTestId('set-coin-row')).toHaveLength(3);
    expect(within(rowFor('coin-donetsk')).getByTestId('set-coin-row-link')).toHaveAttribute(
      'href',
      '/catalog/coin-donetsk',
    );
    expect(within(rowFor('coin-donetsk')).getByTestId('set-coin-row-title')).toHaveTextContent(
      getCoinName(DONETSK.coin).title,
    );
  });
});

describe('SetCoinList: grade chip (run_20261102_220909 criteria 6, 7)', () => {
  const GRADED_OWNED = slot(0, 'donetsk', { variety: DONETSK.coin.variety, owned: true, grade: 'VF' });
  const GRADED_OWNED_AU = slot(1, 'luhansk', { variety: LUHANSK.coin.variety, owned: true, grade: 'AU' });
  const UNGRADED_OWNED = slot(2, 'plain', { year: 1992, mintMark: 'S', name: 'Ukraine 25 Kopiyok', owned: true });
  const GRADED_UNOWNED = slot(3, 'ghost', { owned: false, grade: 'XF' });

  it('shows the short grade code with the full name as title on an owned, graded row', () => {
    renderList({ slots: [GRADED_OWNED] });

    const chip = within(rowFor('coin-donetsk')).getByTestId('set-coin-row-grade');
    expect(chip).toHaveTextContent(/^VF$/);
    expect(chip).toHaveAttribute('title', 'Very Fine');
  });

  it('shows each row its own grade (different grades give different text)', () => {
    renderList({ slots: [GRADED_OWNED, GRADED_OWNED_AU] });

    expect(within(rowFor('coin-donetsk')).getByTestId('set-coin-row-grade')).toHaveTextContent(/^VF$/);
    expect(within(rowFor('coin-luhansk')).getByTestId('set-coin-row-grade')).toHaveTextContent(/^AU$/);
    expect(within(rowFor('coin-luhansk')).getByTestId('set-coin-row-grade')).toHaveAttribute(
      'title',
      'About Uncirculated',
    );
  });

  it('is absent on an owned row with no grade', () => {
    renderList({ slots: [GRADED_OWNED, UNGRADED_OWNED] });

    expect(within(rowFor('coin-plain')).queryByTestId('set-coin-row-grade')).not.toBeInTheDocument();
    expect(within(rowFor('coin-donetsk')).getByTestId('set-coin-row-grade')).toBeInTheDocument();
    expect(screen.getAllByTestId('set-coin-row-grade')).toHaveLength(1);
  });

  it('is absent on an unowned row even if the slot carries a grade', () => {
    renderList({ slots: [GRADED_OWNED, GRADED_UNOWNED] });

    expect(within(rowFor('coin-ghost')).queryByTestId('set-coin-row-grade')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('set-coin-row-grade')).toHaveLength(1);
  });

  it('is absent for a visitor', () => {
    renderList({ slots: [GRADED_OWNED, GRADED_OWNED_AU], visitor: true });

    expect(screen.queryAllByTestId('set-coin-row-grade')).toHaveLength(0);
  });

  it('is a sibling of the title link, not inside it', () => {
    renderList({ slots: [GRADED_OWNED] });

    const row = within(rowFor('coin-donetsk'));
    expect(row.getByTestId('set-coin-row-link')).not.toContainElement(row.getByTestId('set-coin-row-grade'));
  });

  it('leaves the link accessible name as the coin title', () => {
    renderList({ slots: [GRADED_OWNED] });

    const link = within(rowFor('coin-donetsk')).getByTestId('set-coin-row-link');
    expect(link).not.toHaveTextContent('VF');
  });
});

describe('SetCoinList: Upgrade badge (run_20261103_192441 criteria 5, 6, 10, 11)', () => {
  const BELOW = slot(0, 'donetsk', { variety: DONETSK.coin.variety, owned: true, grade: 'F', needsUpgrade: true });
  const MEETS = slot(1, 'luhansk', { variety: LUHANSK.coin.variety, owned: true, grade: 'XF', needsUpgrade: false });
  const NO_FLAG = slot(2, 'plain', { year: 1992, mintMark: 'S', name: 'Ukraine 25 Kopiyok', owned: true, grade: 'VF' });
  const MISSING_FLAGGED = slot(3, 'ghost', { owned: false, needsUpgrade: true });
  const UNGRADED_BELOW = slot(4, 'bare', { owned: true, needsUpgrade: true });

  it('shows the badge only on owned rows whose slot has needsUpgrade true', () => {
    renderList({ slots: [BELOW, MEETS, NO_FLAG] });

    expect(within(rowFor('coin-donetsk')).getByTestId('set-coin-row-upgrade')).toHaveTextContent('Upgrade');
    expect(within(rowFor('coin-luhansk')).queryByTestId('set-coin-row-upgrade')).not.toBeInTheDocument();
    expect(within(rowFor('coin-plain')).queryByTestId('set-coin-row-upgrade')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('set-coin-row-upgrade')).toHaveLength(1);
  });

  it('sets data-upgrade on each row from the slot flag', () => {
    renderList({ slots: [BELOW, MEETS, NO_FLAG] });

    expect(rowFor('coin-donetsk')).toHaveAttribute('data-upgrade', 'true');
    expect(rowFor('coin-luhansk')).toHaveAttribute('data-upgrade', 'false');
    expect(rowFor('coin-plain')).toHaveAttribute('data-upgrade', 'false');
  });

  it('keeps the Owned pill (the coin is still owned) and shows the badge next to the grade chip', () => {
    renderList({ slots: [BELOW] });
    const row = within(rowFor('coin-donetsk'));

    expect(row.getByTestId('status-toggle')).toHaveAttribute('aria-pressed', 'true');
    expect(row.getByTestId('status-toggle')).toHaveTextContent('Owned');
    expect(row.getByTestId('set-coin-row-grade')).toHaveTextContent(/^F$/);
    expect(row.getByTestId('set-coin-row-upgrade')).toBeInTheDocument();
  });

  it('puts the badge after the grade chip in document order', () => {
    renderList({ slots: [BELOW] });
    const row = within(rowFor('coin-donetsk'));
    const chip = row.getByTestId('set-coin-row-grade');
    const badge = row.getByTestId('set-coin-row-upgrade');

    expect(chip.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the badge on an owned, ungraded row that needs an upgrade', () => {
    renderList({ slots: [UNGRADED_BELOW] });
    const row = within(rowFor('coin-bare'));

    expect(row.getByTestId('set-coin-row-upgrade')).toBeInTheDocument();
    expect(row.queryByTestId('set-coin-row-grade')).not.toBeInTheDocument();
  });

  it('is a sibling of the title link, not inside it', () => {
    renderList({ slots: [BELOW] });
    const row = within(rowFor('coin-donetsk'));

    expect(row.getByTestId('set-coin-row-link')).not.toContainElement(row.getByTestId('set-coin-row-upgrade'));
  });

  it('shows no badge on a missing row even when the slot says needsUpgrade', () => {
    renderList({ slots: [BELOW, MISSING_FLAGGED] });

    expect(within(rowFor('coin-ghost')).queryByTestId('set-coin-row-upgrade')).not.toBeInTheDocument();
    expect(rowFor('coin-ghost')).toHaveAttribute('data-upgrade', 'false');
    expect(screen.getAllByTestId('set-coin-row-upgrade')).toHaveLength(1);
  });

  it('shows no badge for a visitor', () => {
    renderList({ slots: [BELOW, UNGRADED_BELOW], visitor: true });

    expect(screen.queryAllByTestId('set-coin-row-upgrade')).toHaveLength(0);
    expect(rowFor('coin-donetsk')).toHaveAttribute('data-upgrade', 'false');
  });

  it('shows no badge anywhere when no slot carries the flag (set without a minimum grade)', () => {
    renderList({ slots: [NO_FLAG, DONETSK] });

    expect(screen.queryAllByTestId('set-coin-row-upgrade')).toHaveLength(0);
  });
});

describe('SetCoinList: copies (run_20261212_220243, criterion 17)', () => {
  const TWO = slot(0, 'donetsk', { variety: DONETSK.coin.variety, owned: true, grade: 'VF', quantity: 2, hasDetails: true });
  const MANY = slot(1, 'luhansk', { variety: LUHANSK.coin.variety, owned: true, quantity: 9999, hasDetails: true });
  const ONE = slot(2, 'plain', { year: 1992, mintMark: 'S', name: 'Ukraine 25 Kopiyok', owned: true, quantity: 1, hasDetails: false });
  const NO_KEY = slot(3, 'bare', { owned: true });
  const MISSING = slot(4, 'ghost', { owned: false, quantity: 5 });

  it('shows ×N on an owned row with more than one copy, named "N copies"', () => {
    renderList({ slots: [TWO] });

    const badge = within(rowFor('coin-donetsk')).getByTestId('set-coin-row-copies');
    expect(badge).toHaveTextContent('×2');
    expect(badge).toHaveAttribute('aria-label', '2 copies');
  });

  it('shows the full number, and each row its own count', () => {
    renderList({ slots: [TWO, MANY] });

    expect(within(rowFor('coin-donetsk')).getByTestId('set-coin-row-copies')).toHaveTextContent('×2');
    expect(within(rowFor('coin-luhansk')).getByTestId('set-coin-row-copies')).toHaveTextContent('×9,999');
  });

  it('shows nothing for one copy, for a slot without the key, and for a missing coin', () => {
    renderList({ slots: [ONE, NO_KEY, MISSING] });

    expect(screen.queryAllByTestId('set-coin-row-copies')).toHaveLength(0);
  });

  it('shows nothing for a visitor', () => {
    renderList({ slots: [TWO, MANY], visitor: true });

    expect(screen.queryAllByTestId('set-coin-row-copies')).toHaveLength(0);
  });

  it('comes after the grade chip, outside the title link', () => {
    renderList({ slots: [TWO] });
    const row = within(rowFor('coin-donetsk'));
    const chip = row.getByTestId('set-coin-row-grade');
    const badge = row.getByTestId('set-coin-row-copies');

    expect(chip.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(row.getByTestId('set-coin-row-link')).not.toContainElement(badge);
  });

  it('shows ×N on an ungraded row too', () => {
    renderList({ slots: [MANY] });
    const row = within(rowFor('coin-luhansk'));

    expect(row.queryByTestId('set-coin-row-grade')).not.toBeInTheDocument();
    expect(row.getByTestId('set-coin-row-copies')).toBeInTheDocument();
  });

  it('has no note mark, price or note text (the set page shows ×N only)', () => {
    renderList({ slots: [TWO] });

    expect(screen.queryByTestId('note-mark')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-note')).not.toBeInTheDocument();
  });
});
