// Axis and column geometry for the stats charts. Pure: no React, no DOM.

export interface AxisScale {
  max: number;
  ticks: number[]; // include 0 and max
}

const STEP_MANTISSAS = [1, 2, 4, 5];
const MAX_STEPS = 4;

/** Smallest step of 1, 2, 4 or 5 x 10^n (n >= 0) with at most 4 steps covering `tallest`. */
export function niceAxis(tallest: number): AxisScale {
  for (let power = 1; ; power *= 10) {
    for (const mantissa of STEP_MANTISSAS) {
      const step = mantissa * power;
      const steps = Math.max(1, Math.ceil(tallest / step));
      if (steps <= MAX_STEPS) {
        return {
          max: steps * step,
          ticks: Array.from({ length: steps + 1 }, (_, index) => index * step),
        };
      }
    }
  }
}

export const PERCENT_AXIS: AxisScale = { max: 100, ticks: [0, 25, 50, 75, 100] };

/** The viewBox size and the plot's edges inside it. */
export interface ChartBox {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Estimated width of one 12px mono character. */
export const VALUE_CHAR_WIDTH = 7.2;

export type ValueLabelMode = 'always' | 'if-room' | 'none';

export interface LayoutColumnInput {
  total: number;
  added: number;
  valueText: string;
  valueMode: ValueLabelMode;
}

export interface LaidOutColumn {
  x: number;
  width: number;
  center: number;
  top: number; // y of the column's top
  split: number; // y where the light part ends and the dark part starts
  value: { x: number; y: number; text: string } | null;
}

const MAX_COLUMN_WIDTH = 24;
const COLUMN_SHARE = 0.66; // of the space each column gets
const VALUE_GAP = 6; // from the column's top to the label's baseline
const VALUE_ASCENT = 10;
const CLEARANCE = 2;

interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function touches(a: Rect, b: Rect): boolean {
  return (
    a.left < b.right + CLEARANCE &&
    b.left < a.right + CLEARANCE &&
    a.top < b.bottom + CLEARANCE &&
    b.top < a.bottom + CLEARANCE
  );
}

/** The center for a text of `textWidth` near `center` that keeps it inside 0..`width`. */
export function clampCenter(center: number, textWidth: number, width: number): number {
  if (textWidth >= width) return width / 2;
  return Math.min(Math.max(center, textWidth / 2), width - textWidth / 2);
}

/**
 * Columns left to right. 'always' value labels are placed first; an 'if-room' label is dropped when
 * its box touches another column or a placed label.
 */
export function layoutColumns(
  columns: readonly LayoutColumnInput[],
  axis: AxisScale,
  box: ChartBox,
): LaidOutColumn[] {
  const band = (box.right - box.left) / columns.length;
  const width = Math.min(MAX_COLUMN_WIDTH, band * COLUMN_SHARE);
  const yOf = (value: number) => box.bottom - (value / axis.max) * (box.bottom - box.top);

  const laid = columns.map((column, index): LaidOutColumn => {
    const center = box.left + band * (index + 0.5);
    return {
      x: center - width / 2,
      width,
      center,
      top: yOf(column.total),
      split: yOf(column.total - column.added),
      value: null,
    };
  });

  const placed: Rect[] = [];
  for (const mode of ['always', 'if-room'] as const) {
    columns.forEach((column, index) => {
      if (column.valueMode !== mode) return;
      const target = laid[index];
      const textWidth = column.valueText.length * VALUE_CHAR_WIDTH;
      const x = clampCenter(target.center, textWidth, box.width);
      const y = target.top - VALUE_GAP;
      const rect = {
        left: x - textWidth / 2,
        right: x + textWidth / 2,
        top: y - VALUE_ASCENT,
        bottom: y,
      };
      if (mode === 'if-room') {
        const hitsColumn = laid.some(
          (other, otherIndex) =>
            otherIndex !== index &&
            touches(rect, {
              left: other.x,
              right: other.x + other.width,
              top: other.top,
              bottom: box.bottom,
            }),
        );
        if (hitsColumn || placed.some((label) => touches(rect, label))) return;
      }
      placed.push(rect);
      target.value = { x, y, text: column.valueText };
    });
  }
  return laid;
}
