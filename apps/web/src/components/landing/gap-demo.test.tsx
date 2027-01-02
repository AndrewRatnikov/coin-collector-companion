/**
 * Tests for: GapDemo (variants A and B, filter, no automatic switch, examples line, save link) and the variant-B flow
 * through LandingHero
 * run_20270101_192626: the 2.5 s auto-switch, its constant and its notes are gone; its tests are replaced.
 * Contract source: runs/run_20261117_063301/plan.md § Interface Contract → Component: GapDemo, Component: LandingHero
 *                   runs/run_20261203_215929/plan.md § Interface Contract (Swap plumbing: GapDemo holds useCoinSwap)
 * Covers criteria: #8, #11, #12 (from prd.md); swap on the landing demo (run_20261203_215929)
 *
 * matchMedia is absent in jsdom (useMediaQuery then reads false). The reduced-motion tests install a mock
 * that answers by query, so only `prefers-reduced-motion` is true there.
 *
 * run_20261203_215929: the cards now carry a coin pair with a swap button, so the "no buttons inside a card"
 * check ignores coin-pair-swap, and a new block covers the swap state held by GapDemo.
 *
 * run_20270102_091853: a tap anywhere on a sample card marks it (one whole-card button, coin-card-toggle), no
 * card flips in either variant, and the sign-up note sits directly under gap-demo-header. The swap tests are
 * replaced by no-flip tests.
 * Contract source: runs/run_20270102_091853/plan.md § Interface Contract → Component: GapDemo
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GapDemo, type GapDemoProps } from '@/components/landing/gap-demo';
import { LandingHero } from '@/components/landing/landing-hero';
import { track } from '@/lib/analytics';
import { fill } from '@/lib/fill-template';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import en from '@/lib/i18n/locales/en';
import es from '@/lib/i18n/locales/es';
import { LINCOLN_SAMPLE_MOBILE_SLOTS, LINCOLN_SAMPLE_SLOTS } from '@/lib/landing/lincoln-sample';

vi.mock('@/lib/analytics', () => ({ track: vi.fn() }));

function installMatchMedia(reduced: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reduced : false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
    }),
  });
}

function renderDemo(over: Partial<GapDemoProps> = {}) {
  const props: GapDemoProps = {
    slots: LINCOLN_SAMPLE_SLOTS,
    setCoinCount: 142,
    fullChecklistHref: '/sets/canonical',
    ...over,
  };
  const view = render(<GapDemo {...props} />);
  return { ...view, props };
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function cardFor(coinId: string): HTMLElement {
  const card = screen.getAllByTestId('coin-card').find((el) => el.getAttribute('data-coin-id') === coinId);
  if (!card) throw new Error(`no card for ${coinId}`);
  return card;
}

function withOwned(ids: string[]) {
  return LINCOLN_SAMPLE_SLOTS.map((slot) => (ids.includes(slot.id) ? { ...slot, owned: true } : slot));
}

describe('GapDemo: variant A (read-only, default)', () => {
  it('shows the sample numbers: 16 of 24 owned, 67%, a progressbar and the All/Missing counts', () => {
    renderDemo();

    expect(screen.getByTestId('gap-demo')).toHaveAttribute('data-filter', 'all');
    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('16 of 24 owned');
    expect(screen.getByTestId('gap-demo-percent')).toHaveTextContent('67%');
    const progress = screen.getByTestId('gap-demo-progress');
    expect(progress).toHaveAttribute('role', 'progressbar');
    expect(progress).toHaveAttribute('aria-label', en['landing.progressLabel']);
    expect(Number(progress.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
    expect(screen.getByTestId('gap-demo-filter-all')).toHaveTextContent(/All\s*24/);
    expect(screen.getByTestId('gap-demo-filter-all')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('gap-demo-filter-missing')).toHaveTextContent(/Missing\s*8/);
    expect(screen.getByTestId('gap-demo-filter-missing')).toHaveAttribute('aria-pressed', 'false');
  });

  it('computes the numbers from the slots it is given', () => {
    renderDemo({ slots: LINCOLN_SAMPLE_MOBILE_SLOTS });

    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('8 of 12 owned');
    expect(screen.getByTestId('gap-demo-percent')).toHaveTextContent('67%');
    expect(screen.getByTestId('gap-demo-filter-all')).toHaveTextContent(/All\s*12/);
    expect(screen.getByTestId('gap-demo-filter-missing')).toHaveTextContent(/Missing\s*4/);
    expect(screen.getAllByTestId('coin-card')).toHaveLength(12);
  });

  it('renders 24 read-only cards with a check, a coin pair, no buttons and no links inside any card', () => {
    renderDemo();

    const cards = screen.getAllByTestId('coin-card');
    expect(cards).toHaveLength(24);
    for (const card of cards) {
      expect(within(card).getByTestId('coin-card-check')).toHaveAttribute('aria-hidden', 'true');
      expect(within(card).getByTestId('coin-pair')).toBeInTheDocument();
      expect(within(card).queryAllByRole('button')).toHaveLength(0);
      expect(within(card).queryAllByRole('link')).toHaveLength(0);
    }
    expect(screen.queryByTestId('status-toggle')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-toggle')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-link')).not.toBeInTheDocument();
  });

  it('titles cards by collector notation and shows the status labels from the landing area', () => {
    renderDemo();

    expect(within(cardFor('sample-1909-S-VDB')).getByTestId('coin-card-title')).toHaveTextContent(/^1909-S VDB$/);
    expect(within(cardFor('sample-1909')).getByTestId('coin-card-title')).toHaveTextContent(/^1909$/);
    expect(within(cardFor('sample-1909')).getByTestId('coin-card-status')).toHaveTextContent(
      en['landing.statusOwned'],
    );
    expect(within(cardFor('sample-1909-S-VDB')).getByTestId('coin-card-status')).toHaveTextContent(
      en['landing.statusMissing'],
    );
  });

  it('marks the three key dates with a small key-date badge', () => {
    renderDemo();

    const keyBadges = screen.getAllByTestId('badge').filter((b) => b.getAttribute('data-variant') === 'key-date');
    expect(keyBadges).toHaveLength(3);
    for (const badge of keyBadges) expect(badge).toHaveAttribute('data-size', 'small');
  });

  it('has no try hint and no save note, and tapping a card does nothing', () => {
    renderDemo();

    expect(screen.queryByTestId('gap-demo-try-hint')).not.toBeInTheDocument();
    fireEvent.click(within(cardFor('sample-1909-S-VDB')).getByTestId('coin-card-check'));
    fireEvent.click(cardFor('sample-1909-S-VDB'));

    expect(screen.queryByTestId('gap-demo-save-note')).not.toBeInTheDocument();
    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('16 of 24 owned');
  });

  it('groups the cards by year with "{owned} of {total}" summaries', () => {
    renderDemo();

    const groups = screen.getAllByTestId('gap-demo-group');
    expect(groups.map((g) => g.getAttribute('data-year'))).toEqual([
      '1909',
      '1910',
      '1911',
      '1912',
      '1913',
      '1914',
      '1915',
      '1916',
    ]);
    const summaryOf = (year: string) =>
      within(groups.find((g) => g.getAttribute('data-year') === year) as HTMLElement).getByTestId(
        'gap-demo-group-summary',
      );
    expect(summaryOf('1909')).toHaveTextContent('2 of 4');
    expect(summaryOf('1910')).toHaveTextContent('1 of 2');
    expect(summaryOf('1911')).toHaveTextContent('3 of 3');
    expect(summaryOf('1914')).toHaveTextContent('1 of 3');
    expect(groups[0]).toHaveAttribute('aria-label', '1909');
  });

  it('sizes the year groups and card columns by container width, not by the window', () => {
    // At a 1024px window the old viewport rule (min-[900px]:grid-cols-4) put four cards in a
    // ~210px group, ~45px each. jsdom has no layout, so this pins the container-query classes:
    // the thresholds keep every compact card at ~100px or wider (see the comments in gap-demo.tsx).
    renderDemo();

    const groupsGrid = screen.getByTestId('gap-demo-groups');
    expect(groupsGrid.parentElement).toHaveClass('@container');
    expect(groupsGrid).toHaveClass('grid-cols-1', '@min-[444px]:grid-cols-2');

    for (const group of screen.getAllByTestId('gap-demo-group')) {
      expect(group).toHaveClass('@container');
      const cards = within(group).getByTestId('gap-demo-cards');
      expect(cards).toHaveClass('grid-cols-2', '@min-[316px]:grid-cols-3', '@min-[424px]:grid-cols-4');
      expect(cards.className).not.toMatch(/(^|\s)min-\[\d+px\]:grid-cols-/);
    }
    expect(groupsGrid.className).not.toMatch(/(^|\s)min-\[\d+px\]:grid-cols-/);
  });

  it('writes the subtitle with shown and total, and a short one with the year range when compact', () => {
    const { unmount } = renderDemo({ setCoinCount: 142 });
    expect(screen.getByTestId('gap-demo-subtitle')).toHaveTextContent(
      fill(en['landing.demoSubtitle'], { shown: 24, total: 142 }),
    );
    unmount();

    const other = renderDemo({ setCoinCount: 150 });
    expect(screen.getByTestId('gap-demo-subtitle')).toHaveTextContent(
      fill(en['landing.demoSubtitle'], { shown: 24, total: 150 }),
    );
    other.unmount();

    renderDemo({ compact: true, slots: LINCOLN_SAMPLE_MOBILE_SLOTS });
    expect(screen.getByTestId('gap-demo-subtitle')).toHaveTextContent(
      fill(en['landing.demoSubtitleShort'], { from: 1909, to: 1912 }),
    );
    expect(screen.getByText(en['landing.sampleLabelShort'])).toBeInTheDocument();
  });

  it('shows the sample label, the Sample badge, the set heading and the foot line', () => {
    renderDemo();

    expect(screen.getByText(en['landing.sampleLabel'])).toBeInTheDocument();
    expect(screen.getByText(en['landing.sampleBadge'])).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Lincoln Wheat Cents' })).toBeInTheDocument();
    expect(screen.getByText(fill(en['landing.demoFoot'], { from: 1909, to: 1916 }))).toBeInTheDocument();
  });

  it('links to the full checklist with the given href', () => {
    const { unmount } = renderDemo({ fullChecklistHref: '/sets/canonical/abc' });
    const link = screen.getByTestId('gap-demo-full-link');
    expect(link).toHaveAttribute('href', '/sets/canonical/abc');
    expect(link).toHaveTextContent(en['landing.seeFull']);
    unmount();

    renderDemo({ fullChecklistHref: '/sets/canonical' });
    expect(screen.getByTestId('gap-demo-full-link')).toHaveAttribute('href', '/sets/canonical');
  });

  it('has no status note about switching', () => {
    renderDemo();

    expect(screen.queryByTestId('gap-demo-note')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('GapDemo: no flip in the sample (run_20270102_091853)', () => {
  it('starts every card with the obverse in front, since the sample coins have no photos and default to the obverse', () => {
    renderDemo();

    for (const card of screen.getAllByTestId('coin-card')) {
      expect(within(card).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
    }
  });

  it.each([false, true])('has no swap control on any card (interactive %s)', (interactive) => {
    renderDemo({ interactive });

    expect(screen.getAllByTestId('coin-card')).toHaveLength(24);
    expect(screen.queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
  });

  it('keeps the same side when a read-only picture is clicked, and changes no number', () => {
    renderDemo();

    fireEvent.click(within(cardFor('sample-1909')).getByTestId('coin-pair'));

    expect(within(cardFor('sample-1909')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('16 of 24 owned');
    expect(screen.queryByTestId('gap-demo-save-note')).not.toBeInTheDocument();
  });

  it('marks the coin instead of flipping it when an interactive picture is clicked', () => {
    const onToggle = vi.fn();
    renderDemo({ interactive: true, onToggle });

    fireEvent.click(within(cardFor('sample-1909-S')).getByTestId('coin-pair'));

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith('sample-1909-S');
    expect(within(cardFor('sample-1909-S')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });

  it('shows the same side after the filter goes to Missing and back', () => {
    renderDemo({ interactive: true });
    fireEvent.click(within(cardFor('sample-1909-S')).getByTestId('coin-pair'));

    fireEvent.click(screen.getByTestId('gap-demo-filter-missing'));
    expect(within(cardFor('sample-1909-S')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
    fireEvent.click(screen.getByTestId('gap-demo-filter-all'));

    expect(within(cardFor('sample-1909-S')).getByTestId('coin-pair')).toHaveAttribute('data-front', 'obverse');
  });
});

describe('GapDemo: the All / Missing control', () => {
  it('shows only the missing coins and their years after clicking Missing', () => {
    renderDemo();

    fireEvent.click(screen.getByTestId('gap-demo-filter-missing'));

    expect(screen.getByTestId('gap-demo')).toHaveAttribute('data-filter', 'missing');
    expect(screen.getByTestId('gap-demo-filter-missing')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('gap-demo-filter-all')).toHaveAttribute('aria-pressed', 'false');
    const cards = screen.getAllByTestId('coin-card');
    expect(cards).toHaveLength(8);
    for (const card of cards) expect(card).toHaveAttribute('data-state', 'missing');
    expect(screen.getAllByTestId('gap-demo-group').map((g) => g.getAttribute('data-year'))).toEqual([
      '1909',
      '1910',
      '1912',
      '1914',
      '1915',
      '1916',
    ]);
    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('16 of 24 owned');
  });

  it('shows the 4 missing coins of the mobile slice', () => {
    renderDemo({ slots: LINCOLN_SAMPLE_MOBILE_SLOTS });

    fireEvent.click(screen.getByTestId('gap-demo-filter-missing'));

    expect(screen.getAllByTestId('coin-card')).toHaveLength(4);
    expect(screen.getAllByTestId('gap-demo-group')).toHaveLength(3);
  });

  it('goes back to all coins when All is clicked', () => {
    renderDemo();
    fireEvent.click(screen.getByTestId('gap-demo-filter-missing'));

    fireEvent.click(screen.getByTestId('gap-demo-filter-all'));

    expect(screen.getByTestId('gap-demo')).toHaveAttribute('data-filter', 'all');
    expect(screen.getAllByTestId('coin-card')).toHaveLength(24);
  });
});

describe('GapDemo: no automatic switch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(window, 'matchMedia');
  });

  it.each([
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ])('stays on All with 24 coins after 30 s (reduced motion %s, interactive %s)', (reduced, interactive) => {
    installMatchMedia(reduced);
    renderDemo({ interactive });

    advance(30000);

    expect(screen.getByTestId('gap-demo')).toHaveAttribute('data-filter', 'all');
    expect(screen.getAllByTestId('coin-card')).toHaveLength(24);
    expect(screen.queryByTestId('gap-demo-note')).not.toBeInTheDocument();
  });

  it('changes only when the visitor chooses, and stays where it was put', () => {
    renderDemo();

    fireEvent.click(screen.getByTestId('gap-demo-filter-missing'));
    advance(10000);
    expect(screen.getByTestId('gap-demo')).toHaveAttribute('data-filter', 'missing');

    fireEvent.click(screen.getByTestId('gap-demo-filter-all'));
    advance(10000);
    expect(screen.getByTestId('gap-demo')).toHaveAttribute('data-filter', 'all');
  });
});

describe('GapDemo: the examples line (run_20270101_192626 criterion 18)', () => {
  type PhotoField = 'obverseImageUrl' | 'reverseImageUrl' | 'combinedImageUrl';

  function withPhoto(id: string, field: PhotoField = 'obverseImageUrl') {
    return LINCOLN_SAMPLE_SLOTS.map((slot) =>
      slot.id === id ? { ...slot, coin: { ...slot.coin, [field]: 'https://img.example/x.jpg' } } : slot,
    );
  }

  it('is absent when no sample coin has a photo', () => {
    renderDemo();

    expect(screen.queryByTestId('gap-demo-photo-note')).not.toBeInTheDocument();
  });

  it.each<PhotoField>(['obverseImageUrl', 'reverseImageUrl', 'combinedImageUrl'])(
    'appears once, after the coins, when a coin has %s',
    (field) => {
      renderDemo({ slots: withPhoto('sample-1909', field) });

      expect(screen.getAllByTestId('gap-demo-photo-note')).toHaveLength(1);
      const note = screen.getByTestId('gap-demo-photo-note');
      expect(note).toHaveTextContent('Photos are examples of the design, not of each coin.');
      expect(
        screen.getByTestId('gap-demo-groups').compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(screen.getByTestId('gap-demo-groups')).not.toContainElement(note);
    },
  );

  it('stays when the Missing filter hides the only coin with a photo', () => {
    renderDemo({ slots: withPhoto('sample-1909') });

    fireEvent.click(screen.getByTestId('gap-demo-filter-missing'));

    expect(screen.queryByTestId('placeholder-coin-image')).not.toBeInTheDocument();
    expect(screen.getByTestId('gap-demo-photo-note')).toBeInTheDocument();
  });

  it('reads in Spanish under a Spanish provider', () => {
    render(
      <I18nProvider initialLocale="es">
        <GapDemo slots={withPhoto('sample-1909')} setCoinCount={142} fullChecklistHref="/sets/canonical" />
      </I18nProvider>,
    );

    expect(screen.getByTestId('gap-demo-photo-note')).toHaveTextContent(
      'Las fotos son ejemplos del diseño, no de cada moneda.',
    );
    expect(es['landing.photoNote']).not.toBe(en['landing.photoNote']);
  });
});

describe('GapDemo: the sign-up link after a tap (run_20270101_192626 criterion 19)', () => {
  it.each([
    '/signup?returnTo=%2Fsets%2Fnew%3FcloneFrom%3Dcanonical%26cloneFromId%3Dabc',
    '/signup?returnTo=%2Fsets%2Fnew%3FcloneFrom%3Dcanonical%26cloneFromId%3Dxyz',
  ])('uses the saveHref it is given (%s), with the same text and no event', (saveHref) => {
    vi.mocked(track).mockReset();
    renderDemo({ interactive: true, saveHref });

    fireEvent.click(within(cardFor('sample-1909-S-VDB')).getByTestId('coin-card-toggle'));
    const link = screen.getByTestId('gap-demo-save-link');

    expect(link).toHaveAttribute('href', saveHref);
    expect(link).toHaveTextContent(en['landing.ctaPrimary']);

    link.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(link);

    expect(track).not.toHaveBeenCalled();
  });
});

describe('GapDemo: variant B (interactive)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('makes every card one button with the tick inside, and shows the try hint', () => {
    renderDemo({ interactive: true });

    const cards = screen.getAllByTestId('coin-card');
    expect(cards).toHaveLength(24);
    for (const card of cards) {
      const toggle = within(card).getByTestId('coin-card-toggle');
      expect(toggle.tagName).toBe('BUTTON');
      expect(toggle).toHaveAttribute('aria-pressed');
      expect(within(card).getAllByRole('button')).toEqual([toggle]);
      const check = within(toggle).getByTestId('coin-card-check');
      expect(check).toHaveAttribute('aria-hidden', 'true');
      expect(within(card).queryByTestId('status-toggle')).not.toBeInTheDocument();
      expect(within(card).queryAllByRole('link')).toHaveLength(0);
    }
    expect(screen.getByTestId('gap-demo-try-hint')).toHaveTextContent(en['landing.tryHint']);
  });

  it('labels the toggles with markOwned for a missing coin and markMissing for an owned one', () => {
    renderDemo({ interactive: true });

    const missing = within(cardFor('sample-1909-S-VDB')).getByTestId('coin-card-toggle');
    expect(missing).toHaveAttribute('aria-pressed', 'false');
    expect(missing).toHaveAccessibleName(fill(en['landing.markOwned'], { coin: '1909-S VDB' }));
    const owned = within(cardFor('sample-1909')).getByTestId('coin-card-toggle');
    expect(owned).toHaveAttribute('aria-pressed', 'true');
    expect(owned).toHaveAccessibleName(fill(en['landing.markMissing'], { coin: '1909' }));
  });

  it('calls onToggle with the coin id and shows the save note with a signup link after the first tap', () => {
    const onToggle = vi.fn();
    renderDemo({ interactive: true, onToggle });
    expect(screen.queryByTestId('gap-demo-save-note')).not.toBeInTheDocument();

    fireEvent.click(within(cardFor('sample-1909-S-VDB')).getByTestId('coin-card-toggle'));

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith('sample-1909-S-VDB');
    const note = screen.getByTestId('gap-demo-save-note');
    expect(note).toHaveTextContent(en['landing.saveNote']);
    expect(within(note).getByTestId('gap-demo-save-link')).toHaveAttribute('href', '/signup');
  });

  it('reports a different coin id for a different card', () => {
    const onToggle = vi.fn();
    renderDemo({ interactive: true, onToggle });

    fireEvent.click(within(cardFor('sample-1914-D')).getByTestId('coin-card-toggle'));

    expect(onToggle).toHaveBeenCalledWith('sample-1914-D');
  });

  it('updates its numbers when the parent passes slots with another coin owned', () => {
    const { rerender, props } = renderDemo({ interactive: true });

    rerender(<GapDemo {...props} slots={withOwned(['sample-1909-S-VDB'])} />);

    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('17 of 24 owned');
    expect(screen.getByTestId('gap-demo-percent')).toHaveTextContent('71%');
    expect(screen.getByTestId('gap-demo-filter-all')).toHaveTextContent(/All\s*24/);
    expect(screen.getByTestId('gap-demo-filter-missing')).toHaveTextContent(/Missing\s*7/);
  });

  it('moves the progressbar value when ownership changes', () => {
    const { rerender, props } = renderDemo({ interactive: true });
    const before = screen.getByTestId('gap-demo-progress').getAttribute('aria-valuenow');

    rerender(<GapDemo {...props} slots={withOwned(['sample-1909-S-VDB', 'sample-1909-S'])} />);

    expect(screen.getByTestId('gap-demo-progress').getAttribute('aria-valuenow')).not.toBe(before);
  });

  it('drops a coin from the Missing view once the parent marks it owned', () => {
    const { rerender, props } = renderDemo({ interactive: true });
    fireEvent.click(screen.getByTestId('gap-demo-filter-missing'));
    expect(screen.getAllByTestId('coin-card')).toHaveLength(8);

    rerender(<GapDemo {...props} slots={withOwned(['sample-1910-S'])} />);

    expect(screen.getAllByTestId('coin-card')).toHaveLength(7);
    expect(screen.getAllByTestId('gap-demo-group').map((g) => g.getAttribute('data-year'))).not.toContain('1910');
  });

  it('stays on All after a toggle', () => {
    vi.useFakeTimers();
    renderDemo({ interactive: true, onToggle: vi.fn() });
    advance(1000);

    fireEvent.click(within(cardFor('sample-1909-S-VDB')).getByTestId('coin-card-toggle'));
    advance(10000);

    expect(screen.getByTestId('gap-demo')).toHaveAttribute('data-filter', 'all');
  });
});

describe('GapDemo: a tap anywhere on a sample card (run_20270102_091853 criteria 1, 3)', () => {
  it.each(['coin-pair', 'coin-card-title', 'coin-card-status', 'coin-card-check'])(
    'toggles once from a click on %s',
    (testId) => {
      const onToggle = vi.fn();
      renderDemo({ interactive: true, onToggle });

      fireEvent.click(within(cardFor('sample-1909-S-VDB')).getByTestId(testId));

      expect(onToggle).toHaveBeenCalledTimes(1);
      expect(onToggle).toHaveBeenCalledWith('sample-1909-S-VDB');
    },
  );

  it('toggles from the key date badge too', () => {
    const onToggle = vi.fn();
    renderDemo({ interactive: true, onToggle });

    fireEvent.click(within(cardFor('sample-1914-D')).getByTestId('badge'));

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith('sample-1914-D');
  });

  it.each(['{Enter}', ' '])('toggles from the keyboard with "%s"', async (key) => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    renderDemo({ interactive: true, onToggle });

    within(cardFor('sample-1909-S')).getByTestId('coin-card-toggle').focus();
    await user.keyboard(key);

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith('sample-1909-S');
  });

  it('updates every number when the picture is tapped, through the parent state', () => {
    render(<LandingHero interactive setCoinCount={142} fullChecklistHref="/sets/canonical" />);
    const summary = () =>
      within(
        screen.getAllByTestId('gap-demo-group').find((g) => g.getAttribute('data-year') === '1909') as HTMLElement,
      ).getByTestId('gap-demo-group-summary');
    const progress = () => Number(screen.getByTestId('gap-demo-progress').getAttribute('aria-valuenow'));
    expect(summary()).toHaveTextContent('2 of 4');
    expect(progress()).toBe(67);

    fireEvent.click(within(cardFor('sample-1909-S')).getByTestId('coin-pair'));

    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('17 of 24 owned');
    expect(screen.getByTestId('gap-demo-percent')).toHaveTextContent('71%');
    expect(progress()).toBe(71);
    expect(screen.getByTestId('gap-demo-filter-missing')).toHaveTextContent(/Missing\s*7/);
    expect(summary()).toHaveTextContent('3 of 4');
    expect(within(cardFor('sample-1909-S')).getByTestId('coin-card-toggle')).toHaveAttribute('aria-pressed', 'true');
  });

  it('removes a card from the Missing view when its picture is tapped', () => {
    render(<LandingHero interactive setCoinCount={142} fullChecklistHref="/sets/canonical" />);
    fireEvent.click(screen.getByTestId('gap-demo-filter-missing'));
    expect(screen.getAllByTestId('coin-card')).toHaveLength(8);

    fireEvent.click(within(cardFor('sample-1910-S')).getByTestId('coin-pair'));

    expect(screen.getAllByTestId('coin-card')).toHaveLength(7);
    expect(
      screen.getAllByTestId('coin-card').map((el) => el.getAttribute('data-coin-id')),
    ).not.toContain('sample-1910-S');
  });
});

describe('GapDemo: the sign-up note sits under the header (run_20270102_091853 criterion 4)', () => {
  const FOLLOWS = Node.DOCUMENT_POSITION_FOLLOWING;

  function expectNoteUnderHeader() {
    const header = screen.getByTestId('gap-demo-header');
    expect(screen.getAllByTestId('gap-demo-save-note')).toHaveLength(1);
    const note = screen.getByTestId('gap-demo-save-note');
    expect(header.nextElementSibling).toBe(note);
    expect(header).not.toContainElement(note);
    expect(note.parentElement).toBe(screen.getByTestId('gap-demo'));
    for (const after of ['gap-demo-filter-all', 'gap-demo-groups']) {
      expect(note.compareDocumentPosition(screen.getByTestId(after)) & FOLLOWS).toBeTruthy();
    }
  }

  it('has the heading, subtitle and progress in the header row', () => {
    renderDemo({ interactive: true });
    const header = screen.getByTestId('gap-demo-header');

    expect(header).toContainElement(screen.getByRole('heading', { level: 2 }));
    for (const id of ['gap-demo-subtitle', 'gap-demo-owned', 'gap-demo-percent', 'gap-demo-progress']) {
      expect(header).toContainElement(screen.getByTestId(id));
    }
  });

  it('is absent before the first tap, then is the row right after the header', () => {
    renderDemo({ interactive: true });
    expect(screen.queryByTestId('gap-demo-save-note')).not.toBeInTheDocument();

    fireEvent.click(within(cardFor('sample-1909-S')).getByTestId('coin-pair'));

    expectNoteUnderHeader();
  });

  it('stays there, once, after a filter change and more taps', () => {
    renderDemo({ interactive: true });
    fireEvent.click(within(cardFor('sample-1909-S')).getByTestId('coin-pair'));

    fireEvent.click(screen.getByTestId('gap-demo-filter-missing'));
    expectNoteUnderHeader();
    fireEvent.click(within(cardFor('sample-1910-S')).getByTestId('coin-pair'));
    fireEvent.click(screen.getByTestId('gap-demo-filter-all'));

    expectNoteUnderHeader();
  });
});

describe('LandingHero with interactive: variant B end to end, local state only', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderHero() {
    return render(<LandingHero interactive setCoinCount={142} fullChecklistHref="/sets/canonical" />);
  }

  function toggleFor(label: string) {
    return screen.getByRole('button', { name: fill(en['landing.markOwned'], { coin: label }) });
  }

  it('is read-only without the interactive prop', () => {
    render(<LandingHero setCoinCount={142} fullChecklistHref="/sets/canonical" />);

    expect(screen.queryByTestId('status-toggle')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-toggle')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('coin-card-check')).toHaveLength(24);
  });

  it('marking 1910-S owned raises the numbers, drops it from the want list and shows the save note', () => {
    renderHero();
    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('16 of 24 owned');
    expect(screen.getByTestId('want-list-count')).toHaveTextContent('8 coins');
    expect(screen.getAllByTestId('want-list-row')).toHaveLength(6);

    fireEvent.click(toggleFor('1910-S'));

    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('17 of 24 owned');
    expect(screen.getByTestId('gap-demo-percent')).toHaveTextContent('71%');
    expect(screen.getByTestId('want-list-count')).toHaveTextContent('7 coins');
    const rows = screen.getAllByTestId('want-list-row');
    expect(rows).toHaveLength(5);
    expect(rows.map((r) => r.getAttribute('data-year'))).not.toContain('1910');
    expect(screen.getByTestId('gap-demo-save-note')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('removes only the toggled mint from a year that still has other gaps', () => {
    renderHero();
    const row1914 = () =>
      screen.getAllByTestId('want-list-row').find((r) => r.getAttribute('data-year') === '1914') as HTMLElement;
    expect(within(row1914()).getByTestId('want-list-mints')).toHaveTextContent('D ★ · S');

    fireEvent.click(toggleFor('1914-D'));

    expect(within(row1914()).getByTestId('want-list-mints')).toHaveTextContent(/^S$/);
    expect(screen.getByTestId('want-list-count')).toHaveTextContent('7 coins');
  });

  it('toggles back to missing on a second tap', () => {
    renderHero();
    fireEvent.click(toggleFor('1910-S'));

    fireEvent.click(screen.getByRole('button', { name: fill(en['landing.markMissing'], { coin: '1910-S' }) }));

    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('16 of 24 owned');
    expect(screen.getByTestId('want-list-count')).toHaveTextContent('8 coins');
    expect(screen.getAllByTestId('want-list-row')).toHaveLength(6);
  });

  it('shows the empty want list and 100% once every missing coin is marked owned, without any request', () => {
    renderHero();

    for (let i = 0; i < 8; i++) {
      const next = screen
        .getAllByTestId('coin-card-toggle')
        .find((button) => button.getAttribute('aria-pressed') === 'false');
      if (!next) throw new Error('expected a missing coin');
      fireEvent.click(next);
    }

    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('24 of 24 owned');
    expect(screen.getByTestId('gap-demo-percent')).toHaveTextContent('100%');
    expect(screen.queryAllByTestId('want-list-row')).toHaveLength(0);
    expect(screen.getByTestId('want-list-empty')).toHaveTextContent(en['landing.wantEmpty']);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('works on the 12-coin mobile slice too', () => {
    render(<LandingHero interactive compact setCoinCount={142} fullChecklistHref="/sets/canonical" />);
    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('8 of 12 owned');

    fireEvent.click(toggleFor('1912-S'));

    expect(screen.getByTestId('gap-demo-owned')).toHaveTextContent('9 of 12 owned');
    expect(screen.getByTestId('gap-demo-percent')).toHaveTextContent('75%');
    expect(screen.getByTestId('want-list-count')).toHaveTextContent('3 coins');
  });
});
