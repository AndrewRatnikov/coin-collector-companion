/**
 * Tests for: SetDetailAlbum (year-grouped, read-only album of the checklist and collector's set pages)
 * Contract source: runs/run_20270101_192626/plan.md § Interface Contract → Component: SetDetailAlbum
 * Covers criteria: #1, #2, #3, #5, #6, #9 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NO_COIN_PHOTOS, type CatalogCoin, type GapSlot } from '@coin-collector/shared';
import { SetDetailAlbum, type SetDetailAlbumProps } from '@/components/sets/set-detail-album';

function coin(id: string, year: number, over: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year,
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

const C1958 = coin('c-1958', 1958);
const C1909 = coin('c-1909', 1909, { obverseImageUrl: 'https://img.example/1909.jpg' });
const C1909S = coin('c-1909s', 1909, { mintMark: 'S' });

// Array order, position order and year order all differ.
const COINS: SetDetailAlbumProps['coins'] = [
  { id: 'usc-1958', position: 0, coin: C1958 },
  { id: 'usc-1909s', position: 2, coin: C1909S },
  { id: 'usc-1909', position: 1, coin: C1909 },
];

const VIEWER: GapSlot[] = [
  {
    id: 'usc-1909',
    position: 1,
    coin: C1909,
    owned: true,
    grade: 'VF',
    quantity: 4,
    hasDetails: true,
    needsUpgrade: true,
    notCounted: true,
  },
  { id: 'usc-1909s', position: 2, coin: C1909S, owned: false, grade: null },
  { id: 'usc-1958', position: 0, coin: C1958, owned: false, grade: null },
];

function renderAlbum(over: Partial<SetDetailAlbumProps> = {}) {
  return render(<SetDetailAlbum coins={COINS} viewerSlots={null} testId="canonical-set-album" {...over} />);
}

function itemFor(coinId: string): HTMLElement {
  const item = screen.getAllByTestId('set-album-item').find((el) => el.getAttribute('data-coin-id') === coinId);
  if (!item) throw new Error(`no album item for ${coinId}`);
  return item;
}

const itemIds = () => screen.getAllByTestId('set-album-item').map((el) => el.getAttribute('data-coin-id'));

describe('SetDetailAlbum: grouping', () => {
  it('groups by year ascending, coins by position, every coin linked to its page', () => {
    renderAlbum();

    const root = screen.getByTestId('canonical-set-album');
    expect(within(root).getAllByTestId('set-year-group').map((g) => g.getAttribute('data-year'))).toEqual([
      '1909',
      '1958',
    ]);
    expect(itemIds()).toEqual(['c-1909', 'c-1909s', 'c-1958']);
    for (const id of ['c-1909', 'c-1909s', 'c-1958']) {
      expect(within(itemFor(id)).getByTestId('coin-card-link')).toHaveAttribute('href', `/catalog/${id}`);
    }
  });

  it('uses the testId it is given for the root', () => {
    renderAlbum({ testId: 'public-set-album' });

    expect(screen.getByTestId('public-set-album')).toBeInTheDocument();
    expect(screen.queryByTestId('canonical-set-album')).not.toBeInTheDocument();
  });

  it('renders nothing at all for an empty set', () => {
    const { container } = renderAlbum({ coins: [] });

    expect(container).toBeEmptyDOMElement();
  });
});

describe('SetDetailAlbum: visitor (viewerSlots null)', () => {
  it('shows plain cards: no state, status, check, grade or year summary, and no controls but the swap', () => {
    renderAlbum();

    for (const card of screen.getAllByTestId('coin-card')) {
      expect(card).toHaveAttribute('data-state', 'visitor');
    }
    expect(screen.queryByTestId('coin-card-status')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-check')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-grade')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-toggle')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-year-group-summary')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-year-group-mark-all')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-select')).not.toBeInTheDocument();
  });
});

describe('SetDetailAlbum: signed-in viewer', () => {
  it('marks owned and missing read-only, with the grade on the owned coin only', () => {
    renderAlbum({ viewerSlots: VIEWER });

    expect(within(itemFor('c-1909')).getByTestId('coin-card')).toHaveAttribute('data-state', 'owned');
    expect(within(itemFor('c-1909s')).getByTestId('coin-card')).toHaveAttribute('data-state', 'missing');
    expect(within(itemFor('c-1958')).getByTestId('coin-card')).toHaveAttribute('data-state', 'missing');
    expect(within(itemFor('c-1909')).getByTestId('coin-card-grade')).toHaveTextContent(/^VF$/);
    expect(screen.getAllByTestId('coin-card-grade')).toHaveLength(1);
    expect(screen.getAllByTestId('coin-card-status')).toHaveLength(3);
    expect(screen.getAllByTestId('coin-card-check')).toHaveLength(3);
    expect(screen.queryByTestId('status-toggle')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-year-group-mark-all')).not.toBeInTheDocument();
  });

  it('counts every coin in the year summaries, and changes with the progress', () => {
    const { rerender } = renderAlbum({ viewerSlots: VIEWER });
    const summaries = () => screen.getAllByTestId('set-year-group-summary').map((el) => el.textContent);
    expect(summaries()).toEqual(['1 of 2 owned', '0 of 1 owned']);

    rerender(
      <SetDetailAlbum
        coins={COINS}
        viewerSlots={VIEWER.map((slot) => ({ ...slot, owned: true }))}
        testId="canonical-set-album"
      />,
    );

    expect(summaries()).toEqual(['2 of 2 owned', '1 of 1 owned']);
  });

  it('never shows copies, note, upgrade or collector-only marks, whatever the viewer slot carries', () => {
    renderAlbum({ viewerSlots: VIEWER });

    expect(screen.queryByTestId('coin-card-copies')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-note')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-upgrade')).not.toBeInTheDocument();
    expect(screen.queryByTestId('upgrade-badge')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-not-counted')).not.toBeInTheDocument();
    const card = within(itemFor('c-1909')).getByTestId('coin-card');
    expect(card).toHaveAttribute('data-upgrade', 'false');
    expect(card).toHaveAttribute('data-not-counted', 'false');
  });
});

describe('SetDetailAlbum: card titles (run_20270102_091853 criteria 9-11)', () => {
  const VDB = coin('c-vdb', 1909, { mintMark: 'S', variety: 'VDB' });
  const DELAWARE = coin('c-de', 1999, {
    mintMark: 'P',
    denomination: 'Quarter',
    name: '50 State Quarters',
    variety: 'Delaware',
    defaultSide: 'reverse',
  });
  const MIXED: SetDetailAlbumProps['coins'] = [
    { id: 'usc-1909', position: 0, coin: C1909 },
    { id: 'usc-1909s', position: 1, coin: C1909S },
    { id: 'usc-vdb', position: 2, coin: VDB },
    { id: 'usc-de', position: 3, coin: DELAWARE },
  ];

  it.each([
    ['c-1909', '1909'],
    ['c-1909s', '1909-S'],
    ['c-vdb', '1909-S VDB'],
  ])('titles %s "%s", with the series below and in the link name', (id, title) => {
    renderAlbum({ coins: MIXED });
    const item = within(itemFor(id));

    expect(item.getByTestId('coin-card-title').textContent).toBe(title);
    expect(item.getByTestId('coin-card-series')).toHaveTextContent(/^Lincoln Wheat Cent$/);
    expect(item.queryByTestId('coin-card-eyebrow')).not.toBeInTheDocument();
    expect(item.queryByTestId('coin-card-subtitle')).not.toBeInTheDocument();
    expect(item.getByTestId('coin-card-link')).toHaveAccessibleName(`${title} Lincoln Wheat Cent`);
    expect(item.getByTestId('coin-card-link')).toHaveAttribute('href', `/catalog/${id}`);
  });

  it('keeps the design name, eyebrow and subtitle of a design series coin', () => {
    renderAlbum({ coins: MIXED });
    const item = within(itemFor('c-de'));

    expect(item.getByTestId('coin-card-title')).toHaveTextContent(/^Delaware$/);
    expect(item.getByTestId('coin-card-eyebrow')).toHaveTextContent(/^50 State Quarters$/);
    expect(item.getByTestId('coin-card-subtitle')).toHaveTextContent(/^USA · Quarter · 1999-P$/);
    expect(item.queryByTestId('coin-card-series')).not.toBeInTheDocument();
    expect(item.getByTestId('coin-card-link')).toHaveAccessibleName('Delaware');
  });

  it('titles a signed-in viewer\'s cards the same way', () => {
    renderAlbum({ viewerSlots: VIEWER });

    expect(within(itemFor('c-1909s')).getByTestId('coin-card-title')).toHaveTextContent(/^1909-S$/);
    expect(within(itemFor('c-1958')).getByTestId('coin-card-title')).toHaveTextContent(/^1958$/);
  });
});

describe('SetDetailAlbum: photos and swap', () => {
  it('shows the photo, loaded lazily, where there is one and the drawn coin otherwise', () => {
    renderAlbum();

    const image = within(itemFor('c-1909')).getByTestId('placeholder-coin-image');
    expect(image).toHaveAttribute('src', 'https://img.example/1909.jpg');
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(within(itemFor('c-1909s')).queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();
    expect(within(itemFor('c-1909s')).getAllByTestId('placeholder-coin').length).toBeGreaterThanOrEqual(1);
  });

  it.each([
    ['a visitor', null],
    ['a signed-in viewer', VIEWER],
  ])('swaps only the clicked card for %s, and back again', (_label, viewerSlots) => {
    renderAlbum({ viewerSlots });
    const front = (id: string) => within(itemFor(id)).getByTestId('coin-pair').getAttribute('data-front');

    fireEvent.click(within(itemFor('c-1909s')).getByTestId('coin-pair-swap'));

    expect(front('c-1909s')).toBe('reverse');
    expect(front('c-1909')).toBe('obverse');
    expect(front('c-1958')).toBe('obverse');

    fireEvent.click(within(itemFor('c-1909s')).getByTestId('coin-pair-swap'));

    expect(front('c-1909s')).toBe('obverse');
  });
});
