/**
 * Tests for: SetRow, SetRowSkeleton
 * Contract source: runs/run_20261129_232630/plan.md § Interface Contract → Component: SetRow (CREATE)
 * Covers criteria: #3 (one link, name, bar, owned, percent, badge variants, none owned = missing),
 *                  #4 (sub line parts), #5 (bar colours) (from prd.md)
 *
 * jsdom applies no Tailwind, so layout rules (phone/desktop areas, min-h-11) are not asserted here.
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { SetRow, SetRowSkeleton } from '@/components/dashboard/set-row';

interface RowOptions {
  href?: string;
  name?: string;
  source?: string;
  ownedCount: number;
  totalCount: number;
  nextMissingTitle?: string | null;
}

function renderRow({ href = '/sets/s-1', name = 'Lincoln Wheat Cents', ...rest }: RowOptions) {
  return render(<SetRow href={href} name={name} {...rest} />);
}

const hasClass = (el: HTMLElement, cls: string) => el.className.split(/\s+/).includes(cls);

describe('SetRow: root', () => {
  it('is a single link to the given href', () => {
    renderRow({ href: '/sets/abc-123', ownedCount: 3, totalCount: 10 });

    const row = screen.getByTestId('set-row');
    expect(row.tagName).toBe('A');
    expect(row).toHaveAttribute('href', '/sets/abc-123');
  });

  it('follows a different href', () => {
    renderRow({ href: '/sets/other', ownedCount: 3, totalCount: 10 });

    expect(screen.getByTestId('set-row')).toHaveAttribute('href', '/sets/other');
  });

  it('contains no nested links or buttons', () => {
    renderRow({ ownedCount: 3, totalCount: 10, source: 'From curated checklist', nextMissingTitle: 'Denver' });

    const row = screen.getByTestId('set-row');
    expect(row.querySelectorAll('a, button')).toHaveLength(0);
  });

  it('shows the name it was given', () => {
    renderRow({ name: 'Morgan Dollars', ownedCount: 3, totalCount: 10 });

    expect(screen.getByTestId('set-row-name')).toHaveTextContent('Morgan Dollars');
  });
});

describe('SetRow: data-status', () => {
  it('is in-progress when some coins are missing', () => {
    renderRow({ ownedCount: 3, totalCount: 10 });
    expect(screen.getByTestId('set-row')).toHaveAttribute('data-status', 'in-progress');
  });

  it('is in-progress when none are owned', () => {
    renderRow({ ownedCount: 0, totalCount: 10 });
    expect(screen.getByTestId('set-row')).toHaveAttribute('data-status', 'in-progress');
  });

  it('is complete when every coin is owned', () => {
    renderRow({ ownedCount: 10, totalCount: 10 });
    expect(screen.getByTestId('set-row')).toHaveAttribute('data-status', 'complete');
  });

  it('is empty when the set has no coins', () => {
    renderRow({ ownedCount: 0, totalCount: 0 });
    expect(screen.getByTestId('set-row')).toHaveAttribute('data-status', 'empty');
  });
});

describe('SetRow: progress', () => {
  it('shows the owned text, percent and a progressbar for 8 of 10', () => {
    renderRow({ ownedCount: 8, totalCount: 10 });

    expect(screen.getByTestId('set-row-owned')).toHaveTextContent(/^8 of 10 owned$/);
    expect(screen.getByTestId('set-row-percent')).toHaveTextContent(/^80%$/);
    const bar = screen.getByTestId('set-row-progress');
    expect(bar).toHaveAttribute('role', 'progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '80');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(screen.getByTestId('set-row-progress-fill').style.width).toBe('80%');
  });

  it('rounds the percentage like SetCard did (3 of 8 is 38%)', () => {
    renderRow({ ownedCount: 3, totalCount: 8 });

    expect(screen.getByTestId('set-row-owned')).toHaveTextContent(/^3 of 8 owned$/);
    expect(screen.getByTestId('set-row-percent')).toHaveTextContent(/^38%$/);
    expect(screen.getByTestId('set-row-progress')).toHaveAttribute('aria-valuenow', '38');
    expect(screen.getByTestId('set-row-progress-fill').style.width).toBe('38%');
  });

  it('shows 0% for a set with coins and none owned', () => {
    renderRow({ ownedCount: 0, totalCount: 10 });

    expect(screen.getByTestId('set-row-owned')).toHaveTextContent(/^0 of 10 owned$/);
    expect(screen.getByTestId('set-row-percent')).toHaveTextContent(/^0%$/);
    expect(screen.getByTestId('set-row-progress-fill').style.width).toBe('0%');
  });

  it('shows 100% for a complete set', () => {
    renderRow({ ownedCount: 4, totalCount: 4 });

    expect(screen.getByTestId('set-row-percent')).toHaveTextContent(/^100%$/);
    expect(screen.getByTestId('set-row-progress')).toHaveAttribute('aria-valuenow', '100');
  });

  it('shows 0 of 0 owned and 0% for an empty set without dividing by zero', () => {
    renderRow({ ownedCount: 0, totalCount: 0 });

    expect(screen.getByTestId('set-row-owned')).toHaveTextContent(/^0 of 0 owned$/);
    expect(screen.getByTestId('set-row-percent')).toHaveTextContent(/^0%$/);
    expect(screen.getByTestId('set-row-progress')).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByTestId('set-row-progress-fill').style.width).toBe('0%');
  });

  it('labels the bar "{pct}% complete" while incomplete and "Complete" when complete', () => {
    const first = renderRow({ ownedCount: 8, totalCount: 10 });
    expect(screen.getByTestId('set-row-progress')).toHaveAttribute('aria-label', '80% complete');
    first.unmount();

    renderRow({ ownedCount: 10, totalCount: 10 });
    expect(screen.getByTestId('set-row-progress')).toHaveAttribute('aria-label', 'Complete');
  });
});

describe('SetRow: bar colour', () => {
  it('uses bg-accent (not bg-accent-700) while incomplete', () => {
    renderRow({ ownedCount: 8, totalCount: 10 });

    const fill = screen.getByTestId('set-row-progress-fill');
    expect(hasClass(fill, 'bg-accent')).toBe(true);
    expect(hasClass(fill, 'bg-accent-700')).toBe(false);
  });

  it('uses bg-accent-700 when complete', () => {
    renderRow({ ownedCount: 10, totalCount: 10 });

    const fill = screen.getByTestId('set-row-progress-fill');
    expect(hasClass(fill, 'bg-accent-700')).toBe(true);
    expect(hasClass(fill, 'bg-accent')).toBe(false);
  });
});

describe('SetRow: badge', () => {
  it('shows a missing badge with the missing count when incomplete', () => {
    renderRow({ ownedCount: 8, totalCount: 10 });

    const badge = screen.getByTestId('badge');
    expect(badge).toHaveAttribute('data-variant', 'missing');
    expect(badge).toHaveTextContent('2 missing');
    expect(screen.queryByTestId('set-row-no-coins')).not.toBeInTheDocument();
  });

  it('shows a different missing count for a different set', () => {
    renderRow({ ownedCount: 1, totalCount: 5 });

    expect(screen.getByTestId('badge')).toHaveTextContent('4 missing');
  });

  it('shows "{total} missing" when none are owned', () => {
    renderRow({ ownedCount: 0, totalCount: 10 });

    const badge = screen.getByTestId('badge');
    expect(badge).toHaveAttribute('data-variant', 'missing');
    expect(badge).toHaveTextContent('10 missing');
  });

  it('shows the complete badge when complete', () => {
    renderRow({ ownedCount: 4, totalCount: 4 });

    expect(screen.getByTestId('badge')).toHaveAttribute('data-variant', 'complete');
    expect(screen.queryByTestId('set-row-no-coins')).not.toBeInTheDocument();
  });

  it('shows the neutral "No coins yet" pill and no badge when empty', () => {
    renderRow({ ownedCount: 0, totalCount: 0 });

    expect(screen.getByTestId('set-row-no-coins')).toHaveTextContent('No coins yet');
    expect(screen.queryByTestId('badge')).not.toBeInTheDocument();
  });
});

describe('SetRow: sub line', () => {
  it('shows the source and the next coin joined by a middle dot when in progress', () => {
    renderRow({ ownedCount: 8, totalCount: 10, source: 'From curated checklist', nextMissingTitle: 'Odesa Oblast' });

    const sub = screen.getByTestId('set-row-sub');
    expect(within(sub).getByTestId('set-row-source')).toHaveTextContent('From curated checklist');
    expect(within(sub).getByTestId('set-row-next')).toHaveTextContent('Next: Odesa Oblast');
    expect(sub).toHaveTextContent('From curated checklist · Next: Odesa Oblast');
  });

  it('shows only the next part when there is no source', () => {
    renderRow({ ownedCount: 2, totalCount: 10, nextMissingTitle: 'Kyiv Oblast' });

    const sub = screen.getByTestId('set-row-sub');
    expect(within(sub).getByTestId('set-row-next')).toHaveTextContent('Next: Kyiv Oblast');
    expect(screen.queryByTestId('set-row-source')).not.toBeInTheDocument();
    expect(sub).not.toHaveTextContent('·');
  });

  it('shows only the source when no coin title is given', () => {
    renderRow({ ownedCount: 2, totalCount: 10, source: 'From a collector’s set' });

    const sub = screen.getByTestId('set-row-sub');
    expect(within(sub).getByTestId('set-row-source')).toHaveTextContent('From a collector’s set');
    expect(screen.queryByTestId('set-row-next')).not.toBeInTheDocument();
    expect(sub).not.toHaveTextContent('·');
  });

  it('omits the next part when the title is null or empty', () => {
    const first = renderRow({ ownedCount: 2, totalCount: 10, source: 'From curated checklist', nextMissingTitle: null });
    expect(screen.queryByTestId('set-row-next')).not.toBeInTheDocument();
    first.unmount();

    renderRow({ ownedCount: 2, totalCount: 10, source: 'From curated checklist', nextMissingTitle: '' });
    expect(screen.queryByTestId('set-row-next')).not.toBeInTheDocument();
  });

  it('renders no sub line at all when there is neither a source nor a next part', () => {
    renderRow({ ownedCount: 2, totalCount: 10 });

    expect(screen.queryByTestId('set-row-sub')).not.toBeInTheDocument();
  });

  it('omits the next part for a complete set even when a title is passed', () => {
    renderRow({ ownedCount: 4, totalCount: 4, source: 'From curated checklist', nextMissingTitle: 'Denver' });

    expect(screen.queryByTestId('set-row-next')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-row-source')).toBeInTheDocument();
  });

  it('omits the next part for an empty set and the sub line when it has no source', () => {
    renderRow({ ownedCount: 0, totalCount: 0, nextMissingTitle: 'Denver' });

    expect(screen.queryByTestId('set-row-next')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-row-sub')).not.toBeInTheDocument();
  });
});

describe('SetRowSkeleton', () => {
  it('renders a hidden skeleton row with skeleton blocks', () => {
    render(<SetRowSkeleton />);

    const row = screen.getByTestId('set-row-skeleton');
    expect(row).toHaveAttribute('aria-hidden', 'true');
    expect(within(row).getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('is not a real row', () => {
    render(<SetRowSkeleton />);

    expect(screen.queryByTestId('set-row')).not.toBeInTheDocument();
  });
});
