'use client';

import Link from 'next/link';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import {
  clampCenter,
  layoutColumns,
  type AxisScale,
  type ChartBox,
  type LaidOutColumn,
  type ValueLabelMode,
} from './chart-layout';

export interface ColumnChartColumn {
  key: string;
  label: string; // axis label, wide layout
  compactLabel: string; // axis label, phone layout
  total: number; // height, in axis units
  added: number; // dark part; only drawn by tone 'two-tone'
  valueText: string;
  valueMode: ValueLabelMode;
  href?: string; // makes the whole plot-height column a link
}

export interface ColumnChartProps {
  testId: string;
  ariaLabel: string;
  columns: ColumnChartColumn[];
  axis: AxisScale;
  formatTick: (value: number) => string;
  tone: 'two-tone' | 'single';
  size: 'wide' | 'half'; // desktop viewBox 900x280 | 440x240
  labelEvery: { wide: number; compact: number }; // from the first column
}

const VIEW_BOXES = {
  wide: { width: 900, height: 280 },
  half: { width: 440, height: 240 },
  phone: { width: 311, height: 220 },
} as const;

const MONO_WIDTH = 0.6; // of the font size, for one character
const TICK_FONT_SIZE = 11;
const TICK_GAP = 8;
const MIN_LEFT = 40;
const LABEL_GAP = 4;
const CORNER = 3;
const TONE_GAP = 2;

/** A bar from `bottom` up to `top`, with rounded top corners when `rounded`. */
function barPath(x: number, width: number, top: number, bottom: number, rounded: boolean): string {
  const r = rounded ? Math.max(0, Math.min(CORNER, bottom - top, width / 2)) : 0;
  const right = x + width;
  return `M${x} ${bottom}V${top + r}Q${x} ${top} ${x + r} ${top}H${right - r}Q${right} ${top} ${right} ${top + r}V${bottom}Z`;
}

function Bar({
  column,
  tone,
  bottom,
}: {
  column: LaidOutColumn;
  tone: ColumnChartProps['tone'];
  bottom: number;
}) {
  const { x, width, top, split } = column;
  if (tone === 'single') {
    if (top >= bottom) return null;
    return <path d={barPath(x, width, top, bottom, true)} className="fill-accent" />;
  }
  const hasBefore = split < bottom;
  const hasAdded = top < split;
  // A hairline between the two parts, only where the dark part is tall enough to lose it.
  const gap = hasBefore && split - top > TONE_GAP * 2 ? TONE_GAP : 0;
  return (
    <>
      {hasBefore && (
        <path d={barPath(x, width, split, bottom, !hasAdded)} className="fill-accent-400" />
      )}
      {hasAdded && (
        <path d={barPath(x, width, top, split - gap, true)} className="fill-accent-700" />
      )}
    </>
  );
}

interface AxisLabel {
  key: string;
  x: number;
  text: string;
}

/** Axis labels for every nth column, raising n until no two labels overlap. */
function placeLabels(
  columns: readonly { key: string; text: string; center: number }[],
  every: number,
  charWidth: number,
  width: number,
): AxisLabel[] {
  for (let interval = Math.max(1, every); ; interval += 1) {
    const labels = columns
      .filter((_, index) => index % interval === 0)
      .map(({ key, text, center }) => {
        const textWidth = text.length * charWidth;
        return { key, text, textWidth, x: clampCenter(center, textWidth, width) };
      });
    const fits = labels.every((label, index) => {
      if (index === 0) return true;
      const previous = labels[index - 1];
      return label.x - previous.x >= (label.textWidth + previous.textWidth) / 2 + LABEL_GAP;
    });
    if (fits) return labels;
  }
}

/** A column chart as one labelled image. Its links are for mouse and touch; the table is the keyboard way in. */
export function ColumnChart({
  testId,
  ariaLabel,
  columns,
  axis,
  formatTick,
  tone,
  size,
  labelEvery,
}: ColumnChartProps) {
  const wide = useMediaQuery('(min-width: 900px)');
  const { width, height } = VIEW_BOXES[wide ? size : 'phone'];
  const labelFontSize = wide ? 11 : 10;

  const ticks = axis.ticks.map((value) => ({ value, text: formatTick(value) }));
  const tickWidth =
    Math.max(...ticks.map(({ text }) => text.length)) * TICK_FONT_SIZE * MONO_WIDTH;
  const box: ChartBox = {
    width,
    height,
    left: Math.max(MIN_LEFT, Math.ceil(tickWidth) + TICK_GAP),
    right: width - 4,
    top: 20,
    bottom: height - 24,
  };
  const laid = layoutColumns(columns, axis, box);
  const band = (box.right - box.left) / columns.length;
  const labels = placeLabels(
    columns.map((column, index) => ({
      key: column.key,
      text: wide ? column.label : column.compactLabel,
      center: laid[index].center,
    })),
    wide ? labelEvery.wide : labelEvery.compact,
    labelFontSize * MONO_WIDTH,
    width,
  );

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      data-testid={testId}
      viewBox={`0 0 ${width} ${height}`}
      className={`block h-auto w-full font-mono ${wide ? '' : 'max-w-[560px]'}`.trimEnd()}
    >
      {ticks.map(({ value, text }) => {
        const y = box.bottom - (value / axis.max) * (box.bottom - box.top);
        return (
          <g key={value}>
            <line
              x1={box.left}
              x2={box.right}
              y1={y}
              y2={y}
              strokeWidth={1}
              className="stroke-neutral-200"
            />
            <text
              data-testid="stats-chart-tick"
              x={box.left - TICK_GAP}
              y={y + 4}
              textAnchor="end"
              fontSize={TICK_FONT_SIZE}
              className="fill-neutral-700"
            >
              {text}
            </text>
          </g>
        );
      })}

      {columns.map((column, index) => {
        const bar = <Bar column={laid[index]} tone={tone} bottom={box.bottom} />;
        return (
          <g
            key={column.key}
            data-testid="stats-chart-column"
            data-key={column.key}
            data-total={column.total}
            data-added={column.added}
          >
            {column.href ? (
              <Link data-testid="stats-chart-link" href={column.href} tabIndex={-1}>
                <rect
                  x={box.left + band * index}
                  y={box.top}
                  width={band}
                  height={box.bottom - box.top}
                  className="fill-transparent"
                />
                {bar}
              </Link>
            ) : (
              bar
            )}
          </g>
        );
      })}

      {laid.map(
        ({ value }, index) =>
          value && (
            <text
              key={columns[index].key}
              data-testid="stats-chart-value"
              x={value.x}
              y={value.y}
              textAnchor="middle"
              fontSize={12}
              fontWeight={500}
              className="pointer-events-none fill-text"
            >
              {value.text}
            </text>
          ),
      )}

      {labels.map(({ key, x, text }) => (
        <text
          key={key}
          data-testid="stats-chart-label"
          x={x}
          y={height - 6}
          textAnchor="middle"
          fontSize={labelFontSize}
          className="fill-neutral-700"
        >
          {text}
        </text>
      ))}
    </svg>
  );
}
