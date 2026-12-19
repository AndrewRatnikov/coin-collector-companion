/**
 * Tests for: components/stats/chart-layout (axis scale and column geometry, pure)
 * Contract source: runs/run_20261219_180632/plan.md § Interface Contract → Module: chart-layout.ts
 * Covers criteria: #10 (axis rule, labels), #11 (percent axis) (from prd.md)
 *
 * CONTRACT_GAPS:
 * - CONTRACT_GAP: the stacking order of the two tones (which part is on top) and the text-anchor of a value
 *   label are not specified; tests only check that top <= split <= plot bottom and that label x stays
 *   inside the viewBox.
 */

import { describe, expect, it } from 'vitest';
import {
  PERCENT_AXIS,
  VALUE_CHAR_WIDTH,
  layoutColumns,
  niceAxis,
  type ChartBox,
  type LayoutColumnInput,
} from '@/components/stats/chart-layout';

describe('niceAxis', () => {
  it('rounds 148 up to 160 by 40', () => {
    expect(niceAxis(148)).toEqual({ max: 160, ticks: [0, 40, 80, 120, 160] });
  });

  it('rounds 4812 up to 6000 by 2000', () => {
    expect(niceAxis(4812)).toEqual({ max: 6000, ticks: [0, 2000, 4000, 6000] });
  });

  it('gives 0 to 1 for an empty chart', () => {
    expect(niceAxis(0)).toEqual({ max: 1, ticks: [0, 1] });
  });

  it('uses a step of 1 for small values', () => {
    expect(niceAxis(1)).toEqual({ max: 1, ticks: [0, 1] });
    expect(niceAxis(4)).toEqual({ max: 4, ticks: [0, 1, 2, 3, 4] });
  });

  it('moves to the next step when four steps of the last one fall short', () => {
    expect(niceAxis(5)).toEqual({ max: 6, ticks: [0, 2, 4, 6] });
    expect(niceAxis(9)).toEqual({ max: 12, ticks: [0, 4, 8, 12] });
  });

  it('ends exactly at a value that is a multiple of a step', () => {
    expect(niceAxis(40).max).toBe(40);
    expect(niceAxis(40).ticks).toEqual([0, 10, 20, 30, 40]);
  });

  it.each([2, 3, 7, 13, 37, 99, 148, 1001, 4812, 12345, 99999])(
    'covers %i with at most four equal steps starting at 0',
    (tallest) => {
      const { max, ticks } = niceAxis(tallest);
      expect(ticks[0]).toBe(0);
      expect(ticks.at(-1)).toBe(max);
      expect(max).toBeGreaterThanOrEqual(tallest);
      expect(ticks.length - 1).toBeLessThanOrEqual(4);
      const step = ticks[1] - ticks[0];
      expect(step).toBeGreaterThanOrEqual(1);
      ticks.forEach((tick, i) => expect(tick).toBe(i * step));
      // The step is 1, 2, 4 or 5 times a power of ten.
      const mantissa = step / 10 ** Math.floor(Math.log10(step));
      expect([1, 2, 4, 5]).toContain(mantissa);
    },
  );

  it('gives a different axis for a different tallest column', () => {
    expect(niceAxis(148).max).not.toBe(niceAxis(4812).max);
  });
});

describe('PERCENT_AXIS', () => {
  it('runs 0 to 100 by 25', () => {
    expect(PERCENT_AXIS).toEqual({ max: 100, ticks: [0, 25, 50, 75, 100] });
  });
});

describe('VALUE_CHAR_WIDTH', () => {
  it('is a positive estimate in pixels', () => {
    expect(VALUE_CHAR_WIDTH).toBeGreaterThan(0);
    expect(VALUE_CHAR_WIDTH).toBeLessThan(20);
  });
});

