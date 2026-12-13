/**
 * Tests for: CollectionSubgroupSection (grade chips on cards and rows)
 * Contract source: runs/run_20261102_220909/plan.md § Interface Contract → Component: CollectionSubgroupSection
 *                   runs/run_20261203_215929/plan.md § Interface Contract (Swap plumbing, List rows)
 *                   runs/run_20261212_220243/plan.md § Interface Contract → Page: /collection (rows and cards)
 * Covers criteria: #6, #8; swap props for cards and the shown side in rows (run_20261203_215929);
 *                  #17 (×N and note mark on cards and rows, run_20261212_220243)
 *
 * run_20261203_215929: the factory spreads NO_COIN_PHOTOS, the section gets the isSwapped and onSwap props,
 * and new tests cover the pair on cards and the single disc in rows.
 * run_20261212_220243: the item factory takes quantity and note; a block at the end covers `coin-card-copies`,
 * `coin-card-note` on cards and `collection-row-copies`, `collection-row-note` on rows; a removed coin shows none.
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, CoinGrade, OwnershipItem } from '@coin-collector/shared';
import { CollectionSubgroupSection } from '@/components/collection/collection-subgroup';
import type { CollectionSubgroup } from '@/lib/collection-view';

function makeCoin(id: string, over: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year: 1909,
    mintMark: '',
    variety: '',
    name: 'Lincoln Wheat Cent',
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
    ...over,
  };
}

function item(
  id: string,
  grade: CoinGrade | null,
  over: Partial<CatalogCoin> = {},
  extra: Partial<OwnershipItem> = {},
): OwnershipItem {
  return { coinId: id, coin: makeCoin(id, over), ownedAt: new Date('2026-01-02T00:00:00.000Z'), grade, ...extra };
}

const ITEMS = [item('coin-a', 'VF'), item('coin-b', null), item('coin-c', 'AU')];
const SUBGROUP: CollectionSubgroup = { key: 'k', name: 'Lincoln', kind: 'series', items: ITEMS };

function renderSection(
  layout: 'cards' | 'rows',
  isOwned: (id: string) => boolean = () => true,
  extra: { subgroup?: CollectionSubgroup; isSwapped?: (id: string) => boolean; onSwap?: (id: string) => void } = {},
) {
  return render(
    <CollectionSubgroupSection
      subgroup={extra.subgroup ?? SUBGROUP}
      open
      onToggleOpen={vi.fn()}
      layout={layout}
      isOwned={isOwned}
      statusFor={() => 'idle'}
      labelsFor={() => ({ toggle: 'x' })}
      onToggleOwned={vi.fn()}
      isSwapped={extra.isSwapped ?? (() => false)}
      onSwap={extra.onSwap ?? vi.fn()}
    />,
  );
}

function rowFor(coinId: string) {
  const row = screen.getAllByTestId('collection-row').find((el) => el.getAttribute('data-coin-id') === coinId);
  if (!row) throw new Error(`no row for ${coinId}`);
  return row;
}

function cardFor(coinId: string) {
  const card = screen.getAllByTestId('coin-card').find((el) => el.getAttribute('data-coin-id') === coinId);
  if (!card) throw new Error(`no card for ${coinId}`);
  return card;
}

describe('CollectionSubgroupSection: cards', () => {
  it('shows a grade chip with the code on graded owned cards only', () => {
    renderSection('cards');
    const chips = within(screen.getByTestId('collection-subgroup-cards')).getAllByTestId('coin-card-grade');

    expect(chips.map((c) => c.textContent)).toEqual(['VF', 'AU']);
    expect(chips[0]).toHaveAttribute('title', 'Very Fine');
    expect(chips[1]).toHaveAttribute('title', 'About Uncirculated');
  });

  it('shows no chip for a removed coin, even when it still has a grade', () => {
    renderSection('cards', (id) => id !== 'coin-a');
    const chips = screen.getAllByTestId('coin-card-grade');

    expect(chips.map((c) => c.textContent)).toEqual(['AU']);
  });

  it('shows no chip when nothing is graded', () => {
    render(
      <CollectionSubgroupSection
        subgroup={{ ...SUBGROUP, items: [item('coin-b', null)] }}
        open
        onToggleOpen={vi.fn()}
        layout="cards"
        isOwned={() => true}
        statusFor={() => 'idle'}
        labelsFor={() => ({ toggle: 'x' })}
        onToggleOwned={vi.fn()}
        isSwapped={() => false}
        onSwap={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('coin-card-grade')).not.toBeInTheDocument();
  });
});

describe('CollectionSubgroupSection: swap on cards (run_20261203_215929)', () => {
  it('draws a coin pair with a swap button on every card', () => {
    renderSection('cards');

    expect(screen.getAllByTestId('coin-pair')).toHaveLength(3);
    expect(screen.getAllByTestId('coin-pair-swap')).toHaveLength(3);
  });

  it('calls onSwap with the id of the card whose swap button was clicked', () => {
    const onSwap = vi.fn();
    renderSection('cards', () => true, { onSwap });

    fireEvent.click(within(cardFor('coin-b')).getByTestId('coin-pair-swap'));

    expect(onSwap).toHaveBeenCalledTimes(1);
    expect(onSwap).toHaveBeenCalledWith('coin-b');

    fireEvent.click(within(cardFor('coin-c')).getByTestId('coin-pair-swap'));
    expect(onSwap).toHaveBeenLastCalledWith('coin-c');
  });

  it('puts the swapped side in front for the coins isSwapped names, and only those', () => {
    renderSection('cards', () => true, { isSwapped: (id) => id === 'coin-a' });

    expect(within(cardFor('coin-a')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
    expect(within(cardFor('coin-b')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
    expect(within(cardFor('coin-c')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });

  it('follows the coin default side: a reverse-default coin starts with the reverse in front', () => {
    const subgroup: CollectionSubgroup = {
      ...SUBGROUP,
      items: [item('coin-r', null, { defaultSide: 'reverse' }), item('coin-o', null)],
    };
    renderSection('cards', () => true, { subgroup });

    expect(within(cardFor('coin-r')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'reverse');
    expect(within(cardFor('coin-o')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });
});

describe('CollectionSubgroupSection: rows', () => {
  it('shows a chip in graded owned rows, outside the link, and none in ungraded rows', () => {
    renderSection('rows');

    const chipA = within(rowFor('coin-a')).getByTestId('collection-row-grade');
    expect(chipA).toHaveTextContent(/^VF$/);
    expect(chipA).toHaveAttribute('title', 'Very Fine');
    expect(within(rowFor('coin-a')).getByTestId('collection-row-link')).not.toContainElement(chipA);
    expect(within(rowFor('coin-c')).getByTestId('collection-row-grade')).toHaveTextContent(/^AU$/);
    expect(within(rowFor('coin-b')).queryByTestId('collection-row-grade')).not.toBeInTheDocument();
  });

  it('shows no chip in a removed row', () => {
    renderSection('rows', (id) => id !== 'coin-a');

    expect(within(rowFor('coin-a')).queryByTestId('collection-row-grade')).not.toBeInTheDocument();
    expect(within(rowFor('coin-c')).getByTestId('collection-row-grade')).toBeInTheDocument();
  });

  it('keeps the link name equal to the title (chip not inside it)', () => {
    renderSection('rows');
    const link = within(rowFor('coin-a')).getByTestId('collection-row-link');
    expect(link).not.toHaveTextContent('VF');
  });

  it('shows exactly one disc in a row, on the shown side, and no coin pair', () => {
    const subgroup: CollectionSubgroup = {
      ...SUBGROUP,
      items: [item('coin-r', null, { defaultSide: 'reverse' }), item('coin-o', null)],
    };
    renderSection('rows', () => true, { subgroup });

    expect(within(rowFor('coin-r')).getAllByTestId('placeholder-coin')).toHaveLength(1);
    expect(within(rowFor('coin-r')).getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'reverse');
    expect(within(rowFor('coin-o')).getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'obverse');
    expect(within(rowFor('coin-r')).queryByTestId('coin-pair')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
  });

  it('shows the side that has a photo when the default side has none', () => {
    const subgroup: CollectionSubgroup = {
      ...SUBGROUP,
      items: [
        item('coin-p', null, {
          defaultSide: 'obverse',
          reverseImageUrl: 'https://example.org/r.jpg',
          reverseImageSource: 'Commons',
          reverseImageLicense: 'PD',
        }),
      ],
    };
    renderSection('rows', () => true, { subgroup });

    expect(within(rowFor('coin-p')).getByTestId('placeholder-coin')).toHaveAttribute('data-side', 'reverse');
  });
});

describe('CollectionSubgroupSection: copies and note mark (run_20261212_220243, criterion 17)', () => {
  const DETAIL_ITEMS = [
    item('coin-a', 'VF', {}, { quantity: 3, note: 'from a fair' }),
    item('coin-b', null, {}, { quantity: 1, note: null }),
    item('coin-c', 'AU', {}, { quantity: 9999, note: null }),
    item('coin-d', null, {}, { quantity: 1, note: 'only a note' }),
  ];
  const DETAIL_GROUP: CollectionSubgroup = { key: 'k', name: 'Lincoln', kind: 'series', items: DETAIL_ITEMS };

  it('cards: ×N in the well for quantity above 1, with the full number, and none for 1 copy', () => {
    renderSection('cards', () => true, { subgroup: DETAIL_GROUP });

    expect(within(cardFor('coin-a')).getByTestId('coin-card-copies')).toHaveTextContent('×3');
    expect(within(cardFor('coin-c')).getByTestId('coin-card-copies')).toHaveTextContent('×9,999');
    expect(within(cardFor('coin-b')).queryByTestId('coin-card-copies')).not.toBeInTheDocument();
    expect(within(cardFor('coin-d')).queryByTestId('coin-card-copies')).not.toBeInTheDocument();
  });

  it('cards: the note mark appears only on coins with a note', () => {
    renderSection('cards', () => true, { subgroup: DETAIL_GROUP });

    expect(within(cardFor('coin-a')).getByTestId('coin-card-note')).toBeInTheDocument();
    expect(within(cardFor('coin-d')).getByTestId('coin-card-note')).toBeInTheDocument();
    expect(within(cardFor('coin-b')).queryByTestId('coin-card-note')).not.toBeInTheDocument();
    expect(within(cardFor('coin-c')).queryByTestId('coin-card-note')).not.toBeInTheDocument();
  });

  it('rows: ×N after the grade chip, and the note mark after ×N', () => {
    renderSection('rows', () => true, { subgroup: DETAIL_GROUP });
    const row = rowFor('coin-a');
    const grade = within(row).getByTestId('collection-row-grade');
    const copies = within(row).getByTestId('collection-row-copies');
    const note = within(row).getByTestId('collection-row-note');

    expect(copies).toHaveTextContent('×3');
    expect(copies).toHaveAttribute('aria-label', '3 copies');
    expect(note).toHaveAttribute('aria-label', 'Has a note');
    expect(grade.compareDocumentPosition(copies) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(copies.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('rows: only what each coin has, and never inside the link', () => {
    renderSection('rows', () => true, { subgroup: DETAIL_GROUP });

    expect(within(rowFor('coin-c')).getByTestId('collection-row-copies')).toHaveTextContent('×9,999');
    expect(within(rowFor('coin-c')).queryByTestId('collection-row-note')).not.toBeInTheDocument();
    expect(within(rowFor('coin-d')).getByTestId('collection-row-note')).toBeInTheDocument();
    expect(within(rowFor('coin-d')).queryByTestId('collection-row-copies')).not.toBeInTheDocument();
    expect(within(rowFor('coin-b')).queryByTestId('collection-row-copies')).not.toBeInTheDocument();
    expect(within(rowFor('coin-a')).getByTestId('collection-row-link')).not.toHaveTextContent('×3');
  });

  it('a removed coin shows no ×N, grade or note mark, on a card or a row', () => {
    const { unmount } = renderSection('cards', (id) => id !== 'coin-a', { subgroup: DETAIL_GROUP });
    expect(within(cardFor('coin-a')).queryByTestId('coin-card-copies')).not.toBeInTheDocument();
    expect(within(cardFor('coin-a')).queryByTestId('coin-card-note')).not.toBeInTheDocument();
    expect(within(cardFor('coin-a')).queryByTestId('coin-card-grade')).not.toBeInTheDocument();
    expect(within(cardFor('coin-c')).getByTestId('coin-card-copies')).toBeInTheDocument();
    unmount();

    renderSection('rows', (id) => id !== 'coin-a', { subgroup: DETAIL_GROUP });
    expect(within(rowFor('coin-a')).queryByTestId('collection-row-copies')).not.toBeInTheDocument();
    expect(within(rowFor('coin-a')).queryByTestId('collection-row-note')).not.toBeInTheDocument();
    expect(within(rowFor('coin-a')).queryByTestId('collection-row-grade')).not.toBeInTheDocument();
  });

  it('never shows price or note text on a card or a row', () => {
    const priced = item('coin-p', null, {}, { quantity: 2, note: 'secret words', pricePaid: '1450.00', currency: 'EUR' });
    const subgroup: CollectionSubgroup = { ...SUBGROUP, items: [priced] };

    const { unmount } = renderSection('cards', () => true, { subgroup });
    expect(document.body.textContent).not.toContain('secret words');
    expect(document.body.textContent).not.toContain('1450');
    unmount();

    renderSection('rows', () => true, { subgroup });
    expect(document.body.textContent).not.toContain('secret words');
    expect(document.body.textContent).not.toContain('1450');
  });
});
