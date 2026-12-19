/**
 * Tests for: ColumnChart (hand-written SVG column chart)
 * Contract source: runs/run_20261219_180632/plan.md § Interface Contract → Component: ColumnChart
 * Covers criteria: #10, #18, #19 (from prd.md)
 *
 * jsdom has no matchMedia, so by default the chart renders its phone layout; the wide layout tests
 * stub window.matchMedia.
 *
 * CONTRACT_GAPS:
 * - CONTRACT_GAP: the exact viewBox attribute text is not given beyond "311x220", "900x280" and "440x240";
 *   tests expect '0 0 W H'.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ColumnChart, type ColumnChartColumn, type ColumnChartProps } from '@/components/stats/column-chart';

const AXIS = { max: 6, ticks: [0, 2, 4, 6] };

function column(over: Partial<ColumnChartColumn> & Pick<ColumnChartColumn, 'key'>): ColumnChartColumn {
  return {
    label: `Wide ${over.key}`,
    compactLabel: over.key,
    total: 3,
    added: 1,
    valueText: '3',
    valueMode: 'none',
    ...over,
  };
}

function props(over: Partial<ColumnChartProps> = {}): ColumnChartProps {
  return {
    testId: 'stats-progress-chart',
    ariaLabel: 'Coins owned at the end of each period',
    columns: ['a', 'b', 'c', 'd', 'e', 'f'].map((key, i) => column({ key, total: i + 1, added: i % 2 })),
    axis: AXIS,
    formatTick: (value) => `${value}u`,
    tone: 'two-tone',
    size: 'wide',
    labelEvery: { wide: 1, compact: 2 },
    ...over,
  };
}

function stubWide(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation(() => ({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ColumnChart: the image', () => {
  it('is one svg with role img, the label and the test id', () => {
    render(<ColumnChart {...props()} />);
    const svg = screen.getByTestId('stats-progress-chart');
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg).toHaveAttribute('role', 'img');
    expect(svg).toHaveAttribute('aria-label', 'Coins owned at the end of each period');
  });

  it('takes the label and test id from its props', () => {
    render(<ColumnChart {...props({ testId: 'stats-years-chart', ariaLabel: 'Coins by decade of issue.' })} />);
    expect(screen.getByTestId('stats-years-chart')).toHaveAttribute('aria-label', 'Coins by decade of issue.');
    expect(screen.queryByTestId('stats-progress-chart')).not.toBeInTheDocument();
  });

  it('has no title, tooltip or animation', () => {
    const { container } = render(<ColumnChart {...props()} />);
    expect(container.querySelector('title')).toBeNull();
    expect(container.querySelector('animate, animateTransform, set')).toBeNull();
  });

  it('uses the phone viewBox when there is no wide screen', () => {
    render(<ColumnChart {...props()} />);
    expect(screen.getByTestId('stats-progress-chart')).toHaveAttribute('viewBox', '0 0 311 220');
  });

  it('uses the wide viewBox for size wide on a wide screen', () => {
    stubWide(true);
    render(<ColumnChart {...props({ size: 'wide' })} />);
    expect(screen.getByTestId('stats-progress-chart')).toHaveAttribute('viewBox', '0 0 900 280');
  });

  it('uses the half viewBox for size half on a wide screen', () => {
    stubWide(true);
    render(<ColumnChart {...props({ size: 'half' })} />);
    expect(screen.getByTestId('stats-progress-chart')).toHaveAttribute('viewBox', '0 0 440 240');
  });

  it('uses the phone viewBox for size half on a narrow screen', () => {
    stubWide(false);
    render(<ColumnChart {...props({ size: 'half' })} />);
    expect(screen.getByTestId('stats-progress-chart')).toHaveAttribute('viewBox', '0 0 311 220');
  });
});

describe('ColumnChart: columns and axis', () => {
  it('draws one group per column with its key, total and added', () => {
    render(<ColumnChart {...props()} />);
    const groups = screen.getAllByTestId('stats-chart-column');
    expect(groups).toHaveLength(6);
    expect(groups.map((g) => g.getAttribute('data-key'))).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(groups.map((g) => g.getAttribute('data-total'))).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(groups.map((g) => g.getAttribute('data-added'))).toEqual(['0', '1', '0', '1', '0', '1']);
  });

  it('writes one tick per axis value through formatTick', () => {
    render(<ColumnChart {...props()} />);
    expect(screen.getAllByTestId('stats-chart-tick').map((t) => t.textContent)).toEqual(['0u', '2u', '4u', '6u']);
  });

  it('follows another axis and another formatter', () => {
    render(
      <ColumnChart {...props({ axis: { max: 100, ticks: [0, 25, 50, 75, 100] }, formatTick: (v) => `${v}%` })} />,
    );
    expect(screen.getAllByTestId('stats-chart-tick').map((t) => t.textContent)).toEqual([
      '0%',
      '25%',
      '50%',
      '75%',
      '100%',
    ]);
  });

  it('uses the token fill classes for a two-tone chart', () => {
    const { container } = render(<ColumnChart {...props({ tone: 'two-tone' })} />);
    expect(container.querySelector('.fill-accent-700')).not.toBeNull();
    expect(container.querySelector('.fill-accent-400')).not.toBeNull();
    expect(container.querySelector('.fill-accent')).toBeNull();
  });

  it('uses the single accent fill for a single-tone chart', () => {
    const { container } = render(<ColumnChart {...props({ tone: 'single' })} />);
    expect(container.querySelector('.fill-accent')).not.toBeNull();
    expect(container.querySelector('.fill-accent-700')).toBeNull();
    expect(container.querySelector('.fill-accent-400')).toBeNull();
  });
});

describe('ColumnChart: axis labels', () => {
  it('labels every second column on a phone when labelEvery.compact is 2, with the compact text', () => {
    render(<ColumnChart {...props({ labelEvery: { wide: 1, compact: 2 } })} />);
    expect(screen.getAllByTestId('stats-chart-label').map((l) => l.textContent)).toEqual(['a', 'c', 'e']);
  });

  it('labels every column when the interval is 1', () => {
    render(<ColumnChart {...props({ labelEvery: { wide: 1, compact: 1 } })} />);
    expect(screen.getAllByTestId('stats-chart-label').map((l) => l.textContent)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('uses the wide text and the wide interval on a wide screen', () => {
    stubWide(true);
    render(<ColumnChart {...props({ labelEvery: { wide: 3, compact: 1 } })} />);
    expect(screen.getAllByTestId('stats-chart-label').map((l) => l.textContent)).toEqual(['Wide a', 'Wide d']);
  });

  it('raises the interval instead of letting labels overlap', () => {
    const long = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((key) =>
      column({ key, compactLabel: `Very long label ${key}` }),
    );
    render(<ColumnChart {...props({ columns: long, labelEvery: { wide: 1, compact: 1 } })} />);
    const shown = screen.getAllByTestId('stats-chart-label');
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(8);
  });
});

describe('ColumnChart: value labels', () => {
  it('writes the text of an always column and nothing for a none column', () => {
    const columns = [
      column({ key: 'a', valueText: '11', valueMode: 'none' }),
      column({ key: 'b', valueText: '42', valueMode: 'always' }),
    ];
    render(<ColumnChart {...props({ columns })} />);
    expect(screen.getAllByTestId('stats-chart-value').map((v) => v.textContent)).toEqual(['42']);
  });

  it('writes no value when every column is none', () => {
    render(<ColumnChart {...props()} />);
    expect(screen.queryByTestId('stats-chart-value')).not.toBeInTheDocument();
  });
});

describe('ColumnChart: links', () => {
  it('wraps only the columns with an href in a link, out of the tab order', () => {
    const columns = [
      column({ key: 'a', href: '/collection?yearFrom=1940&yearTo=1949' }),
      column({ key: 'b' }),
      column({ key: 'c', href: '/collection?yearTo=1889' }),
    ];
    render(<ColumnChart {...props({ columns })} />);
    const links = screen.getAllByTestId('stats-chart-link');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', '/collection?yearFrom=1940&yearTo=1949');
    expect(links[1]).toHaveAttribute('href', '/collection?yearTo=1889');
    links.forEach((link) => expect(link).toHaveAttribute('tabindex', '-1'));
  });

  it('has no link when no column has an href', () => {
    render(<ColumnChart {...props()} />);
    expect(screen.queryByTestId('stats-chart-link')).not.toBeInTheDocument();
  });
});