describe('layoutColumns', () => {
  const BOX: ChartBox = { width: 300, height: 220, left: 30, right: 290, top: 30, bottom: 190 };
  const AXIS = { max: 100, ticks: [0, 25, 50, 75, 100] };

  function col(over: Partial<LayoutColumnInput> = {}): LayoutColumnInput {
    return { total: 50, added: 10, valueText: '50', valueMode: 'none', ...over };
  }

  it('returns nothing for no columns', () => {
    expect(layoutColumns([], AXIS, BOX)).toEqual([]);
  });

  it('places columns left to right inside the plot without overlap', () => {
    const laid = layoutColumns([col(), col(), col(), col()], AXIS, BOX);
    expect(laid).toHaveLength(4);
    laid.forEach((c) => {
      expect(c.width).toBeGreaterThan(0);
      expect(c.x).toBeGreaterThanOrEqual(BOX.left);
      expect(c.x + c.width).toBeLessThanOrEqual(BOX.right);
      expect(c.center).toBeCloseTo(c.x + c.width / 2, 6);
    });
    for (let i = 1; i < laid.length; i += 1) {
      expect(laid[i].x).toBeGreaterThanOrEqual(laid[i - 1].x + laid[i - 1].width);
    }
  });

  it('scales the column top with the total', () => {
    const [empty, half, full] = layoutColumns([col({ total: 0, added: 0 }), col({ total: 50, added: 0 }), col({ total: 100, added: 0 })], AXIS, BOX);
    expect(empty.top).toBeCloseTo(BOX.bottom, 6);
    expect(half.top).toBeCloseTo((BOX.top + BOX.bottom) / 2, 6);
    expect(full.top).toBeCloseTo(BOX.top, 6);
  });

  it('follows the axis maximum', () => {
    const [a] = layoutColumns([col({ total: 50 })], { max: 200, ticks: [0, 200] }, BOX);
    const [b] = layoutColumns([col({ total: 50 })], AXIS, BOX);
    expect(a.top).toBeGreaterThan(b.top);
  });

  it('keeps the split between the top and the bottom, and moves it with the added part', () => {
    const [none, some, all] = layoutColumns(
      [col({ total: 60, added: 0 }), col({ total: 60, added: 20 }), col({ total: 60, added: 60 })],
      AXIS,
      BOX,
    );
    [none, some, all].forEach((c) => {
      expect(c.split).toBeGreaterThanOrEqual(c.top - 1e-6);
      expect(c.split).toBeLessThanOrEqual(BOX.bottom + 1e-6);
    });
    expect(none.top).toBeCloseTo(some.top, 6);
    expect(new Set([none.split, some.split, all.split]).size).toBe(3);
  });

  it('gives no label to a none column and puts the text on an always column', () => {
    const [a, b] = layoutColumns(
      [col({ valueMode: 'none', valueText: 'x' }), col({ valueMode: 'always', valueText: '1,234' })],
      AXIS,
      BOX,
    );
    expect(a.value).toBeNull();
    expect(b.value?.text).toBe('1,234');
    expect(b.value!.y).toBeLessThanOrEqual(b.top);
  });

  it('keeps an always label inside the viewBox, even on the first and last column', () => {
    const text = 'x'.repeat(8);
    const laid = layoutColumns(
      [col({ valueMode: 'always', valueText: text }), col(), col({ valueMode: 'always', valueText: text })],
      AXIS,
      BOX,
    );
    [laid[0], laid[2]].forEach((c) => {
      expect(c.value!.x).toBeGreaterThanOrEqual(0);
      expect(c.value!.x).toBeLessThanOrEqual(BOX.width);
    });
  });

  it('places always labels even when they overlap each other', () => {
    const wide = 'x'.repeat(Math.ceil(120 / VALUE_CHAR_WIDTH));
    const laid = layoutColumns(
      [col({ total: 100, valueMode: 'always', valueText: wide }), col({ total: 100, valueMode: 'always', valueText: wide })],
      AXIS,
      BOX,
    );
    expect(laid[0].value).not.toBeNull();
    expect(laid[1].value).not.toBeNull();
  });

  it('shows an if-room label when nothing is near it', () => {
    const laid = layoutColumns(
      [col({ total: 100, valueMode: 'if-room', valueText: '99' }), col({ total: 10 })],
      AXIS,
      BOX,
    );
    expect(laid[0].value?.text).toBe('99');
  });

  it('drops an if-room label that would touch a taller neighbouring column', () => {
    const narrow: ChartBox = { width: 100, height: 220, left: 0, right: 100, top: 30, bottom: 190 };
    const wide = 'x'.repeat(Math.ceil(80 / VALUE_CHAR_WIDTH));
    const tallNeighbour = layoutColumns(
      [col({ total: 20, valueMode: 'if-room', valueText: wide }), col({ total: 100 })],
      AXIS,
      narrow,
    );
    const shortNeighbour = layoutColumns(
      [col({ total: 100, valueMode: 'if-room', valueText: wide }), col({ total: 5 })],
      AXIS,
      narrow,
    );
    expect(tallNeighbour[0].value).toBeNull();
    expect(shortNeighbour[0].value).not.toBeNull();
  });

  it('drops an if-room label that would touch a label already placed', () => {
    const narrow: ChartBox = { width: 100, height: 220, left: 0, right: 100, top: 30, bottom: 190 };
    const wide = 'x'.repeat(Math.ceil(80 / VALUE_CHAR_WIDTH));
    const laid = layoutColumns(
      [
        col({ total: 100, valueMode: 'always', valueText: wide }),
        col({ total: 100, valueMode: 'if-room', valueText: wide }),
      ],
      AXIS,
      narrow,
    );
    expect(laid[0].value).not.toBeNull();
    expect(laid[1].value).toBeNull();
  });
});
