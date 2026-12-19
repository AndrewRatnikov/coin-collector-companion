'use client';

import { Fragment, type ReactNode } from 'react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatCount } from './stats-format';

export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

export const CARD_CLASSNAME =
  'flex min-w-0 flex-col gap-[14px] rounded-[var(--radius-lg)] border border-neutral-300 bg-card p-[16px] min-[900px]:p-[20px]';

export const CARD_HEADING_CLASSNAME = 'text-[26px] leading-[1.15] text-text';

// globals.css sets the heading font outside any layer, so the body font needs the important flag.
export const SUBHEADING_CLASSNAME = 'font-body! text-[14px] leading-[1.4] font-semibold text-text';

export const SENTENCE_CLASSNAME = 'text-[15px] leading-[1.5] text-neutral-800';

export const NOTE_CLASSNAME = 'text-[13px] leading-[1.5] text-neutral-700';

/** A block under a hairline inside a card. */
export const DIVIDED_CLASSNAME = 'flex min-w-0 flex-col gap-[6px] border-t border-neutral-200 pt-[14px]';

export const SELECT_CLASSNAME = `h-11 min-w-0 rounded-[var(--radius-md)] border border-neutral-400 bg-card px-[10px] text-[14px] text-text ${FOCUS_RING}`;

export const LINK_CLASSNAME = `text-accent-700 underline underline-offset-2 hover:text-accent-800 ${FOCUS_RING}`;

export const MONO_CLASSNAME = 'font-mono lining-nums tabular-nums';

// Two-column tables (milestones, amounts by country and set).
export const ROW_HEADER_CLASSNAME =
  'border-b border-neutral-200 py-[9px] pr-[8px] text-left text-[14px] font-normal text-neutral-800 [overflow-wrap:anywhere]';
export const ROW_VALUE_CLASSNAME = `border-b border-neutral-200 py-[9px] text-right text-[13px] text-text ${MONO_CLASSNAME}`;

export function Mono({ children }: { children: ReactNode }) {
  return <span className={MONO_CLASSNAME}>{children}</span>;
}

export interface StatsTextProps {
  template: string;
  /** A number is written in the page language in a mono span; anything else is rendered as it is. */
  values?: Record<string, ReactNode>;
}

/** A copy template with its {placeholders} filled in. */
export function StatsText({ template, values = {} }: StatsTextProps) {
  const { locale } = useTranslation();
  return template.split(/(\{\w+\})/).map((part, index) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    if (name === undefined || !(name in values)) return <Fragment key={index}>{part}</Fragment>;
    const value = values[name];
    return typeof value === 'number' ? (
      <Mono key={index}>{formatCount(value, locale)}</Mono>
    ) : (
      <Fragment key={index}>{value}</Fragment>
    );
  });
}

export interface StatsNumberProps {
  testId: string;
  valueTestId?: string;
  value: string;
  label: ReactNode;
  /** Text size classes of the value. */
  size?: string;
  className?: string;
}

/** A big mono number over its label. */
export function StatsNumber({
  testId,
  valueTestId,
  value,
  label,
  size = 'text-[28px]',
  className = '',
}: StatsNumberProps) {
  return (
    <div data-testid={testId} className={`flex min-w-0 flex-col gap-[4px] ${className}`.trimEnd()}>
      <span
        data-testid={valueTestId}
        className={`${MONO_CLASSNAME} ${size} leading-[1.1] font-medium text-text [overflow-wrap:anywhere]`}
      >
        {value}
      </span>
      <span className="text-[13px] leading-[1.4] text-neutral-800">{label}</span>
    </div>
  );
}
